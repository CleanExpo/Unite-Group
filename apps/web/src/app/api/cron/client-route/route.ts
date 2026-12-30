// GET /api/cron/client-route, every 5 minutes. Finds paid packages, then runs one pass of the client route.
// client_route_control.mode decides what may move: 'off' (the default) moves nothing. Each outside system is optional and
// off until its own setting exists; a missing one is reported by name, never guessed around.

import { NextResponse } from 'next/server'

import { getFounderUserId } from '@/lib/auth/founder-user-id'
import { checkSubscriptions, recordPayments, tellSomeone } from '@/lib/client-route/watch'
import { piPort } from '@/lib/client-route/pi'
import { slackPort } from '@/lib/client-route/slack'
import { routeStore, type RpcClient } from '@/lib/client-route/store'
import { clientKeys, synthexPort } from '@/lib/client-route/synthex'
import { tick } from '@/lib/client-route/tick'
import { sendWelcome } from '@/lib/client-route/welcome'
import type { SupabaseLike } from '@/lib/command-centre/tasks'
import { assertCronAuth } from '@/lib/cron-auth'
import { sanitiseError } from '@/lib/error-reporting'
import { getCardStripe } from '@/lib/integrations/stripe/client'
import { bridgeItem } from '@/lib/portal/projects/bridge'
import { SITE_URL } from '@/lib/public-site'
import { createServiceClient } from '@/lib/supabase/service'

export const dynamic = 'force-dynamic'
export const maxDuration = 300 // one slow Slack check can take over a minute, and its result must still be saved

const setting = (name: string) => process.env[name]?.trim() || null

export async function GET(request: Request) {
  const denied = assertCronAuth(request)
  if (denied) return denied
  const founderId = getFounderUserId()
  if (!founderId) return NextResponse.json({ error: 'FOUNDER_USER_ID not configured' }, { status: 503 })
  try {
    const service = createServiceClient()
    const db = service as unknown as RpcClient
    const { data: control, error } = await service.from('client_route_control' as never).select('mode').maybeSingle()
    if (error || !control) return NextResponse.json({ error: 'client route is not set up in the database' }, { status: 503 })

    // Someone who has paid is always recorded, even while the route or the buy button is off, so no payment is missed.
    // A Stripe fault is reported and never stops the rest of the pass.
    const stripe = getCardStripe()
    type Outcome = number | 'not_connected' | 'failed'
    let newPurchases: Outcome = 'not_connected'; let subscriptions: 'ok' | 'not_connected' | 'failed' = 'not_connected'
    if (stripe) {
      // Monthly payments first, with their own time, so a busy day of sales never hides a cancellation.
      try { subscriptions = (await checkSubscriptions(stripe, db)) === 0 ? 'ok' : 'failed' } catch (e) { subscriptions = 'failed'; console.error('[client-route] subscriptions:', sanitiseError(e, 'could not check')) }
      try { const r = await recordPayments(stripe, db); newPurchases = r.failed ? 'failed' : r.added } catch (e) { newPurchases = 'failed'; console.error('[client-route] payments:', sanitiseError(e, 'could not read')) }
    }

    // Before the work, so a slow outside system can never stop a person being told.
    const alerts = await tellSomeone(db)

    const synthexUrl = setting('SYNTHEX_URL') ?? 'https://synthex.social'
    const piUrl = setting('PI_CEO_API_URL'); const piKey = setting('CLIENT_ROUTE_PI_KEY'); const slackToken = setting('CLIENT_ROUTE_SLACK_TOKEN')
    const keys = clientKeys(process.env.SYNTHEX_CLIENT_KEYS)
    const done = await tick({
      store: routeStore(db),
      bridge: (item) => bridgeItem(item, founderId, {
        tasksDb: service as unknown as SupabaseLike,
        async linkTask(itemId, taskId) {
          const r = await db.rpc('portal_team_link_project_task', { p_item_id: itemId, p_task_id: taskId })
          return r.error ? { ok: false, message: r.error.message } : { ok: true }
        },
      }),
      synthex: synthexPort(synthexUrl, keys),
      pi: piUrl && piKey ? piPort(piUrl, piKey) : null,
      slack: slackToken ? slackPort(slackToken) : null,
      welcome: (c, mayAct) => sendWelcome(service, founderId, c, mayAct),
      siteUrl: SITE_URL,
      reviewUrl: setting('CLIENT_REVIEW_URL'),
    }, 25_000)
    return NextResponse.json({
      mode: (control as { mode: string }).mode, newPurchases, subscriptions, alerts, ...done,
      connected: { stripe: Boolean(stripe), synthexClients: Object.keys(keys).length, pi: Boolean(piUrl && piKey), slack: Boolean(slackToken) },
    })
  } catch (error) {
    return NextResponse.json({ error: sanitiseError(error, 'Client route failed') }, { status: 500 })
  }
}
