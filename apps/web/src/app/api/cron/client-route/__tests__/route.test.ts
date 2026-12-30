import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ order: [] as string[], alerts: [] as unknown[], control: vi.fn(), service: vi.fn() }))
const rpc = vi.fn(async (fn: string) => { h.order.push(fn); return { data: fn === 'client_route_claim_alerts' ? h.alerts : null, error: null } })
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: () => { h.service(); return { rpc, from: () => ({ select: () => ({ maybeSingle: h.control }) }) } } }))
vi.mock('@/lib/auth/founder-user-id', () => ({ getFounderUserId: () => 'f' }))

import { GET } from '../route'

const call = (auth = 'Bearer secret') => GET(new Request('https://unite-group.in/api/cron/client-route', { headers: { authorization: auth } }))
const mail = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => { h.order.push('email'); return new Response('{"message_ids":["1"]}') })

describe('the client route job', () => {
  beforeEach(() => {
    vi.clearAllMocks(); h.order.length = 0; h.alerts = []
    h.control.mockResolvedValue({ data: { mode: 'off' }, error: null })
    vi.stubEnv('CRON_SECRET', 'secret'); for (const k of ['CLIENT_ROUTE_PI_KEY', 'CLIENT_ROUTE_SLACK_TOKEN', 'SYNTHEX_CLIENT_KEYS', 'MAILTRAP_API_KEY']) vi.stubEnv(k, '')
    vi.stubGlobal('fetch', mail)
  })
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })
  it('refuses a caller without the job key, before touching the database in any way', async () => {
    expect((await call('Bearer wrong')).status).toBe(401)
    expect(h.service).not.toHaveBeenCalled(); expect(h.control).not.toHaveBeenCalled(); expect(rpc).not.toHaveBeenCalled(); expect(mail).not.toHaveBeenCalled()
  })
  it('does nothing until its tables exist', async () => {
    h.control.mockResolvedValueOnce({ data: null, error: { code: '42P01' } })
    expect((await call()).status).toBe(503); expect(rpc).not.toHaveBeenCalled()
  })
  it('says what is not connected, and takes no message or alert it cannot send', async () => {
    expect(await (await call()).json()).toEqual({ mode: 'off', alerts: 'not_connected', steps: 0, stopped: 0, sent: 0, notSent: 0, unsure: 0, elsewhere: 0, failed: 0, connected: { pi: false, slack: false, synthexClients: 0 } })
    expect(h.order).toEqual(['client_route_claim_run'])
  })
  it('tells a person by email first, then does the work', async () => {
    vi.stubEnv('MAILTRAP_API_KEY', 'k'); vi.stubEnv('CLIENT_ROUTE_SLACK_TOKEN', 't')
    h.alerts = [{ source: 'run', id: '1', until: 'x', who: 'Shop', why: 'A request needs you: plan ready' }]
    expect(await (await call()).json()).toMatchObject({ alerts: 1, connected: { slack: true } })
    expect(h.order).toEqual(['client_route_claim_alerts', 'email', 'client_route_alerts_sent', 'client_route_claim_message', 'client_route_claim_run'])
    expect(String(mail.mock.calls[0]![1]!.body)).toContain('plan ready')
  })
})
