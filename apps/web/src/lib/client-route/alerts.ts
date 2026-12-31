import { leadAlertEmailTo, mailtrapFromEmail, sendEmail } from '@/lib/integrations/mailtrap'
import { SITE_URL } from '@/lib/public-site'

import { call, type RpcClient } from './store'

interface Mark { source: 'run' | 'message'; id: string; until: string }
interface Alert extends Mark { again?: boolean; who: string; why: string }
const MARK_TRIES = 3
const marks = (list: Alert[]): Mark[] => list.map(({ source, id, until }) => ({ source, id, until }))
const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

/**
 * One email to the team listing everything that has stopped and needs a person. Marked as told only after the email
 * service has taken it. Returns how many were told. With no email key nothing is taken from the list, so nothing is lost.
 * Each line ends with its reference, so two about the same client can be told apart and the right one opened.
 */
export async function tellSomeone(db: RpcClient, send: typeof sendEmail = sendEmail, pauseMs = 500): Promise<number | 'not_connected' | 'failed'> {
  if (!process.env.MAILTRAP_API_KEY?.trim()) return 'not_connected'
  try {
    const taken = await call<Alert[]>(db, 'client_route_claim_alerts')
    if (taken.length === 0) return 0
    // Asked again immediately before the email leaves: the switch may be off by now, or the work may have moved on.
    const due = new Set((await call<Mark[]>(db, 'client_route_alerts_due', { p_told: marks(taken) })).map((m) => `${m.source} ${m.id}`))
    const alerts = taken.filter((a) => due.has(`${a.source} ${a.id}`))
    if (alerts.length === 0) return 0
    const lines = alerts.map((a) => `${a.who}: ${a.why}${a.again ? ' (We may have told you this already.)' : ''} [${a.source} ${a.id}]`)
    // It throws unless the email was accepted. A missing receipt number is not a failure.
    await send({
      to: { email: leadAlertEmailTo() }, from: { email: mailtrapFromEmail(), name: 'Unite-Group' }, categories: ['client-route-alert'],
      subject: `${alerts.length} client ${alerts.length === 1 ? 'thing needs' : 'things need'} you`,
      text: `${lines.join('\n')}\n\n${SITE_URL}/founder`, html: `<ul>${lines.map((l) => `<li>${escape(l)}</li>`).join('')}</ul>`,
    })
    // The email has gone, so try hard to write that down: again when it fails, and again when a row was busy. If it still
    // cannot be, the next email says it may be a repeat.
    for (let left = MARK_TRIES; ; left--) {
      try { if ((await call<number>(db, 'client_route_alerts_sent', { p_told: marks(alerts) })) === 0 || left <= 1) return alerts.length } catch (e) { if (left <= 1) throw e }
      await new Promise((done) => setTimeout(done, pauseMs))
    }
  } catch (e) {
    console.error('[client-route] alert:', e instanceof Error ? e.message : e)
    return 'failed'
  }
}
