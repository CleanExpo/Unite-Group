// Living-card checkout (UNI-3855): one Stripe Checkout Session per buy click, created in code with the card checkout's
// own key (CARD_STRIPE_SECRET_KEY, through getCardStripe), never the site's main STRIPE_SECRET_KEY, which is another
// Stripe account. Replaces the three dashboard Payment Links, so the product words and prices come from this repo. The
// Stripe calls are checkout.sessions.create and, on the return page, checkout.sessions.retrieve with the same key: no
// product, price or tax rate is ever created here.
//
// GST: prices are GST inclusive. When STRIPE_GST_TAX_RATE_ID names a 10% inclusive GST TaxRate it is attached to the line
// item. Phill, 10/12/2026: it stays unset in every environment, so the intended production path is the fallback: no
// tax_rates, the price already includes GST and the product description says "GST included". That path logs one info
// line per process, never a warning per session.
//
// Payer: the checkout page is branded "Unite-Group Business Card" through the product names and carries the same payment
// line as the pay buttons (PAYMENT_ENTITY_LINE, one owner) through custom_text.submit.

import type Stripe from 'stripe'

import { EDITIONS } from '@/app/cards/editions'
import { PAYMENT_ENTITY_LINE } from '@/app/cards/payment-entity'
import { CARD_EXTRA_BUSINESS, CARD_TIERS } from '@/app/cards/order/order-view'
import { getCardStripe } from '@/lib/integrations/stripe/client'
import { SITE_URL } from '@/lib/public-site'

import { CHECKOUT_PRODUCTS, isCheckoutTier, MAX_STAFF_CARDS_PER_PAYMENT, type CheckoutTier } from './products'

export { MAX_STAFF_CARDS_PER_PAYMENT }

/** A client nonce for the idempotency key: letters, digits and dashes (a UUID fits). */
const NONCE = /^[A-Za-z0-9-]{16,64}$/

export type CardCheckoutRequest = {
  tier: CheckoutTier
  quantity: number
  edition: string | null
  nonce: string | null
}

/** Unit price in AUD for a checkout tier, from the same constants the order page shows. */
export function unitPriceAud(tier: CheckoutTier): number {
  if (tier === 'extra') return CARD_EXTRA_BUSINESS.priceAud
  const found = CARD_TIERS.find((t) => t.id === tier)
  if (!found) throw new Error(`no price for tier ${tier}`)
  return found.priceAud
}

/**
 * Parse untrusted query values into a request, or an error message. Quantity applies only to staff cards; an edition is
 * kept only when it names a real showroom film; a nonce is kept only when it has the safe shape.
 */
export function parseCheckoutRequest(input: {
  tier: unknown
  quantity?: unknown
  edition?: unknown
  nonce?: unknown
}): { ok: true; value: CardCheckoutRequest } | { ok: false; error: string } {
  const tier = input.tier
  if (tier !== 'ready' && tier !== 'custom' && tier !== 'extra') return { ok: false, error: 'Unknown card tier' }

  let quantity = 1
  if (tier === 'extra' && input.quantity !== undefined && input.quantity !== null && input.quantity !== '') {
    const n = typeof input.quantity === 'string' && /^\d{1,3}$/.test(input.quantity) ? Number(input.quantity) : NaN
    if (!Number.isInteger(n) || n < 1 || n > MAX_STAFF_CARDS_PER_PAYMENT) {
      return { ok: false, error: `Staff cards must be a whole number from 1 to ${MAX_STAFF_CARDS_PER_PAYMENT}` }
    }
    quantity = n
  }

  const edition =
    tier === 'extra' || typeof input.edition !== 'string' ? null : (EDITIONS.find((e) => e.name === input.edition)?.name ?? null)
  const nonce = typeof input.nonce === 'string' && NONCE.test(input.nonce) ? input.nonce : null
  return { ok: true, value: { tier, quantity, edition, nonce } }
}

/** The session parameters. Pure: the tests check every field without calling Stripe. */
export function buildCheckoutSessionParams(
  req: CardCheckoutRequest,
  env: Record<string, string | undefined> = process.env,
): Stripe.Checkout.SessionCreateParams {
  // Fixed origin, never a request header: a forged Host or Origin cannot move the buyer's return address.
  const origin = SITE_URL
  const product = CHECKOUT_PRODUCTS[req.tier]
  const taxRate = env.STRIPE_GST_TAX_RATE_ID?.trim() || null
  const metadata: Record<string, string> = { card_tier: req.tier }
  if (req.edition) metadata.card_edition = req.edition

  return {
    mode: 'payment',
    currency: 'aud',
    line_items: [
      {
        quantity: req.quantity,
        price_data: {
          currency: 'aud',
          unit_amount: unitPriceAud(req.tier) * 100,
          tax_behavior: 'inclusive',
          product_data: { name: product.name, description: product.description },
        },
        ...(taxRate ? { tax_rates: [taxRate] } : {}),
        // Staff cards: the buyer can still change the count on Stripe (the /grow link carries none). The webhook reads
        // the count back from the amount paid, so it never trusts this number.
        ...(req.tier === 'extra'
          ? { adjustable_quantity: { enabled: true, minimum: 1, maximum: MAX_STAFF_CARDS_PER_PAYMENT } }
          : {}),
      },
    ],
    // Every tier returns with its session id. The thanks page reads that session back from Stripe (readReturnSession) to
    // learn what was bought and whether it is paid yet, so a staff-card payment never gets the card intake form and a
    // still-processing payment never gets a form whose order does not exist yet.
    success_url: `${origin}/cards/thanks?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/cards/order`,
    custom_text: { submit: { message: PAYMENT_ENTITY_LINE } },
    metadata,
    payment_intent_data: { metadata: { ...metadata } },
  }
}

/** Same click, same session: Stripe returns the first session for a repeated key within 24 hours. */
export function checkoutIdempotencyKey(req: CardCheckoutRequest): string | null {
  if (!req.nonce) return null
  return ['card-checkout', req.tier, String(req.quantity), req.edition ?? '-', req.nonce].join(':')
}

/**
 * What the buyer's return page may say, read from Stripe's own session (the one source of payment state; the webhook
 * reads the same payment_status). 'paid': the money is in. 'processing': the checkout finished but a delayed method has
 * not settled, so no order exists yet. 'unknown': Stripe could not be asked (no key, error, not found). tier is the
 * session's metadata.card_tier, or null for a Payment Link session. Never throws.
 */
export type ReturnSession = { payment: 'paid' | 'processing' | 'unknown'; tier: CheckoutTier | null }

export async function readReturnSession(sessionId: string): Promise<ReturnSession> {
  // The card key: a session can only be read back by the Stripe account that created it.
  const stripe = getCardStripe()
  if (!stripe) return { payment: 'unknown', tier: null }
  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId)
    const named = session.metadata?.card_tier
    const tier = isCheckoutTier(named) ? named : null
    const paid = session.payment_status === 'paid' || session.payment_status === 'no_payment_required'
    return { payment: paid ? 'paid' : 'processing', tier }
  } catch (err) {
    console.error('[cards/thanks] could not read the checkout session:', err instanceof Error ? err.message : err)
    return { payment: 'unknown', tier: null }
  }
}

export type CheckoutOutcome =
  | { ok: true; url: string }
  | { ok: false; reason: 'not_configured' | 'stripe_error' | 'bad_session_url' }

/** The GST fallback note is logged once per server process, not on every session. */
let gstFallbackNoted = false

/** Create the session. Never throws. */
export async function createCardCheckoutSession(
  req: CardCheckoutRequest,
  env: Record<string, string | undefined> = process.env,
): Promise<CheckoutOutcome> {
  const stripe = getCardStripe()
  if (!stripe) return { ok: false, reason: 'not_configured' }
  if (!env.STRIPE_GST_TAX_RATE_ID?.trim() && !gstFallbackNoted) {
    gstFallbackNoted = true
    console.info(
      '[cards/checkout] STRIPE_GST_TAX_RATE_ID is not set: sessions use the GST-inclusive price with no tax rate attached (the intended setup).',
    )
  }
  const params = buildCheckoutSessionParams(req, env)
  const key = checkoutIdempotencyKey(req)
  let session: Stripe.Checkout.Session
  try {
    session = await stripe.checkout.sessions.create(params, key ? { idempotencyKey: key } : undefined)
  } catch (err) {
    console.error('[cards/checkout] session create failed:', err instanceof Error ? err.message : err)
    return { ok: false, reason: 'stripe_error' }
  }
  const url = session.url ?? ''
  if (!url.startsWith('https://checkout.stripe.com/')) {
    console.error('[cards/checkout] session has no Stripe checkout URL')
    return { ok: false, reason: 'bad_session_url' }
  }
  return { ok: true, url }
}
