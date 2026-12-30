// GET /api/grow/checkout?package=ID[&ref=CODE]. PUBLIC, exact path in src/proxy.ts, rate-limited there. Makes one Stripe
// Checkout Session for a /grow package and sends the buyer to it. Reads and stores nothing about the buyer.

import { NextRequest, NextResponse } from 'next/server'

import { growCheckoutArmed, growCheckoutParams, growPackage, referralCode } from '@/lib/client-route/checkout'
import { getCardStripe } from '@/lib/integrations/stripe/client'
import { SITE_URL } from '@/lib/public-site'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(request: NextRequest) {
  const stripe = growCheckoutArmed() ? getCardStripe() : null
  if (!stripe) return NextResponse.json({ error: 'Online checkout is not enabled' }, { status: 404 })
  const pkg = growPackage(request.nextUrl.searchParams.get('package'))
  if (!pkg) return NextResponse.json({ error: 'Unknown package' }, { status: 400 })
  const ref = referralCode(request.nextUrl.searchParams.get('ref'))
  try {
    const session = await stripe.checkout.sessions.create(growCheckoutParams(pkg, ref))
    if (session.url?.startsWith('https://checkout.stripe.com/')) return NextResponse.redirect(session.url, 303)
    console.error('[grow/checkout] session has no Stripe checkout address')
  } catch (err) {
    console.error('[grow/checkout] session create failed:', err instanceof Error ? err.message : err)
  }
  return NextResponse.redirect(`${SITE_URL}/grow?checkout=unavailable${ref ? `&ref=${ref}` : ''}#audit`, 303)
}
