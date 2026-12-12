// What a Stripe webhook does with an event once its signature is verified (UNI-2328, UNI-3855).
//
// Each Stripe account signs its events with its own endpoint secret, so each account has its own route:
// /api/webhooks/stripe for the STRIPE_SECRET_KEY account and /api/webhooks/stripe-cards for the account that sells
// Unite-Group products (the card checkout). Each route verifies the signature itself and passes only a verified event
// here. This module saves the event to the `stripe_events` ledger idempotently, then records a paid living-card
// checkout (lib/cards/paid-order), which writes a card_orders row and sends one alert.

import { NextResponse } from 'next/server'
import type Stripe from 'stripe'

import { recordPaidCardOrder } from '@/lib/cards/paid-order'
import { createServiceClient } from '@/lib/supabase/service'

/** Handle a signature-verified event. `route` names the calling route in log lines, e.g. 'webhooks/stripe'. */
export async function acceptVerifiedStripeEvent(event: Stripe.Event, route: string): Promise<NextResponse> {
  // Idempotency: UNIQUE(stripe_event_id) lets Postgres adjudicate Stripe's
  // at-least-once retries (23505 == duplicate == already accepted).
  const admin = createServiceClient()
  const { error } = await admin.from('stripe_events').insert({
    stripe_event_id: event.id,
    type: event.type,
    api_version: event.api_version,
    livemode: event.livemode,
    payload: event,
  })

  const duplicate = !!error && (error as { code?: string }).code === '23505'
  if (error && !duplicate) {
    console.error(`[${route}] persist failed:`, error.message)
    return NextResponse.json({ error: 'event_persist_failed' }, { status: 500 })
  }

  // Runs on a redelivery too: if the first attempt saved the event but failed to write the order,
  // the retry must still record it. UNIQUE(stripe_session_id) keeps a true repeat to one row, one email.
  try {
    await recordPaidCardOrder(admin, event)
  } catch (err) {
    console.error(`[${route}] card order failed:`, err instanceof Error ? err.message : err)
    return NextResponse.json({ error: 'order_record_failed' }, { status: 500 })
  }

  return NextResponse.json(duplicate ? { received: true, idempotent: true } : { received: true }, { status: 200 })
}
