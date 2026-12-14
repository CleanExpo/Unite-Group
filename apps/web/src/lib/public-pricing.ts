// src/lib/public-pricing.ts
// The one source for the public plan and add-on prices shown on /pricing and /signatures.
// Card prices are read from CARD_TIERS so the card order page and this page can never disagree.
import { CARD_TIERS } from '@/app/cards/order/order-view'
import { cardBuyHref } from '@/lib/cards/products'

/**
 * Every public plan and add-on price is the full price the customer pays, GST included
 * (Phill, 02/11/2026; confirmed 23/11/2026, UNI-3175). The /grow packages and the card prices
 * are GST included too. Every page, llms.txt line and JSON-LD offer that names a plan or
 * add-on price uses this wording; never write it by hand.
 */
export const GST_INCLUDED = 'GST included'

export const STARTER_PLAN = {
  name: 'Starter',
  priceAud: 99,
  period: 'month',
  line: 'Your marketing run by Unite Group, with Margot as the AI face of your business.',
} as const

export const SIGNATURE_ADDON = {
  name: 'Email signatures',
  priceAud: 22,
  unit: 'each',
  line: 'A branded email signature for each person on your team, introduced by Margot.',
  href: '/signatures',
} as const

/**
 * The card tiers a buyer can pay for right now. Same gate as the order page (cardBuyHref): the checkout route when
 * card checkout is armed (cardCheckoutArmed), else the tier's old Payment Link. Every public page that names a card
 * price reads this.
 */
export function liveCardTiers(env: Record<string, string | undefined> = process.env) {
  return CARD_TIERS.filter((t) => cardBuyHref(t.id, t.paymentLinkEnv, env) !== null)
}

/** The lowest card price a buyer can pay right now, or null while online ordering is off. */
export function cardFromAud(env: Record<string, string | undefined> = process.env): number | null {
  const live = liveCardTiers(env)
  return live.length ? Math.min(...live.map((t) => t.priceAud)) : null
}
