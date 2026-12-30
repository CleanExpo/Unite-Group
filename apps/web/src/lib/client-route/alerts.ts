import { leadAlertEmailTo, mailtrapFromEmail, sendEmail } from '@/lib/integrations/mailtrap'
import { SITE_URL } from '@/lib/public-site'

import { call, type RpcClient } from './store'

interface Alert { source: 'run' | 'message'; id: string; until: string; who: string; why: string }
const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

/**
 * One email to the team listing everything that has stopped and needs a person. Marked as told only after the email
 * service has taken it. Returns how many were told. With no email key nothing is taken from the list, so nothing is lost.
 */
export async function tellSomeone(db: RpcClient, send: typeof sendEmail = sendEmail): Promise<number | 'not_connected' | 'failed'> {
  if (!process.env.MAILTRAP_API_KEY?.trim()) return 'not_connected'
  try {
    const alerts = await call<Alert[]>(db, 'client_route_claim_alerts')
    if (alerts.length === 0) return 0
    const lines = alerts.map((a) => `${a.who}: ${a.why}`)
    // It throws unless the email was accepted. A missing receipt number is not a failure.
    await send({
      to: { email: leadAlertEmailTo() }, from: { email: mailtrapFromEmail(), name: 'Unite-Group' }, categories: ['client-route-alert'],
      subject: `${alerts.length} client ${alerts.length === 1 ? 'thing needs' : 'things need'} you`,
      text: `${lines.join('\n')}\n\n${SITE_URL}/founder`, html: `<ul>${lines.map((l) => `<li>${escape(l)}</li>`).join('')}</ul>`,
    })
    await call(db, 'client_route_alerts_sent', { p_told: alerts.map(({ source, id, until }) => ({ source, id, until })) })
    return alerts.length
  } catch (e) {
    console.error('[client-route] alert:', e instanceof Error ? e.message : e)
    return 'failed'
  }
}
