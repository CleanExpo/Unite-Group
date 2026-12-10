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
 * The product name and description shown on Stripe's checkout page. The staff card wording matches the order page and
 * the order terms section 2 (Business Pack 4): one card per staff member, no limit.
 */
export const CHECKOUT_PRODUCTS: Record<CheckoutTier, { name: string; description: string }> = {
  ready: {
    name: 'Living business card: Starter pack',
    description:
      'Pick one of our ten card films. It ends on your logo and details. Includes 3 rounds of changes and 12 months of hosting. GST included.',
  },
  custom: {
    name: 'Living business card: Business Pack',
    description:
      'We make a film for your business. You approve a private preview before it goes live. Includes 10 rounds of changes and 12 months of hosting. GST included.',
  },
  extra: {
    name: 'Living business card: Staff card',
    description:
      'A staff card for a Business Pack account. One card per staff member, no limit. Includes 3 rounds of changes. GST included.',
  },
}

/**
 * Staff cards in one payment through the checkout route. A sanity bound, not a sales limit: a buyer needing more pays
 * again. Here (not in checkout.ts) so the client-side staff-card selector stops at the same number the route accepts.
 */
export const MAX_STAFF_CARDS_PER_PAYMENT = 100

/** The query value that tells /cards/thanks a staff-card payment arrived (no intake form for add-on orders). */
export const STAFF_CARDS_PAID = 'staff-cards'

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
 * With STRIPE_SECRET_KEY set (the key the webhook already uses), every tier goes through the checkout route.
 * Without it the route cannot create a session, so the old Payment Link env value, when still set, keeps sales open
 * (documented fallback; the webhook still records those payments by their plink_ id). Neither set: hidden.
 */
export function cardBuyHref(
  tier: CheckoutTier,
  legacyLinkEnv: string,
  env: Record<string, string | undefined> = process.env,
  params: Record<string, string | number | null | undefined> = {},
): string | null {
  if (env.STRIPE_SECRET_KEY?.trim()) return checkoutHref(tier, params)
  return stripePaymentLink(env[legacyLinkEnv])
}
