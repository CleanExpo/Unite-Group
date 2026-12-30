import type Stripe from 'stripe'

import { leadAlertEmailTo, mailtrapFromEmail, sendEmail } from '@/lib/integrations/mailtrap'
import { SITE_URL } from '@/lib/public-site'

import { findPaidPackages, STRIPE_CALL } from './checkout'
import type { RpcClient } from './store'

async function must<T>(db: RpcClient, fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await db.rpc(fn, args)
  if (error) throw new Error(`${fn}: ${error.message}`)
  return data as T
}

const said = (what: string, e: unknown) => console.error(`[client-route] ${what}:`, e instanceof Error ? e.message : e)

/** Checks that each client's monthly payment is still going through, for up to `budgetMs`. One that fails does not stop
 *  the others: it goes to the back of the line. Returns how many could not be checked. */
export async function checkSubscriptions(stripe: Stripe, db: RpcClient, budgetMs = 5_000): Promise<number> {
  const end = Date.now() + budgetMs
  let failed = 0
  while (Date.now() < end) {
    const s = await must<{ id: string; subscription_id: string } | null>(db, 'client_route_next_subscription')
    if (!s) break
    try {
      let status: string
      try { status = (await stripe.subscriptions.retrieve(s.subscription_id, {}, STRIPE_CALL)).status } catch (e) {
        if ((e as { code?: string }).code !== 'resource_missing') throw e
        status = 'not found in Stripe' // recorded as such, which tells a person
      }
      await must(db, 'client_route_save_subscription', { p_id: s.id, p_status: status })
    } catch (e) { failed += 1; said('subscription check', e) }
  }
  return failed
}

/** Records paid packages we have not recorded before, and returns how many were new. The period counts as read only when
 *  all of it was read and every payment in it was saved, so a job that was down for a month still finds them all. */
export async function recordPayments(stripe: Stripe, db: RpcClient, budgetMs = 7_000): Promise<{ added: number; failed: number }> {
  const start = Date.now()
  const { paid, complete } = await findPaidPackages(stripe, await must<number>(db, 'client_route_payments_from'), start + budgetMs)
  const unseen = new Set(paid.length ? await must<string[]>(db, 'client_route_new_sessions', { p_sessions: paid.map((p) => p.session) }) : [])
  let added = 0; let failed = 0
  for (const p of paid) {
    if (!unseen.has(p.session)) continue
    try {
      if (await must<boolean>(db, 'client_route_record_purchase', {
        p_session: p.session, p_package: p.pkg.id, p_package_name: p.pkg.name, p_email: p.email, p_business: p.business,
        p_amount: p.amount, p_livemode: p.livemode, p_ref: p.ref, p_subscription: p.subscription, p_problem: p.problem,
      })) added += 1
    } catch (e) { failed += 1; said('payment', e) }
  }
  if (complete && failed === 0) await must(db, 'client_route_payments_read', { p_to: Math.floor(start / 1000) })
  return { added, failed }
}

interface Alert { source: string; id: string; who: string; why: string }
const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

/** One email to the team listing everything that has stopped and needs a person. Marked as told only once it is sent. */
export async function tellSomeone(db: RpcClient, to = leadAlertEmailTo(), send: typeof sendEmail = sendEmail): Promise<number | 'not_connected' | 'failed'> {
  try {
    const alerts = await must<Alert[]>(db, 'client_route_alerts')
    if (alerts.length === 0) return 0
    if (!to) return 'not_connected'
    const lines = alerts.map((a) => `${a.who}: ${a.why}`)
    const paidUp = alerts.some((a) => a.why.startsWith('PAID'))
    const id = await send({
      to: { email: to }, from: { email: mailtrapFromEmail(), name: 'Unite-Group' }, categories: ['client-route-alert'],
      subject: paidUp ? 'A client has paid and is not set up yet' : `${alerts.length} client ${alerts.length === 1 ? 'thing needs' : 'things need'} you`,
      text: `${lines.join('\n')}\n\n${SITE_URL}/founder`, html: `<ul>${lines.map((l) => `<li>${escape(l)}</li>`).join('')}</ul>`,
    })
    if (id === null) return 'not_connected'
    await must(db, 'client_route_alerts_sent', { p_told: alerts.map(({ source, id, why }) => ({ source, id, why })) })
    return alerts.length
  } catch (e) {
    console.error('[client-route] alert:', e instanceof Error ? e.message : e)
    return 'failed'
  }
}
