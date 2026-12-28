import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/integrations/mailtrap', () => ({
  sendEmail: vi.fn(async () => 'msg-1'),
  leadAlertEmailTo: () => 'contact@unite-group.in',
  mailtrapFromEmail: () => 'contact@unite-group.in',
}))

import { sendEmail } from '@/lib/integrations/mailtrap'
import { ALERT_AFTER_MS, BUILD_TIMEOUT_MS, buildCardForOrder, repairUnbuiltCards } from '../card-build'

type Admin = Parameters<typeof buildCardForOrder>[0]
const NOW = Date.parse('2026-12-29T00:00:00Z')
const OK = { data: [{ contact_id: 'c-1', card_slug: 'sample-client', created: true }], error: null }

function db(rows: unknown[], rpc: (id: string) => unknown, listError: unknown = null) {
  const filters: unknown[][] = []
  const chain: Record<string, unknown> = {}
  for (const m of ['select', 'is', 'in', 'or', 'order']) chain[m] = vi.fn((...a: unknown[]) => (filters.push([m, ...a]), chain))
  chain.limit = vi.fn(async () => ({ data: listError ? null : rows, error: listError }))
  const markEq = vi.fn(async () => ({ error: null }))
  const update = vi.fn(() => ({ eq: markEq }))
  const call = vi.fn(async (_fn: string, args: { p_order_id: string }) => rpc(args.p_order_id))
  return { admin: { from: vi.fn(() => ({ ...chain, update })), rpc: call } as unknown as Admin, filters, update, markEq, call }
}
const row = (id: string, minutesOld: number, extra = {}) => ({
  id, livemode: true, card_build_alerted_at: null, card_order_intakes: { created_at: new Date(NOW - minutesOld * 60_000).toISOString() }, ...extra,
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('buildCardForOrder', () => {
  it('returns the client and card the database made', async () => {
    const { admin, call } = db([], () => OK)
    expect(await buildCardForOrder(admin, 'o-1')).toEqual({ status: 'built', slug: 'sample-client', contactId: 'c-1', created: true })
    expect(call).toHaveBeenCalledWith('card_intake_to_client', { p_order_id: 'o-1' })
  })

  it.each([['PGRST202'], ['42883']])('says not applied when the function is not there yet (%s)', async (code) => {
    expect(await buildCardForOrder(db([], () => ({ data: null, error: { code } })).admin, 'o-1')).toEqual({ status: 'not_applied' })
  })

  it('never reports success for an empty answer, an error or a rejected call', async () => {
    expect((await buildCardForOrder(db([], () => ({ data: [], error: null })).admin, 'o')).status).toBe('failed')
    expect((await buildCardForOrder(db([], () => ({ data: null, error: { code: '23514' } })).admin, 'o')).status).toBe('failed')
    expect((await buildCardForOrder(db([], () => { throw new Error('network') }).admin, 'o')).status).toBe('failed')
  })

  it('does not log the database message, which can hold the buyer’s details', async () => {
    await buildCardForOrder(db([], () => ({ data: null, error: { code: '23514', message: 'buyer@example.invalid' } })).admin, 'o')
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('buyer@example.invalid')
  })

  it('gives up waiting on a database that hangs', async () => {
    vi.useFakeTimers()
    const result = buildCardForOrder(db([], () => new Promise(() => {})).admin, 'o')
    await vi.advanceTimersByTimeAsync(BUILD_TIMEOUT_MS)
    expect((await result).status).toBe('failed')
  })
})

describe('repairUnbuiltCards', () => {
  it('asks only for orders with an intake and no card, and leaves old test orders alone', async () => {
    const { admin, filters } = db([], () => OK)
    expect(await repairUnbuiltCards(admin, NOW)).toEqual({ status: 'ok', waiting: 0, built: 0, failed: 0 })
    expect(filters).toContainEqual(['select', 'id, livemode, card_build_alerted_at, card_order_intakes!inner(created_at)'])
    expect(filters).toContainEqual(['is', 'card_slug', null])
    expect(filters).toContainEqual(['in', 'tier', ['ready', 'custom']])
    expect(filters).toContainEqual(['or', 'livemode.eq.true,created_at.gte.2026-12-22T00:00:00.000Z'])
  })

  it('one order that cannot be built does not stop the next', async () => {
    const { admin } = db([row('bad', 5), row('good', 5)], (id) => (id === 'bad' ? { data: null, error: { code: '23514' } } : OK))
    expect(await repairUnbuiltCards(admin, NOW)).toEqual({ status: 'partial', waiting: 2, built: 1, failed: 1 })
    expect(sendEmail).not.toHaveBeenCalled()
  })

  it('tells the founder once when an order stays stuck', async () => {
    const stuck = ALERT_AFTER_MS / 60_000 + 1
    const { admin, update, markEq } = db([row('new', stuck), row('told', stuck, { card_build_alerted_at: '2026-12-28T00:00:00Z' })], () => ({ data: null, error: { code: '23514' } }))
    await repairUnbuiltCards(admin, NOW)
    expect(sendEmail).toHaveBeenCalledTimes(1)
    expect(update).toHaveBeenCalledTimes(1)
    expect(markEq).toHaveBeenCalledWith('id', 'new')
  })

  it('does not mark an alert that did not send, so the next run tries again', async () => {
    vi.mocked(sendEmail).mockResolvedValueOnce(null)
    const { admin, update } = db([row('new', 60)], () => ({ data: null, error: { code: '23514' } }))
    await repairUnbuiltCards(admin, NOW)
    expect(update).not.toHaveBeenCalled()
  })

  it('is quiet before the migration is applied and loud when the list cannot be read', async () => {
    expect((await repairUnbuiltCards(db([], () => OK, { code: '42703' }).admin, NOW)).status).toBe('not_applied')
    await expect(repairUnbuiltCards(db([], () => OK, { code: '57014' }).admin, NOW)).rejects.toThrow('57014')
  })
})
