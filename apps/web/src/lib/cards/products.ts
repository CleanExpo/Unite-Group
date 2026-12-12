// What a living-card buyer pays for, defined in code (UNI-3855). The Stripe Checkout Session is built from these
// names and descriptions, so the words on Stripe's checkout page come from this file, not from a product someone typed
// into the Stripe dashboard. Prices stay on CARD_TIERS / CARD_EXTRA_BUSINESS (order-view.tsx); this file holds no price.
// No imports from the order page, so the page can import the buy link helper below without a cycle.

import { stripePaymentLink } from '@/app/grow/packages'

/** The checkout tier names the route accepts and the webhook reads back from session metadata.card_tier. */
export const CHECKOUT_TIERS = ['ready', 'custom', 'extra'] as const
export type CheckoutTier = (typeof CHECKOUT_TIERS)[number]

export function isCheckoutTier(value: unknown): value is CheckoutTier {
  return typeof value === 'string' && (CHECKOUT_TIERS as readonly string[]).includes(value)
}

/**
 * The product name and description shown on Stripe's checkout page and receipt. Every name starts with "Unite-Group
 * Business Card" (Phill, 10/12/2026), then the tier name the order page uses. The staff card wording matches the order
 * page and the order terms section 2 (Business Pack 4): one card per staff member, no limit.
 */
export const CHECKOUT_PRODUCTS: Record<CheckoutTier, { name: string; description: string }> = {
  ready: {
    name: 'Unite-Group Business Card - Starter pack',
    description:
      'Pick one of our ten card films. It ends on your logo and details. Includes 3 rounds of changes and 12 months of hosting. GST included.',
  },
  custom: {
    name: 'Unite-Group Business Card - Business Pack',
    description:
      'We make a film for your business. You approve a private preview before it goes live. Includes 10 rounds of changes and 12 months of hosting. GST included.',
  },
  extra: {
    name: 'Unite-Group Business Card - Staff card',
    description:
      'A staff card for a Business Pack account. One card per staff member, no limit. Includes 3 rounds of changes. GST included.',
  },
}

/**
 * Staff cards in one payment through the checkout route. A sanity bound, not a sales limit: a buyer needing more pays
 * again. Here (not in checkout.ts) so the client-side staff-card selector stops at the same number the route accepts.
 */
export const MAX_STAFF_CARDS_PER_PAYMENT = 100

/**
 * The one name of the card checkout's Stripe key (UNI-3855): a restricted key in the Stripe account that sells Unite-Group
 * products. The arming rule below and the card Stripe client (getCardStripe) both read this name. STRIPE_SECRET_KEY is a
 * different Stripe account and is never a fallback for it.
 */
export const CARD_STRIPE_KEY_ENV = 'CARD_STRIPE_SECRET_KEY'

/**
 * The arming flag for code-created checkout (nexus-conventions "dormant by default"): merging arms nothing. Checkout
 * runs only when CARD_CHECKOUT_ENABLED is exactly "1" AND CARD_STRIPE_SECRET_KEY is set. Off, every buy button keeps
 * its old Payment Link (or stays hidden) and the route answers 404 without calling Stripe. Turning it on is Phill's
 * go-live step, after STRIPE_GST_TAX_RATE_ID is set and the webhook listens for checkout.session.async_payment_succeeded.
 */
export function cardCheckoutArmed(env: Record<string, string | undefined> = process.env): boolean {
  return env.CARD_CHECKOUT_ENABLED?.trim() === '1' && Boolean(env[CARD_STRIPE_KEY_ENV]?.trim())
}

/** The public route that creates a Checkout Session and redirects to Stripe. */
export const CHECKOUT_PATH = '/api/cards/checkout'

/** The route's link for one tier. Relative, so it works on every deployment; the route itself fixes the return URLs. */
export function checkoutHref(tier: CheckoutTier, params: Record<string, string | number | null | undefined> = {}): string {
  const query = new URLSearchParams({ tier })
  for (const [key, value] of Object.entries(params)) {
    if (value !== null && value !== undefined && value !== '') query.set(key, String(value))
  }
  return `${CHECKOUT_PATH}?${query.toString()}`
}

/**
 * Where a buy button for this tier points, or null when the tier cannot be bought online right now.
 * Armed (cardCheckoutArmed: CARD_CHECKOUT_ENABLED=1 and CARD_STRIPE_SECRET_KEY set), every tier goes through the checkout
 * route. Not armed, the old Payment Link env value, when still set, keeps sales exactly as before this change (the
 * webhook still records those payments by their plink_ id). Neither: hidden.
 */
export function cardBuyHref(
  tier: CheckoutTier,
  legacyLinkEnv: string,
  env: Record<string, string | undefined> = process.env,
  params: Record<string, string | number | null | undefined> = {},
): string | null {
  if (cardCheckoutArmed(env)) return checkoutHref(tier, params)
  return stripePaymentLink(env[legacyLinkEnv])
}
