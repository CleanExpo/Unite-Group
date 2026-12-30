import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const control = vi.fn(async (): Promise<{ data: unknown; error: unknown }> => ({ data: { mode: 'off' }, error: null }))
const rpc = vi.fn(async (fn: string) => ({ data: fn === 'client_route_alerts' ? [] : null, error: null as { message: string } | null }))
const service = { rpc, from: () => ({ select: () => ({ maybeSingle: control }) }) }
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: () => service }))
vi.mock('@/lib/auth/founder-user-id', () => ({ getFounderUserId: () => 'f' }))
const stripe = vi.fn((): unknown => null)
vi.mock('@/lib/integrations/stripe/client', () => ({ getCardStripe: () => stripe() }))

import { GET } from '../route'

const call = (auth = 'Bearer secret') => GET(new Request('https://unite-group.in/api/cron/client-route', { headers: { authorization: auth } }))

describe('the client route job', () => {
  beforeEach(() => { rpc.mockClear(); vi.stubEnv('CRON_SECRET', 'secret'); for (const k of ['CLIENT_ROUTE_PI_KEY', 'CLIENT_ROUTE_SLACK_TOKEN', 'SYNTHEX_CLIENT_KEYS']) vi.stubEnv(k, '') })
  afterEach(() => vi.unstubAllEnvs())
  it('refuses a caller without the job key, before touching the database', async () => {
    expect((await call('Bearer wrong')).status).toBe(401); expect(rpc).not.toHaveBeenCalled()
  })
  it('does nothing until its tables exist', async () => {
    control.mockResolvedValueOnce({ data: null, error: { code: '42P01' } })
    expect((await call()).status).toBe(503); expect(rpc).not.toHaveBeenCalled()
  })
  it('says what is not connected, and claims no Slack message without a Slack key', async () => {
    expect(await (await call()).json()).toMatchObject({ mode: 'off', newPurchases: 'not_connected', subscriptions: 'not_connected', connected: { stripe: false, pi: false, slack: false, synthexClients: 0 } })
    expect(rpc.mock.calls.map((c) => c[0])).not.toContain('client_route_claim_message')
  })
  it('still tells a person and does the work when Stripe is down', async () => {
    stripe.mockReturnValueOnce({ checkout: { sessions: { list: () => { throw new Error('down') } } } })
    expect(await (await call()).json()).toMatchObject({ newPurchases: 'failed' })
    expect(rpc.mock.calls.map((c) => c[0])).toEqual(expect.arrayContaining(['client_route_alerts', 'client_route_claim_run']))
  })
})
