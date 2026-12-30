// GET /api/cron/client-route, every 5 minutes. Tells a person about anything stuck, then runs one pass of the client route.
// client_route_control.mode decides what may move: 'off' (the default) moves nothing. Each outside system is optional and
// off until its own setting exists; a missing one is reported by name, never guessed around.

import { NextResponse } from 'next/server'

import { getFounderUserId } from '@/lib/auth/founder-user-id'
import { tellSomeone } from '@/lib/client-route/alerts'
import { piPort } from '@/lib/client-route/pi'
import { slackPort } from '@/lib/client-route/slack'
import { routeStore, type RpcClient } from '@/lib/client-route/store'
import { clientKeys, synthexPort } from '@/lib/client-route/synthex'
import { taskMaker } from '@/lib/client-route/task'
import { tick } from '@/lib/client-route/tick'
import type { SupabaseLike } from '@/lib/command-centre/tasks'
import { assertCronAuth } from '@/lib/cron-auth'
import { sanitiseError } from '@/lib/error-reporting'
import { SITE_URL } from '@/lib/public-site'
import { createServiceClient } from '@/lib/supabase/service'

export const dynamic = 'force-dynamic'
export const maxDuration = 300 // one slow Slack check can take most of a minute, and its result must still be saved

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

    // Before the work, so a slow outside system can never stop a person being told.
    const alerts = await tellSomeone(db)

    const piUrl = setting('PI_CEO_API_URL'); const piKey = setting('CLIENT_ROUTE_PI_KEY'); const slackToken = setting('CLIENT_ROUTE_SLACK_TOKEN')
    const keys = clientKeys(process.env.SYNTHEX_CLIENT_KEYS)
    const done = await tick({
      store: routeStore(db),
      task: taskMaker(db, service as unknown as SupabaseLike, founderId),
      synthex: synthexPort(setting('SYNTHEX_URL') ?? 'https://synthex.social', keys),
      pi: piUrl && piKey ? piPort(piUrl, piKey) : null,
      slack: slackToken ? slackPort(slackToken) : null,
      siteUrl: SITE_URL,
    })
    return NextResponse.json({
      mode: (control as { mode: string }).mode, alerts, ...done,
      connected: { synthexClients: Object.keys(keys).length, pi: Boolean(piUrl && piKey), slack: Boolean(slackToken) },
    })
  } catch (error) {
    return NextResponse.json({ error: sanitiseError(error, 'Client route failed') }, { status: 500 })
  }
}
