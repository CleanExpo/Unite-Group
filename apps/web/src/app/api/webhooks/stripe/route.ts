// POST /api/webhooks/stripe — Stripe webhook receiver (UNI-2328).
//
// Verifies the Stripe signature, then hands the event to lib/integrations/stripe/webhook-events, which
// idempotently persists it to the `stripe_events` ledger and records a paid living-card checkout
// (lib/cards/paid-order). Register this endpoint in the Stripe dashboard to obtain STRIPE_WEBHOOK_SECRET.
// This route serves the STRIPE_SECRET_KEY account only. The card account has its own route,
// /api/webhooks/stripe-cards (UNI-3855), because each account signs its events with its own secret.

import { NextRequest, NextResponse } from 'next/server'
import type Stripe from 'stripe'
import { getStripe } from '@/lib/integrations/stripe/client'
import { acceptVerifiedStripeEvent } from '@/lib/integrations/stripe/webhook-events'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs' // signature verification needs the Node crypto runtime
export const maxDuration = 30

export async function POST(request: NextRequest) {
  const stripe = getStripe()
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim()
  if (!stripe || !webhookSecret) {
    return NextResponse.json({ error: 'webhook not configured' }, { status: 503 })
  }

  const signature = request.headers.get('stripe-signature')
  if (!signature) {
    return NextResponse.json({ error: 'missing signature' }, { status: 400 })
  }

  const rawBody = await request.text()

  let event: Stripe.Event
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret)
  } catch {
    return NextResponse.json({ error: 'invalid_signature' }, { status: 400 })
  }

  return acceptVerifiedStripeEvent(event, 'webhooks/stripe')
}
