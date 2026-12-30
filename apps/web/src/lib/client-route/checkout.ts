// Buying a /grow package online. Until now those packages had no working way to pay. The Stripe Checkout Session is made
// in code from GROW_PACKAGES, so the page and the checkout can never show different prices, with the same Stripe account
// and key the business cards use. Paid sessions are read back from Stripe on every pass (findPaidPackages), so a purchase
// is found even if a notification from Stripe is lost, and no new webhook or key is needed.

import type Stripe from 'stripe'

import { PAYMENT_ENTITY_LINE } from '@/app/cards/payment-entity'
import { GROW_PACKAGES, type GrowPackage } from '@/app/grow/packages'
import { CARD_STRIPE_KEY_ENV } from '@/lib/cards/products'
import { SITE_URL } from '@/lib/public-site'

/** Off unless GROW_CHECKOUT_ENABLED is exactly "1" and the Stripe key is set: merging this changes nothing on the page. */
export function growCheckoutArmed(env: Record<string, string | undefined> = process.env): boolean {
  return env.GROW_CHECKOUT_ENABLED?.trim() === '1' && Boolean(env[CARD_STRIPE_KEY_ENV]?.trim())
}
export const growPackage = (id: unknown): GrowPackage | null => GROW_PACKAGES.find((p) => p.id === id) ?? null
export const referralCode = (v: unknown): string | null => (typeof v === 'string' && /^[a-z0-9]{8,20}$/.test(v) ? v : null)

export function growCheckoutParams(pkg: GrowPackage, ref: string | null): Stripe.Checkout.SessionCreateParams {
  const metadata: Record<string, string> = { grow_package: pkg.id, grow_cents: String((pkg.setupAud + pkg.monthlyAud) * 100), ...(ref ? { grow_ref: ref } : {}) }
  const line = (name: string, aud: number, monthly: boolean): Stripe.Checkout.SessionCreateParams.LineItem => ({
    quantity: 1,
    price_data: {
      currency: 'aud', unit_amount: aud * 100, tax_behavior: 'inclusive', product_data: { name },
      ...(monthly ? { recurring: { interval: 'month' as const } } : {}),
    },
  })
  return {
    mode: 'subscription',
    line_items: [line(`${pkg.name}, monthly. GST included`, pkg.monthlyAud, true), line(`${pkg.name}, one-off setup. GST included`, pkg.setupAud, false)],
    custom_fields: [{ key: 'business', label: { type: 'custom', custom: 'Your business name' }, type: 'text', text: { maximum_length: 100 } }],
    custom_text: { submit: { message: `${PAYMENT_ENTITY_LINE} Today you pay the setup and your first month. After that, ${pkg.monthlyAud} Australian dollars each month until you cancel. To cancel, reply to your welcome email.` } },
    success_url: `${SITE_URL}/grow/thanks`,
    cancel_url: `${SITE_URL}/grow${ref ? `?ref=${ref}` : ''}#packages`,
    metadata,
    subscription_data: { metadata },
  }
}

export interface PaidPackage { session: string; pkg: GrowPackage; email: string; business: string; amount: number; livemode: boolean; ref: string | null
  subscription: string | null
  /** Paid, but not what we expected. It is still recorded, and a person is told. */ problem: string | null }

/** Paid sessions for a package we sell. The price expected is the one written into the session when it was made, so a
 *  buyer who paid just after a price change is still served. */
export function readPaidPackage(s: Stripe.Checkout.Session): PaidPackage | null {
  const pkg = growPackage(s.metadata?.grow_package)
  if (!pkg || s.status !== 'complete' || s.payment_status !== 'paid') return null
  const email = s.customer_details?.email?.trim()
  const problem = !email ? 'no email address' : s.currency?.toLowerCase() !== 'aud' || String(s.amount_total) !== s.metadata?.grow_cents ? 'the amount paid is not the package price' : null
  const typed = s.custom_fields?.find((f) => f.key === 'business')?.text?.value?.replace(/\s+/g, ' ').trim()
  return { session: s.id, pkg, email: email ?? '', business: typed || s.customer_details?.name?.trim() || 'Your business', amount: s.amount_total ?? 0, livemode: s.livemode, ref: referralCode(s.metadata?.grow_ref),
    subscription: typeof s.subscription === 'string' ? s.subscription : s.subscription?.id ?? null, problem }
}

/** Stripe's own defaults wait 80 seconds and try three times, longer than one pass may run. */
export const STRIPE_CALL = { timeout: 5_000, maxNetworkRetries: 0 } as const

/** Every completed checkout since `from` (seconds). `complete` is false when time ran out first, so the caller does not
 *  mark that period as read. */
export async function findPaidPackages(stripe: Stripe, from: number, endAt = Infinity): Promise<{ paid: PaidPackage[]; complete: boolean }> {
  const paid: PaidPackage[] = []
  for await (const s of stripe.checkout.sessions.list({ limit: 100, status: 'complete', created: { gte: from } }, STRIPE_CALL)) {
    const r = readPaidPackage(s)
    if (r) paid.push(r)
    if (Date.now() > endAt) return { paid, complete: false }
  }
  return { paid, complete: true }
}
