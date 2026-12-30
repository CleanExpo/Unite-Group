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

/** Records new paid packages, then checks that each client's monthly payment is still going through. */
export async function readPayments(stripe: Stripe, db: RpcClient): Promise<number> {
  const end = Date.now() + 12_000
  const paid = await findPaidPackages(stripe)
  for (const p of paid) {
    await must(db, 'client_route_record_purchase', {
      p_session: p.session, p_package: p.pkg.id, p_package_name: p.pkg.name, p_email: p.email, p_business: p.business,
      p_amount: p.amount, p_livemode: p.livemode, p_ref: p.ref, p_subscription: p.subscription, p_problem: p.problem,
    })
  }
  for (const s of await must<{ id: string; subscription_id: string }[]>(db, 'client_route_due_subscriptions')) {
    if (Date.now() > end) break // the rest are first in line next time
    // One that Stripe cannot find is recorded as such, which tells a person, and never hides the ones after it.
    let status: string
    try { status = (await stripe.subscriptions.retrieve(s.subscription_id, {}, STRIPE_CALL)).status } catch (e) {
      if ((e as { code?: string }).code !== 'resource_missing') throw e
      status = 'not found in Stripe'
    }
    await must(db, 'client_route_save_subscription', { p_id: s.id, p_status: status })
  }
  return paid.length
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
    await must(db, 'client_route_alerts_sent', { p_ids: alerts.map((a) => a.id) })
    return alerts.length
  } catch (e) {
    console.error('[client-route] alert:', e instanceof Error ? e.message : e)
    return 'failed'
  }
}
