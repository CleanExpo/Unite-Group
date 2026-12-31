// POST /api/cards/intake — the thank-you page's intake form (UNI-2996 B5).
//
// PUBLIC route (exact path allow-listed in src/proxy.ts, rate-limited there before auth). It stores
// what a paid buyer tells us against their order. The order is found by the Stripe checkout session id
// ONLY (the unguessable cs_... value in the buyer's redirect URL). client_reference_id is never accepted:
// it is a readable label the founder may choose, so it cannot be a capability. When Stripe recorded the
// buyer's email it must match the submitted one. A wrong id, an unknown id and a wrong email all get the
// same 404, so the route does not reveal whether an order exists. The founder comes from the order,
// so the caller never names a founder. One intake per order (UNIQUE order_id): a second submission
// is a 409 and cannot overwrite the first. No file is accepted here: the buyer gives a link to their logo or
// replies to the receipt email with it.
//
// The whole payload (film, end-of-film contact details, logo link, brief) is stored on the claim row, so a paid
// buyer's details are never lost, whatever happens to the alert email. The row is INSERTED FIRST and is the claim
// (UNIQUE order_id): a 23505 means another request holds the claim, so this one returns 409 and sends nothing.
// Only the claim winner emails the lead-alert address (contact@unite-group.in) via Mailtrap, then records the
// outcome in delivery_state ('pending' -> 'sent' or 'failed'), with provider_message_id and delivered_at on success.
// A failed send is a 202 ("we have your details"), not an error: nothing is deleted, no retry is needed, and a retry
// gets 409. Failed rows are found with: select * from card_order_intakes where delivery_state <> 'sent'.
// If the status update itself fails it is logged and the same response is returned (the details are already stored).
// Needs migration 20261030120000_card_order_intakes_payload_delivery.sql (founder-gated); service_role has no DELETE.
// KNOWN RESIDUAL RISK: a provider that accepted the message but timed out is recorded 'failed' although the alert may
// have arrived; the details are stored either way.

import { NextRequest, NextResponse } from 'next/server'

import { EDITIONS } from '@/app/cards/editions'
import { CARD_EXTRA_BUSINESS } from '@/app/cards/order/order-view'
import { INTAKE_REFUSALS } from '@/lib/card/intake-refusals'
import { buildCardForOrder } from '@/lib/cards/card-build'
import { leadAlertEmailTo, mailtrapFromEmail, sendEmail } from '@/lib/integrations/mailtrap'
import { createServiceClient } from '@/lib/supabase/service'

/** The film values the thank-you form may send: any showroom edition, or Business Pack (no film picked). */
export const MADE_FOR_YOU = 'made-for-you'
export const FILM_CHOICES: readonly string[] = [...EDITIONS.map((e) => e.name), MADE_FOR_YOU]

export const dynamic = 'force-dynamic'

export const SESSION_ID = /^cs_(test|live)_[A-Za-z0-9]{1,200}$/ // Stripe checkout session id shape
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

// The phone exactly as it should appear on the card: Australian, or any country with its + code, digits with the usual spacing and brackets, one number. 20 characters
// is what contacts.phone holds. "+61 (0)4..." is stored without the (0), which nobody dials after a country code. Dots become spaces:
// card_profiles.phone refuses them, and an order whose phone it refuses could never be built.
const PHONE = /^\+?[0-9() -]+$/
// How many digits ONE number has. Two short numbers in the box ("13 12 34 - 13 56 78") must not become one wrong Call link.
function oneNumber(phone: string): boolean {
  const d = phone.replace(/\D/g, '')
  if (d.length < 6 || d.length > 15) return false
  if (/^(0011|00)?61/.test(d) && (phone.startsWith('+') || d.length > 10)) return d.replace(/^(0011|00)?61/, '').length <= 10
  if (phone.startsWith('+') || d.startsWith('00')) return true // another country's number, dialled in full
  if (/^13(?!00)/.test(d)) return d.length === 6
  return d.length <= 10
}
function phoneNumber(value: unknown): string | null {
  const t = text(value, 100)?.replace(/[.\s]+/g, ' ').replace(/^(\+\d{1,3})\s*\(0\)\s*/, '$1 ').trim()
  return t && t.length <= 20 && PHONE.test(t) && oneNumber(t) ? t : null
}

/** Sent by the buyer, so a value we cannot use is refused aloud and not dropped (false and 0 included). */
const given = (v: unknown) => v != null && v !== ''

const LINK = /^https?:\/\/[^\s<>"]+$/i

function escapeHtml(v: string): string {
  return v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function text(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null
  const t = value.trim()
  return t && t.length <= max ? t : null
}

/**
 * The alert's staff-card line (UNI-3146: the A$199 add-on is a staff card). An add-on is its own payment, not linked to the main order, so it is matched by
 * buyer email within the same founder and the same Stripe mode. Every card_orders row is a paid session. Never
 * throws and never waits long: this runs after the claim, so a read that hangs would otherwise strand the alert (a
 * retry gets 409). A failed or slow lookup says so rather than reading as zero, and the alert still goes.
 */
const EXTRA_LOOKUP_TIMEOUT_MS = 3_000

async function extraBusinessLine(
  admin: ReturnType<typeof createServiceClient>,
  order: { founder_id: string; livemode: boolean },
  buyerEmail: string,
): Promise<string> {
  const label = 'Staff cards paid with this email'
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const email = buyerEmail.trim().toLowerCase()
    const lookup = admin
      .from('card_orders')
      .select('customer_email, quantity')
      .eq('founder_id', order.founder_id)
      .eq('tier', CARD_EXTRA_BUSINESS.id)
      .eq('livemode', order.livemode)
      // ilike for case; _ and % are common in emails and are wildcards to ilike, so escape them.
      .ilike('customer_email', email.replace(/[\\%_]/g, '\\$&'))
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('timed out')), EXTRA_LOOKUP_TIMEOUT_MS)
    })
    const { data, error } = await Promise.race([lookup, timeout])
    if (error || !data) throw new Error(error?.message ?? 'no data')
    const rows = (data as Array<{ customer_email: string | null; quantity: number }>).filter(
      (row) => row.customer_email?.trim().toLowerCase() === email,
    )
    const cards = rows.reduce((sum, row) => sum + row.quantity, 0)
    if (!Number.isInteger(cards)) throw new Error('bad quantity')
    if (rows.length === 0) return `${label}: 0`
    return `${label}: ${cards} (${rows.length} ${rows.length === 1 ? 'payment' : 'payments'})`
  } catch (err) {
    console.error('[cards/intake] extra-business lookup failed:', err instanceof Error ? err.message : err)
    return `${label}: could not be checked`
  } finally {
    clearTimeout(timer)
  }
}

export async function POST(request: NextRequest) {
  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const sessionId = typeof body.session_id === 'string' && SESSION_ID.test(body.session_id) ? body.session_id : null
  const name = text(body.name, 120)
  const email = text(body.email, 254)
  const business = !given(body.business) ? null : text(body.business, 120)
  const whereMet = !given(body.where_met) ? null : text(body.where_met, 500)
  const phone = !given(body.phone) ? null : phoneNumber(body.phone)
  const film = typeof body.film === 'string' && FILM_CHOICES.includes(body.film) ? body.film : null
  const contactDetails = text(body.contact_details, 500)
  const logoLink = !given(body.logo_link) ? null : text(body.logo_link, 500)
  const brief = !given(body.brief) ? null : text(body.brief, 1500)
  if (!sessionId) return NextResponse.json({ error: INTAKE_REFUSALS.session }, { status: 400 })
  if (!name) return NextResponse.json({ error: INTAKE_REFUSALS.name }, { status: 400 })
  if (!email || !EMAIL.test(email)) return NextResponse.json({ error: INTAKE_REFUSALS.email }, { status: 400 })
  if (given(body.business) && business === null) return NextResponse.json({ error: INTAKE_REFUSALS.business }, { status: 400 })
  if (given(body.where_met) && whereMet === null) return NextResponse.json({ error: INTAKE_REFUSALS.whereMet }, { status: 400 })

  if (given(body.phone) && phone === null) return NextResponse.json({ error: INTAKE_REFUSALS.phone }, { status: 400 })
  if (!film) return NextResponse.json({ error: INTAKE_REFUSALS.film }, { status: 400 })
  if (!contactDetails) return NextResponse.json({ error: INTAKE_REFUSALS.contactDetails }, { status: 400 })
  if (given(body.logo_link) && (logoLink === null || !LINK.test(logoLink))) return NextResponse.json({ error: INTAKE_REFUSALS.logoLink }, { status: 400 })
  if (given(body.brief) && brief === null) return NextResponse.json({ error: INTAKE_REFUSALS.brief }, { status: 400 })

  const admin = createServiceClient()
  const { data: orders, error: lookupError } = await admin
    .from('card_orders')
    .select('id, founder_id, customer_email, tier, livemode')
    .eq('stripe_session_id', sessionId)
    .limit(1)
  if (lookupError || !orders) {
    console.error('[cards/intake] order lookup failed:', lookupError?.message)
    return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 })
  }
  const order = orders[0]
  const notFound = () => NextResponse.json({ error: 'We could not find that order' }, { status: 404 })
  if (!order) return notFound()
  // A staff-card add-on has no film to brief (UNI-3855): the card intake never attaches to one, whatever page sent it.
  if (order.tier === CARD_EXTRA_BUSINESS.id) return notFound()
  // Bind to the checkout email when Stripe recorded one. Same response as an unknown order.
  const paidEmail = typeof order.customer_email === 'string' ? order.customer_email.trim().toLowerCase() : ''
  if (paidEmail && paidEmail !== email.toLowerCase()) return notFound()

  const { data: existing, error: existingError } = await admin.from('card_order_intakes').select('id').eq('order_id', order.id).limit(1)
  if (existingError || !existing) {
    console.error('[cards/intake] existing intake lookup failed:', existingError?.message)
    return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 })
  }
  if (existing.length > 0) {
    // The details are already stored. If the first request died before the card was made, this one makes it.
    await buildCardForOrder(admin, order.id)
    return NextResponse.json({ error: INTAKE_REFUSALS.alreadyHave }, { status: 409 })
  }

  const filmLabel = film === MADE_FOR_YOU ? 'Business Pack (no film chosen)' : (EDITIONS.find((e) => e.name === film)?.label ?? film)
  const lines = [
    `Order reference: ${sessionId}`,
    `Tier: ${order.tier ?? 'unknown'}`,
    `Film: ${filmLabel}`,
    `Name: ${name}`,
    `Business: ${business ?? '(not given)'}`,
    `Email: ${email}`,
    `Phone for the card: ${phone ?? '(not given)'}`,
    `Show at the end of the film: ${contactDetails}`,
    `Logo link: ${logoLink ?? '(none; buyer will reply to the receipt email with the logo)'}`,
    `Brief: ${brief ?? '(none)'}`,
    `Where we met: ${whereMet ?? '(not given)'}`,
  ]
  // Claim the order first, with the full payload. UNIQUE(order_id) makes this atomic across concurrent requests.
  const { data: claim, error: claimError } = await admin
    .from('card_order_intakes')
    .insert({
      order_id: order.id,
      founder_id: order.founder_id,
      name,
      business,
      email,
      where_met: whereMet,
      film,
      contact_details: contactDetails,
      ...(phone ? { phone } : {}), // column added by 20261229090000_card_intake_to_client
      logo_link: logoLink,
      brief,
      delivery_state: 'pending',
    })
    .select('id')
    .single()
  if (claimError || !claim) {
    if ((claimError as { code?: string } | null)?.code === '23505') {
      await buildCardForOrder(admin, order.id)
      return NextResponse.json({ error: INTAKE_REFUSALS.alreadyHave }, { status: 409 })
    }
    console.error('[cards/intake] claim insert failed:', (claimError as { message?: string } | null)?.message)
    return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 })
  }

  // The CRM client and the draft card. Runs beside the alert email so neither waits on or can stop the other; it never throws, has
  // its own time limit, and /api/cron/card-builds retries whatever it did not finish.
  const build = buildCardForOrder(admin, order.id)

  // Record the delivery outcome. Never throws: the details are already stored, so a failure here is only logged.
  const recordDelivery = async (patch: { delivery_state: 'sent' | 'failed'; provider_message_id?: string | null; delivered_at?: string }) => {
    try {
      const { error } = await admin.from('card_order_intakes').update(patch).eq('id', claim.id)
      if (error) console.error('[cards/intake] could not record delivery state:', (error as { message?: string }).message)
    } catch (err) {
      console.error('[cards/intake] could not record delivery state:', err instanceof Error ? err.message : err)
    }
  }

  // After the claim, so only the request that will send the alert does this read. Stripe's email wins when it recorded one.
  lines.splice(2, 0, await extraBusinessLine(admin, order, paidEmail || email))

  let messageId: string | null = null
  try {
    messageId = await sendEmail({
      to: { email: leadAlertEmailTo() },
      from: { email: mailtrapFromEmail(), name: 'Unite-Group orders' },
      replyTo: { email },
      subject: `Card details: ${(business ?? name).replace(/[\r\n]+/g, ' ')} (${filmLabel})`,
      text: lines.join('\n'),
      html: lines.map((l) => `<p>${escapeHtml(l)}</p>`).join(''),
      categories: ['card-intake'],
    })
    if (messageId === null) throw new Error('email not sent (no API key or no message id)')
  } catch (err) {
    console.error('[cards/intake] delivery email failed:', err instanceof Error ? err.message : err)
    await Promise.all([recordDelivery({ delivery_state: 'failed' }), build])
    return NextResponse.json(
      { received: true, message: "We have your details. If you don't hear from us within one business day, reply to your payment receipt email." },
      { status: 202 },
    )
  }
  await Promise.all([recordDelivery({ delivery_state: 'sent', provider_message_id: messageId, delivered_at: new Date().toISOString() }), build])
  return NextResponse.json({ received: true }, { status: 201 })
}
