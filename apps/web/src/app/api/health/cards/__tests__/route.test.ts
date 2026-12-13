import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/server', () => ({ getUser: vi.fn() }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: vi.fn() }))
// The main-account client must never be used by this route: calling it throws.
vi.mock('@/lib/integrations/stripe/client', () => ({
  getCardStripe: vi.fn(() => null),
  getStripe: vi.fn(() => {
    throw new Error('main Stripe account used by the card health check')
  }),
}))

import { getUser } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getCardStripe, getStripe } from '@/lib/integrations/stripe/client'
import { CARD_ENV_NAMES, GET, INTAKE_PAYLOAD_COLUMNS } from '../route'

// hasPrivateAccess is deliberately NOT mocked: founder identity is part of what this suite proves.
const FOUNDER = 'founder-1'
const SENTINEL = 'sentinel-value-not-a-real-credential'

type ProbeError = { code?: string; message?: string } | null

/** answer(table, column) decides what the database API says for each probe. */
function db(answer: (table: string, column: string) => ProbeError | Error) {
  const limits: number[] = []
  ;(createServiceClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
    from: (table: string) => ({
      select: (column: string) => ({
        limit: async (n: number) => {
          limits.push(n)
          const result = answer(table, column)
          if (result instanceof Error) throw result
          return { data: [{ [column]: SENTINEL }], error: result }
        },
      }),
    }),
  })
  return limits
}

const leaves = (v: unknown): unknown[] => (v !== null && typeof v === 'object' ? Object.values(v).flatMap(leaves) : [v])

describe('GET /api/health/cards', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv('FOUNDER_ALLOWED_USER_IDS', FOUNDER)
    vi.stubEnv('FOUNDER_ALLOWED_EMAILS', '')
    for (const name of CARD_ENV_NAMES) vi.stubEnv(name, '')
    ;(getUser as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ id: FOUNDER, email: 'founder@example.invalid' })
    db(() => null)
    vi.mocked(getCardStripe).mockReturnValue(null)
  })
  afterEach(() => vi.unstubAllEnvs())

  it('refuses without a login, before touching the database', async () => {
    ;(getUser as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(null)
    expect((await GET()).status).toBe(401)
    expect(createServiceClient).not.toHaveBeenCalled()
  })

  it('refuses a logged-in user who is not the founder, before touching the database', async () => {
    ;(getUser as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ id: 'someone-else', email: 'x@example.invalid' })
    expect((await GET()).status).toBe(403)
    expect(createServiceClient).not.toHaveBeenCalled()
  })

  it('reports every env name as a boolean and never the value', async () => {
    vi.stubEnv('STRIPE_WEBHOOK_SECRET', SENTINEL)
    vi.stubEnv('STRIPE_CARD_PAYMENT_LINK_IDS', SENTINEL)
    const res = await GET()
    const raw = await res.clone().text()
    const body = await res.json()
    expect(raw).not.toContain(SENTINEL)
    expect(Object.keys(body.env).sort()).toEqual([...CARD_ENV_NAMES].sort())
    expect(body.env.STRIPE_WEBHOOK_SECRET).toBe(true)
    expect(body.env.STRIPE_CARD_PAYMENT_LINK_IDS).toBe(true)
    expect(body.env.MAILTRAP_API_KEY).toBe(false)
  })

  it('reports the card account key and its webhook secret, which the card checkout and its webhook need (UNI-3855)', async () => {
    expect(CARD_ENV_NAMES).toContain('CARD_STRIPE_SECRET_KEY')
    expect(CARD_ENV_NAMES).toContain('CARD_STRIPE_WEBHOOK_SECRET')
    vi.stubEnv('CARD_STRIPE_WEBHOOK_SECRET', SENTINEL)
    const res = await GET()
    const raw = await res.clone().text()
    const { env } = await res.json()
    expect(raw).not.toContain(SENTINEL)
    expect(env.CARD_STRIPE_WEBHOOK_SECRET).toBe(true)
    expect(env.CARD_STRIPE_SECRET_KEY).toBe(false)
  })

  it('reads a placeholder or blank env value as not set', async () => {
    vi.stubEnv('MAILTRAP_API_KEY', 'your-key-here')
    vi.stubEnv('STRIPE_WEBHOOK_SECRET', '   ')
    const { env } = await (await GET()).json()
    expect(env.MAILTRAP_API_KEY).toBe(false)
    expect(env.STRIPE_WEBHOOK_SECRET).toBe(false)
  })

  it('every leaf of the answer is a boolean, in every database state', async () => {
    const states: Array<(t: string, c: string) => ProbeError | Error> = [
      () => null,
      () => ({ code: '42703', message: `column does not exist ${SENTINEL}` }),
      () => ({ code: '42501', message: `permission denied ${SENTINEL}` }),
      () => new Error(SENTINEL),
    ]
    for (const state of states) {
      db(state)
      const res = await GET()
      expect(res.status).toBe(200)
      expect(await res.clone().text()).not.toContain(SENTINEL)
      for (const leaf of leaves(await res.json())) expect(typeof leaf).toBe('boolean')
    }
  })

  it('all true when the migrations are applied, and asks for no rows', async () => {
    const limits = db(() => null)
    const body = await (await GET()).json()
    expect(Object.keys(body.card_order_intakes_columns).sort()).toEqual([...INTAKE_PAYLOAD_COLUMNS].sort())
    expect(Object.values(body.card_order_intakes_columns).every((v) => v === true)).toBe(true)
    expect(body.card_order_emails_table).toBe(true)
    expect(body.schema_checked).toBe(true)
    expect(limits).toHaveLength(INTAKE_PAYLOAD_COLUMNS.length + 1)
    expect(limits.every((n) => n === 0)).toBe(true)
  })

  it('answers 200 with false, checked, for what production said on 2 Nov 2026 (42703 and PGRST205)', async () => {
    db((table) => (table === 'card_order_emails' ? { code: 'PGRST205' } : { code: '42703' }))
    const res = await GET()
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(Object.values(body.card_order_intakes_columns).every((v) => v === false)).toBe(true)
    expect(body.card_order_emails_table).toBe(false)
    expect(body.schema_checked).toBe(true)
  })

  it('tells each column apart', async () => {
    db((_t, column) => (column === 'brief' ? { code: '42703' } : null))
    const { card_order_intakes_columns: columns } = await (await GET()).json()
    expect(columns.brief).toBe(false)
    expect(columns.film).toBe(true)
  })

  it('a permission error is unknown, not a missing migration', async () => {
    db(() => ({ code: '42501' }))
    const res = await GET()
    expect(res.status).toBe(200)
    expect((await res.json()).schema_checked).toBe(false)
  })

  it('a thrown probe is unknown and the other answers survive', async () => {
    db((_t, column) => (column === 'film' ? new Error('network') : null))
    const body = await (await GET()).json()
    expect(body.schema_checked).toBe(false)
    expect(body.card_order_intakes_columns.film).toBe(false)
    expect(body.card_order_intakes_columns.brief).toBe(true)
  })

  it('no service client: still 200 with the env answers, schema unchecked', async () => {
    ;(createServiceClient as unknown as ReturnType<typeof vi.fn>).mockImplementation(() => {
      throw new Error('service key unset')
    })
    vi.stubEnv('MAILTRAP_API_KEY', SENTINEL)
    const res = await GET()
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.env.MAILTRAP_API_KEY).toBe(true)
    expect(body.schema_checked).toBe(false)
    expect(body.card_order_emails_table).toBe(false)
  })
})

// UNI-3932: can the card key read Checkout Sessions? The thanks page reads the buyer's session back with it.
describe('GET /api/health/cards, card key read check', () => {
  /** A card client whose one-item list resolves with `result` or throws it. */
  function cardList(result: unknown, throws = false) {
    const list = vi.fn(async () => {
      if (throws) throw result
      return result
    })
    vi.mocked(getCardStripe).mockReturnValue({ checkout: { sessions: { list } } } as never)
    return list
  }
  const permissionError = Object.assign(new Error('The provided key does not have the required permissions'), {
    type: 'StripePermissionError',
    statusCode: 403,
  })

  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv('FOUNDER_ALLOWED_USER_IDS', FOUNDER)
    vi.stubEnv('FOUNDER_ALLOWED_EMAILS', '')
    for (const name of CARD_ENV_NAMES) vi.stubEnv(name, '')
    ;(getUser as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ id: FOUNDER, email: 'founder@example.invalid' })
    db(() => null)
    vi.mocked(getCardStripe).mockReturnValue(null)
  })
  afterEach(() => vi.unstubAllEnvs())

  it('without the card key: unchecked, and no Stripe call at all', async () => {
    const body = await (await GET()).json()
    expect(body.card_key_checked).toBe(false)
    expect(body.card_key_reads_checkout_sessions).toBe(false)
    expect(getStripe).not.toHaveBeenCalled()
  })

  it('a key that can read: checked and true, from a one-item list, with no session data in the answer', async () => {
    const list = cardList({ object: 'list', data: [{ id: `cs_${SENTINEL}`, customer_details: { email: SENTINEL } }], has_more: true })
    const res = await GET()
    const raw = await res.clone().text()
    const body = await res.json()
    expect(list).toHaveBeenCalledTimes(1)
    expect(list).toHaveBeenCalledWith({ limit: 1 })
    expect(body.card_key_checked).toBe(true)
    expect(body.card_key_reads_checkout_sessions).toBe(true)
    expect(raw).not.toContain(SENTINEL)
    expect(getStripe).not.toHaveBeenCalled()
  })

  it('a key without read permission (403): checked and false', async () => {
    cardList(permissionError, true)
    const res = await GET()
    const raw = await res.clone().text()
    const body = await res.json()
    expect(res.status).toBe(200)
    expect(body.card_key_checked).toBe(true)
    expect(body.card_key_reads_checkout_sessions).toBe(false)
    expect(raw).not.toContain('required permissions')
  })

  it.each([
    ['a network failure', Object.assign(new Error(SENTINEL), { type: 'StripeConnectionError' })],
    ['an invalid key (401)', Object.assign(new Error(SENTINEL), { type: 'StripeAuthenticationError', statusCode: 401 })],
    ['a Stripe outage (500)', Object.assign(new Error(SENTINEL), { type: 'StripeAPIError', statusCode: 500 })],
  ])('%s: unchecked, never read as a permission answer', async (_n, err) => {
    cardList(err, true)
    const res = await GET()
    const raw = await res.clone().text()
    const body = await res.json()
    expect(res.status).toBe(200)
    expect(body.card_key_checked).toBe(false)
    expect(body.card_key_reads_checkout_sessions).toBe(false)
    expect(raw).not.toContain(SENTINEL)
  })

  it('refuses a non-founder before asking Stripe', async () => {
    const list = cardList({ object: 'list', data: [], has_more: false })
    ;(getUser as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ id: 'someone-else', email: 'x@example.invalid' })
    expect((await GET()).status).toBe(403)
    expect(list).not.toHaveBeenCalled()
  })

  it('every leaf of the answer is still a boolean, whatever Stripe says', async () => {
    for (const setup of [() => cardList({ object: 'list', data: [], has_more: false }), () => cardList(permissionError, true), () => cardList(new Error('x'), true)]) {
      setup()
      const body = await (await GET()).json()
      expect(leaves(body).every((v) => typeof v === 'boolean')).toBe(true)
    }
  })
})
