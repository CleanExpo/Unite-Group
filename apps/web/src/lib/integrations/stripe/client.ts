// Lazy, fail-safe Stripe client for Nexus (UNI-2328).
// Returns null when STRIPE_SECRET_KEY is unset so the app boots and CI builds
// without credentials — every caller must handle the null case (graceful
// degradation, per src/lib/integrations/CLAUDE.md). apiVersion is intentionally
// omitted so the pinned SDK default is used (avoids a brittle literal-type pin).

import Stripe from 'stripe'

import { CARD_STRIPE_KEY_ENV } from '@/lib/cards/products'

let cached: Stripe | null | undefined
let cardCached: Stripe | null | undefined

export function getStripe(): Stripe | null {
  if (cached !== undefined) return cached
  const key = process.env.STRIPE_SECRET_KEY?.trim()
  cached = key ? new Stripe(key) : null
  return cached
}

export function isStripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY?.trim())
}

/**
 * The Business Card checkout's own Stripe client (UNI-3855), built from CARD_STRIPE_SECRET_KEY: a restricted key in the
 * Stripe account that sells Unite-Group products. Null when that key is unset. It never falls back to STRIPE_SECRET_KEY,
 * which belongs to a different Stripe account: a fallback would take card money into the wrong account. Both the session
 * create and the session read-back use this client, because only the account that created a session can read it.
 */
export function getCardStripe(): Stripe | null {
  if (cardCached !== undefined) return cardCached
  const key = process.env[CARD_STRIPE_KEY_ENV]?.trim()
  cardCached = key ? new Stripe(key) : null
  return cardCached
}
