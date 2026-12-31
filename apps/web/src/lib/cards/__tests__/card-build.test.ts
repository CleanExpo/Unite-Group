import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/integrations/mailtrap', () => ({
  sendEmail: vi.fn(async () => 'msg-1'),
  leadAlertEmailTo: () => 'contact@unite-group.in',
  mailtrapFromEmail: () => 'contact@unite-group.in',
}))

import { sendEmail } from '@/lib/integrations/mailtrap'
import { BUILD_TIMEOUT_MS, buildCardForOrder, orderNumber, repairCovers, repairUnbuiltCards } from '../card-build'

type Admin = Parameters<typeof buildCardForOrder>[0]
const NOW = Date.parse('2026-12-29T00:00:00Z')
const OK = { data: [{ contact_id: 'c-1', card_slug: 'sample-client', created: true }], error: null }

interface State { alerted?: string | null; slug?: string | null }
/** A small stand-in for card_orders: update filters are honoured, so a claim that another run already holds matches no row. */
function db(rows: unknown[], rpc: (id: string) => unknown, listError: unknown = null, state: Record<string, State> = {}) {
  for (const r of rows as { id: string; card_build_alerted_at: string | null }[]) state[r.id] ??= { alerted: r.card_build_alerted_at }
  const filters: unknown[][] = []
  const chain: Record<string, unknown> = {}
  for (const m of ['is', 'in', 'or', 'order']) chain[m] = vi.fn((...a: unknown[]) => (filters.push([m, ...a]), chain))
  chain.limit = vi.fn(async () => ({ data: listError ? null : rows, error: listError }))
  const reread = vi.fn(async (id: string) => ({ data: { card_slug: state[id]?.slug ?? null }, error: null as unknown }))
  chain.select = vi.fn((...a: unknown[]) => {
    filters.push(['select', ...a])
    return a[0] === 'card_slug' ? { eq: (_c: string, id: string) => ({ maybeSingle: () => reread(id) }) } : chain
  })
  const attempted = vi.fn((_id: string, _at: string) => ({ data: [], error: null as unknown }))
  const afterClaim = vi.fn((answer: { data: unknown; error: unknown }) => answer)
  const update = vi.fn((values: Record<string, string | null>) => {
    const where: [string, unknown][] = []
    const run = () => {
      const id = where.find(([c]) => c === 'id')?.[1] as string
      if (values.card_build_attempted_at) return attempted(id, values.card_build_attempted_at)
      const now: Record<string, unknown> = { id, card_build_alerted_at: state[id]?.alerted ?? null, card_slug: state[id]?.slug ?? null }
      if (!where.every(([c, v]) => now[c] === v)) return { data: [], error: null }
      if ('card_build_alerted_at' in values) state[id] = { ...state[id], alerted: values.card_build_alerted_at }
      return { data: [{ id }], error: null }
    }
    const q = {
      eq: (c: string, v: unknown) => (where.push([c, v]), q),
      is: (c: string, v: unknown) => (where.push([c, v]), q),
      select: async () => afterClaim(run()),
      then: (done: (r: unknown) => unknown) => Promise.resolve(run()).then(done),
    }
    return q
  })
  const call = vi.fn(async (_fn: string, args: { p_order_id: string }) => rpc(args.p_order_id))
  return { admin: { from: vi.fn(() => ({ ...chain, update })), rpc: call } as unknown as Admin, filters, update, attempted, afterClaim, call, reread, state }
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
    expect((await buildCardForOrder(db([], () => { throw new Error('network') }).admin, 'o')).status).toBe('unconfirmed')
  })

  it('does not log the database message, which can hold the buyer’s details', async () => {
    await buildCardForOrder(db([], () => ({ data: null, error: { code: '23514', message: 'buyer@example.invalid' } })).admin, 'o')
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('buyer@example.invalid')
  })

  it('gives up waiting on a database that hangs', async () => {
    vi.useFakeTimers()
    const result = buildCardForOrder(db([], () => new Promise(() => {})).admin, 'o')
    await vi.advanceTimersByTimeAsync(BUILD_TIMEOUT_MS)
    expect((await result).status).toBe('unconfirmed')
  })
})

describe('repairUnbuiltCards', () => {
  it('asks only for orders with an intake and no card, and leaves old test orders alone', async () => {
    const { admin, filters } = db([], () => OK)
    expect(await repairUnbuiltCards(admin, NOW)).toEqual({ status: 'ok', waiting: 0, built: 0, failed: 0, unconfirmed: 0 })
    expect(filters).toContainEqual(['select', 'id, livemode, card_build_alerted_at, card_order_intakes!inner(created_at)'])
    expect(filters).toContainEqual(['is', 'card_slug', null])
    expect(filters).toContainEqual(['in', 'tier', ['ready', 'custom']])
    expect(filters).toContainEqual(['or', 'livemode.eq.true,created_at.gte.2026-12-22T00:00:00.000Z'])
  })

  it('one order that cannot be built does not stop the next', async () => {
    const { admin } = db([row('bad', 5), row('good', 5)], (id) => (id === 'bad' ? { data: null, error: { code: '23514' } } : OK))
    expect(await repairUnbuiltCards(admin, NOW)).toEqual({ status: 'partial', waiting: 2, built: 1, failed: 1, unconfirmed: 0 })
    expect(sendEmail).not.toHaveBeenCalled()
  })

  it('tries the least recently tried first and records the attempt, so fifty stuck orders cannot strand a new one', async () => {
    const { admin, filters, attempted, call } = db([row('a', 5), row('b', 5)], () => OK)
    await repairUnbuiltCards(admin, NOW)
    const orders = filters.filter(([m]) => m === 'order')
    expect(orders[0]).toEqual(['order', 'card_build_attempted_at', { ascending: true, nullsFirst: true }])
    expect(attempted.mock.calls.map(([id]) => id)).toEqual(['a', 'b'])
    // each is marked as it is started: a run cut short during 'a' leaves 'b' unmarked, so it comes first next time
    expect(call.mock.invocationCallOrder[0]).toBeLessThan(attempted.mock.invocationCallOrder[1])
    expect(attempted.mock.invocationCallOrder[0]).toBeLessThan(call.mock.invocationCallOrder[0])
  })

  it('still builds when the attempt cannot be recorded', async () => {
    const { admin, attempted } = db([row('a', 5)], () => OK)
    attempted.mockReturnValueOnce({ data: [], error: { code: '42501' } })
    expect((await repairUnbuiltCards(admin, NOW)).built).toBe(1)
  })

  const stuck = 31
  const refused = () => ({ data: null, error: { code: '23514' } })

  it('waits thirty minutes before it tells the founder', async () => {
    await repairUnbuiltCards(db([row('new', 30)], refused).admin, NOW)
    expect(sendEmail).not.toHaveBeenCalled()
  })

  it('tells the founder once when an order stays stuck', async () => {
    const { admin, state } = db([row('new', stuck), row('told', stuck, { card_build_alerted_at: '2026-12-28T00:00:00Z' })], refused)
    await repairUnbuiltCards(admin, NOW)
    expect(sendEmail).toHaveBeenCalledTimes(1)
    expect(vi.mocked(sendEmail).mock.calls[0][0].text).toContain('Card order new ')
    expect(state.new.alerted).toBeTruthy()
  })

  it('claims only what was checked: no card linked, and never that the client is missing', async () => {
    await repairUnbuiltCards(db([row('0a1b2c3d-long-id', stuck)], refused).admin, NOW)
    const { text } = vi.mocked(sendEmail).mock.calls[0][0]
    expect(text).toContain(`Card order ${orderNumber('0a1b2c3d-long-id')} is paid`)
    expect(text).toContain('no card linked when it was last checked')
    expect(text).not.toMatch(/client/i)
  })

  it('a claim whose answer was lost is given back, so the next run still tells the founder', async () => {
    const { admin, afterClaim, state } = db([row('new', stuck)], refused)
    afterClaim.mockReturnValueOnce({ data: null, error: { code: '' } })
    await repairUnbuiltCards(admin, NOW)
    expect(sendEmail).not.toHaveBeenCalled()
    expect(state.new.alerted).toBeNull()
    await repairUnbuiltCards(admin, NOW)
    expect(sendEmail).toHaveBeenCalledTimes(1)
  })

  it('two runs at once on the same stuck order send one email', async () => {
    const { admin } = db([row('new', stuck)], refused)
    await Promise.all([repairUnbuiltCards(admin, NOW), repairUnbuiltCards(admin, NOW)])
    expect(sendEmail).toHaveBeenCalledTimes(1)
  })

  it('counts a build whose answer was lost as built, and does not alert', async () => {
    const state: Record<string, State> = {}
    const { admin } = db([row('lost', stuck)], (id) => {
      state[id] = { ...state[id], slug: 'sample-client' }
      throw new Error('connection dropped')
    }, null, state)
    expect(await repairUnbuiltCards(admin, NOW)).toEqual({ status: 'ok', waiting: 1, built: 1, failed: 0, unconfirmed: 0 })
    expect(sendEmail).not.toHaveBeenCalled()
  })

  it('says unconfirmed, not failed, when no answer came back and no card shows yet', async () => {
    const { admin } = db([row('slow', stuck)], () => { throw new Error('connection dropped') })
    expect(await repairUnbuiltCards(admin, NOW)).toEqual({ status: 'partial', waiting: 1, built: 0, failed: 0, unconfirmed: 1 })
    expect(vi.mocked(sendEmail).mock.calls[0][0].text).not.toMatch(/could not|failed/)
  })

  it('does not alert when the card appeared between the check and the alert', async () => {
    const state: Record<string, State> = {}
    const { admin, reread } = db([row('late', stuck)], refused, null, state)
    reread.mockImplementationOnce(async () => {
      state.late = { ...state.late, slug: 'sample-client' }
      return { data: { card_slug: null }, error: null }
    })
    await repairUnbuiltCards(admin, NOW)
    expect(sendEmail).not.toHaveBeenCalled()
  })

  it.each([
    ['was not sent', () => vi.mocked(sendEmail).mockResolvedValueOnce(null)],
    ['failed', () => vi.mocked(sendEmail).mockRejectedValueOnce(new Error('HTTP 500'))],
  ])('gives the alert back when the email %s, so the next run tries again', async (_label, arrange) => {
    arrange()
    const { admin, state } = db([row('new', 60)], refused)
    await repairUnbuiltCards(admin, NOW)
    expect(state.new.alerted).toBeNull()
    await repairUnbuiltCards(admin, NOW)
    expect(sendEmail).toHaveBeenCalledTimes(2)
    expect(state.new.alerted).toBeTruthy()
  })

  it('covers every real order, and a test order for seven days', () => {
    expect(repairCovers({ livemode: true, createdAt: '2026-01-01T00:00:00Z' }, NOW)).toBe(true)
    expect(repairCovers({ livemode: false, createdAt: '2026-12-22T00:00:00Z' }, NOW)).toBe(true)
    expect(repairCovers({ livemode: false, createdAt: '2026-12-21T23:59:59Z' }, NOW)).toBe(false)
  })

  it('is quiet before the migration is applied and loud when the list cannot be read', async () => {
    expect((await repairUnbuiltCards(db([], () => OK, { code: '42703' }).admin, NOW)).status).toBe('not_applied')
    await expect(repairUnbuiltCards(db([], () => OK, { code: '57014' }).admin, NOW)).rejects.toThrow('57014')
  })
})
