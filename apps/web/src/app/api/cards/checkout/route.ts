// GET /api/cards/checkout?tier=ready|custom|extra[&quantity=N][&edition=NAME][&nonce=ID] (UNI-3855).
//
// PUBLIC route (exact path allow-listed in src/proxy.ts and rate-limited there; /api/ is disallowed in robots.txt).
// A buy button is a plain link here, so it works without JavaScript and passes the site's form-action 'self' CSP.
// The route creates one Stripe Checkout Session (lib/cards/checkout) and answers 303 to Stripe's checkout page.
// Nothing about the buyer is read or stored here; the order is recorded by the signed webhook after payment.
// The return addresses are fixed to the public site URL, never taken from the request.

import { NextRequest, NextResponse } from 'next/server'

import { createCardCheckoutSession, parseCheckoutRequest } from '@/lib/cards/checkout'
import { cardCheckoutArmed } from '@/lib/cards/products'
import { SITE_URL } from '@/lib/public-site'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(request: NextRequest) {
  // Dormant until armed (CARD_CHECKOUT_ENABLED=1 with CARD_STRIPE_SECRET_KEY; the main STRIPE_SECRET_KEY is never a
  // fallback): no Stripe call, nothing created.
  if (!cardCheckoutArmed()) return NextResponse.json({ error: 'Card checkout is not enabled' }, { status: 404 })
  const q = request.nextUrl.searchParams
  const parsed = parseCheckoutRequest({
    tier: q.get('tier'),
    quantity: q.get('quantity'),
    edition: q.get('edition'),
    nonce: q.get('nonce'),
  })
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })

  const outcome = await createCardCheckoutSession(parsed.value)
  if (!outcome.ok) {
    // Back to the order page's enquiry form rather than a raw error: the buyer can still reach us.
    return NextResponse.redirect(`${SITE_URL}/cards/order?checkout=unavailable#enquire`, 303)
  }
  return NextResponse.redirect(outcome.url, 303)
}
