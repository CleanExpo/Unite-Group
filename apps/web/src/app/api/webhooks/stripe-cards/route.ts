// POST /api/webhooks/stripe-cards — Stripe webhook for the card account (UNI-3855).
//
// The card checkout creates its sessions in the Stripe account that sells Unite-Group products (CARD_STRIPE_SECRET_KEY,
// see lib/cards/products), not the account behind the main key. That account sends its events here, signed with this
// endpoint's own secret, CARD_STRIPE_WEBHOOK_SECRET. The main account's key and webhook secret are never a fallback:
// an event signed for the other account fails verification here and nothing is written.
//
// Set-up, in the card account's Stripe dashboard: add an endpoint for https://<site>/api/webhooks/stripe-cards that
// listens for checkout.session.completed and checkout.session.async_payment_succeeded, then store the signing secret
// it shows as CARD_STRIPE_WEBHOOK_SECRET. Until the card key and that secret are both set, this route answers 503.

import { NextRequest, NextResponse } from 'next/server'
import type Stripe from 'stripe'

import { getCardStripe } from '@/lib/integrations/stripe/client'
import { acceptVerifiedStripeEvent } from '@/lib/integrations/stripe/webhook-events'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs' // signature verification needs the Node crypto runtime
export const maxDuration = 30

export async function POST(request: NextRequest) {
  const stripe = getCardStripe()
  const webhookSecret = process.env.CARD_STRIPE_WEBHOOK_SECRET?.trim()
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

  return acceptVerifiedStripeEvent(event, 'webhooks/stripe-cards')
}
