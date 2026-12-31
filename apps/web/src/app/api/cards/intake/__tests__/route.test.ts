import { readFileSync } from 'node:fs'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

vi.mock('@/lib/supabase/service', () => ({ createServiceClient: vi.fn() }))
vi.mock('@/lib/integrations/mailtrap', () => ({
  sendEmail: vi.fn(async () => 'msg-1'),
  leadAlertEmailTo: () => 'contact@unite-group.in',
  mailtrapFromEmail: () => 'contact@unite-group.in',
}))

import { createServiceClient } from '@/lib/supabase/service'
import { sendEmail } from '@/lib/integrations/mailtrap'
import { POST } from '../route'

const ORDER = { id: 'order-1', founder_id: 'founder-1', customer_email: 'sample@example.invalid', tier: 'ready', livemode: false }
const BODY = {
  session_id: 'cs_test_a1',
  film: 'forge',
  name: 'Sample Client',
  business: 'Sample Plumbing Co',
  email: 'sample@example.invalid',
  contact_details: 'Sample Client, Director, 0400 000 000',
  logo_link: 'https://example.invalid/logo.png',
  brief: '',
  where_met: 'Expo stand',
}

const req = (body: unknown, raw = false) =>
  new NextRequest('http://localhost/api/cards/intake', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: raw ? String(body) : JSON.stringify(body),
  })

/** card_orders: select().eq().limit() resolves to `orders`; card_order_intakes: insert() resolves to `insert`. */
function mockDb(
  orders: { data: unknown[] | null; error?: unknown },
  insertResult: { error?: unknown } = { error: null },
  existing: unknown[] = [],
  extras: { data: unknown[] | null; error?: unknown; hang?: boolean } = { data: [] },
) {
  // The extra-business read: select('customer_email, quantity').eq()....ilike() resolves to `extras`.
  const extrasEq = vi.fn(() => extrasChain)
  const extrasIlike = vi.fn(() => (extras.hang ? new Promise(() => {}) : Promise.resolve({ error: null, ...extras })))
  const extrasChain = { eq: extrasEq, ilike: extrasIlike }
  const eq = vi.fn(() => ({ limit: vi.fn(async () => ({ error: null, ...orders })) }))
  // insert(row).select('id').single(): the claim insert returns the new row id (or the error).
  const insert = vi.fn(() => ({
    select: () => ({ single: async () => ({ data: insertResult.error ? null : { id: 'intake-new' }, error: insertResult.error ?? null }) }),
  }))
  const existingEq = vi.fn(() => ({ limit: vi.fn(async () => ({ error: null, data: existing })) }))
  const update = vi.fn(() => ({ eq: vi.fn(async () => ({ error: null })) }))
  ;(createServiceClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
    from: vi.fn((t: string) =>
      t === 'card_orders'
        ? { select: vi.fn((cols: string) => (cols.includes('quantity') ? extrasChain : { eq })) }
        : { insert, update, select: vi.fn(() => ({ eq: existingEq })) },
    ),
  })
  return { eq, insert, update, extrasEq, extrasIlike }
}

/**
 * A stateful card_order_intakes with a real UNIQUE(order_id): the first insert wins, later ones get 23505.
 * insert yields to the event loop first so two concurrent requests both pass the "existing" read, as in production.
 */
function statefulDb(opts: { updateError?: unknown; rpc?: () => Promise<unknown> } = {}) {
  type Row = { id: string; order_id: string; delivery_state: string; [k: string]: unknown }
  const rows = new Map<string, Row>()
  let n = 0
  const insert = vi.fn((row: { order_id: string }) => ({
    select: () => ({
      single: async () => {
        await Promise.resolve()
        await Promise.resolve()
        if ([...rows.values()].some((r) => r.order_id === row.order_id)) return { data: null, error: { code: '23505' } }
        const id = `intake-${++n}`
        rows.set(id, { ...row, id, delivery_state: 'pending', ...row } as Row)
        return { data: { id }, error: null }
      },
    }),
  }))
  const update = vi.fn((patch: Record<string, unknown>) => ({
    eq: async (_col: string, id: string) => {
      if (opts.updateError) return { error: opts.updateError }
      Object.assign(rows.get(id)!, patch)
      return { error: null }
    },
  }))
  const del = vi.fn()
  const rpc = vi.fn(opts.rpc ?? (async () => ({ data: [{ contact_id: 'c-1', card_slug: 'sample-client', created: true }], error: null })))
  ;(createServiceClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
    rpc,
    from: vi.fn((t: string) =>
      t === 'card_orders'
        ? { select: () => ({ eq: () => ({ limit: async () => ({ error: null, data: [ORDER] }) }) }) }
        : {
            insert,
            update,
            delete: del,
            select: () => ({ eq: () => ({ limit: async () => ({ error: null, data: [...rows.values()].map((r) => ({ id: r.id })) }) }) }),
          },
    ),
  })
  return { insert, update, del, rows, rpc }
}

describe('POST /api/cards/intake', () => {
  beforeEach(() => vi.clearAllMocks())
  afterEach(() => vi.restoreAllMocks())

  it('stores the intake against the order found by its reference, with the order founder', async () => {
    const db = mockDb({ data: [ORDER] })
    const res = await POST(req(BODY))
    expect(res.status).toBe(201)
    expect(db.insert).toHaveBeenCalledWith({
      order_id: 'order-1',
      founder_id: 'founder-1',
      name: 'Sample Client',
      business: 'Sample Plumbing Co',
      email: 'sample@example.invalid',
      where_met: 'Expo stand',
      film: 'forge',
      contact_details: 'Sample Client, Director, 0400 000 000',
      logo_link: 'https://example.invalid/logo.png',
      brief: null,
      delivery_state: 'pending',
    })
  })

  it.each([
    ['0491 570 006', '0491 570 006'],
    [' (02) 5550 1234 ', '02 5550 1234'],
    ['+61 (0)491 570 006', '0491 570 006'],
    ['+61 2 5550 1234', '02 5550 1234'],
    ['+61 1300 975 707', '1300 975 707'],
    ['1300 000 000', '1300 000 000'],
    ['0491.570.006', '0491 570 006'],
    ['0491\u00a0570  006', '0491 570 006'],
    ['+61.(0)491.570.006', '0491 570 006'],
    ['+61 0491 570 006', '0491 570 006'],
    ['1800-000-000', '1800 000 000'],
    ['13 12 34', '13 12 34'],
    ['04' + ' '.repeat(22) + '91570006', '0491 570 006'],
    ['04' + ' '.repeat(120) + '91570006', '0491 570 006'],
  ])('stores the phone typed in the phone box: %s', async (typed, stored) => {
    const db = mockDb({ data: [ORDER] })
    expect((await POST(req({ ...BODY, phone: typed }))).status).toBe(201)
    expect(db.insert).toHaveBeenCalledWith(expect.objectContaining({ phone: stored }))
    expect(vi.mocked(sendEmail).mock.calls[0][0].text).toContain(`Phone for the card: ${stored}`)
  })

  it('stores only a phone the card itself accepts, or the order could never be built', async () => {
    const sql = readFileSync('supabase/migrations/20261025090000_card_profiles.sql', 'utf8')
    const card = new RegExp(/phone ~ '([^']+)'/.exec(sql)![1])
    expect(card.test('0491.570.006')).toBe(false)
    for (const typed of ['0491.570.006', '1300 000 000', '02-5550-1234', '(02) 5550.1234', '+61(0)491570006', '131234', '.0491570006.']) {
      const db = mockDb({ data: [ORDER] })
      expect((await POST(req({ ...BODY, phone: typed }))).status).toBe(201)
      expect(db.insert.mock.calls[0][0].phone).toMatch(card)
    }
  })

  it('never takes a phone out of the contact details', async () => {
    const db = mockDb({ data: [ORDER] })
    expect((await POST(req({ ...BODY, phone: '' }))).status).toBe(201)
    expect(db.insert).toHaveBeenCalledWith(expect.not.objectContaining({ phone: expect.anything() }))
    expect(vi.mocked(sendEmail).mock.calls[0][0].text).toContain('Phone for the card: (not given)')
  })

  it.each([[null], [[]], ['text'], [7]])('refuses a body that is not an object: %j', async (body) => {
    const db = mockDb({ data: [ORDER] })
    const res = await POST(req(body))
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Invalid JSON body' })
    expect(db.eq).not.toHaveBeenCalled()
    expect(db.insert).not.toHaveBeenCalled()
  })

  it('looks the order up by the checkout session id and nothing else', async () => {
    const db = mockDb({ data: [ORDER] })
    await POST(req(BODY))
    expect(db.eq).toHaveBeenCalledTimes(1)
    expect(db.eq).toHaveBeenCalledWith('stripe_session_id', 'cs_test_a1')
  })

  it('lets the real buyer in whatever the case or spacing of their email', async () => {
    const db = mockDb({ data: [ORDER] })
    const res = await POST(req({ ...BODY, email: ' Sample@Example.Invalid ' }))
    expect(res.status).toBe(201)
    expect(db.insert).toHaveBeenCalledTimes(1)
  })

  it('stores the intake when Stripe recorded no email for the order', async () => {
    const db = mockDb({ data: [{ ...ORDER, customer_email: null }] })
    expect((await POST(req(BODY))).status).toBe(201)
    expect(db.insert).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['a readable client reference sent as the id', { ...BODY, session_id: 'sample-plumbing-2610' }],
    ['a readable reference sent in the old ref field', { name: BODY.name, email: BODY.email, ref: 'sample-plumbing-2610' }],
    ['a readable reference beside a session id', { ...BODY, ref: 'sample-plumbing-2610', session_id: undefined }],
  ])('a guessed or readable reference cannot claim an order: %s', async (_l, body) => {
    const db = mockDb({ data: [ORDER] })
    const res = await POST(req(body))
    expect(res.status).toBe(400)
    expect(db.eq).not.toHaveBeenCalled()
    expect(db.insert).not.toHaveBeenCalled()
  })

  it('answers a wrong session id exactly as an unknown one, and a wrong email the same way', async () => {
    const unknown = mockDb({ data: [] })
    const a = await POST(req({ ...BODY, session_id: 'cs_test_zzz' }))
    const aBody = await a.json()
    expect(unknown.insert).not.toHaveBeenCalled()
    const wrongEmail = mockDb({ data: [ORDER] })
    const b = await POST(req({ ...BODY, email: 'someone-else@example.invalid' }))
    expect(wrongEmail.insert).not.toHaveBeenCalled()
    expect(a.status).toBe(404)
    expect(b.status).toBe(a.status)
    expect(await b.json()).toEqual(aBody)
  })

  it('treats business, where_met, logo link and brief as optional', async () => {
    const db = mockDb({ data: [ORDER] })
    const res = await POST(req({ session_id: 'cs_test_a1', film: 'forge', contact_details: 'x', name: 'A', email: 'sample@example.invalid' }))
    expect(res.status).toBe(201)
    expect(db.insert).toHaveBeenCalledWith(expect.objectContaining({ business: null, where_met: null }))
  })

  it.each([
    ['missing name', { ...BODY, name: '  ' }],
    ['missing email', { ...BODY, email: '' }],
    ['bad email', { ...BODY, email: 'not-an-email' }],
    ['missing session id', { ...BODY, session_id: '' }],
    ['session id with filter characters', { ...BODY, session_id: 'cs_test_a,b.eq.c' }],
    ['over-long name', { ...BODY, name: 'x'.repeat(121) }],
    ['no film', { ...BODY, film: '' }],
    ['an unknown film', { ...BODY, film: 'not-a-film' }],
    ['no contact details', { ...BODY, contact_details: ' ' }],
    ['a logo link that is not http(s)', { ...BODY, logo_link: 'javascript:alert(1)' }],
    ['words in the phone box', { ...BODY, phone: 'Fax 02 5550 1234' }],
    ['two numbers in the phone box', { ...BODY, phone: '0491570006 025550123' }],
    ['two 13 numbers in the phone box', { ...BODY, phone: '13 12 34 - 13 56 78' }],
    ['a 13 number typed twice', { ...BODY, phone: '131234 131234' }],
    ['two 13 numbers after +61', { ...BODY, phone: '+61 131234 131234' }],
    ['a 13 number with digits added', { ...BODY, phone: '+61 131234 1234' }],
    ['two overseas numbers', { ...BODY, phone: '+1 5550100 - 5550101' }],
    ['an overseas number with an extension', { ...BODY, phone: '+1 202 555 0100 1234' }],
    ['an ABN in the phone box', { ...BODY, phone: '53 004 085 616' }],
    ['an overseas number', { ...BODY, phone: '+64 21 555 1234' }],
    ['an overseas number dialled from here', { ...BODY, phone: '0014 44 20 7946 0018' }],
    ['a number with no area code', { ...BODY, phone: '5550 1234' }],
    ['an ABN that starts like a country code', { ...BODY, phone: '61 412 345 678' }],
    ['six digits that are no real number', { ...BODY, phone: '555010' }],
    ['a phone with too few digits', { ...BODY, phone: '12345' }],
    ['a phone longer than the client record holds', { ...BODY, phone: '0 4 9 1 5 7 0 0 0 6 1' }],
    ['a phone that is not text', { ...BODY, phone: 491570006 }],
    ['false for a phone', { ...BODY, phone: false }],
    ['zero for a phone', { ...BODY, phone: 0 }],
    ['false for a business', { ...BODY, business: false }],
    ['zero for where we met', { ...BODY, where_met: 0 }],
    ['zero for a logo link', { ...BODY, logo_link: 0 }],
    ['false for a brief', { ...BODY, brief: false }],
    ['an over-long brief', { ...BODY, brief: 'x'.repeat(1501) }],
  ])('rejects %s with 400 before touching the database', async (_label, body) => {
    const db = mockDb({ data: [ORDER] })
    const res = await POST(req(body))
    expect(res.status).toBe(400)
    expect(db.eq).not.toHaveBeenCalled()
    expect(db.insert).not.toHaveBeenCalled()
  })

  it('rejects a body that is not JSON', async () => {
    mockDb({ data: [ORDER] })
    expect((await POST(req('{nope', true))).status).toBe(400)
  })

  it('returns 404 for a session id with no order', async () => {
    const db = mockDb({ data: [] })
    expect((await POST(req(BODY))).status).toBe(404)
    expect(db.insert).not.toHaveBeenCalled()
  })

  it('refuses a staff-card add-on order exactly like an unknown one, and stores and sends nothing (UNI-3855)', async () => {
    const db = mockDb({ data: [{ ...ORDER, tier: 'extra_business' }] })
    const res = await POST(req(BODY))
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: 'We could not find that order' })
    expect(db.insert).not.toHaveBeenCalled()
    expect(sendEmail).not.toHaveBeenCalled()
  })

  it('returns 409 on a second submission for the same order, without emailing again', async () => {
    mockDb({ data: [ORDER] }, { error: null }, [{ id: 'intake-1' }])
    expect((await POST(req(BODY))).status).toBe(409)
    expect(sendEmail).not.toHaveBeenCalled()
  })

  it('emails the film, contact details and logo link to the lead-alert address, escaped, replying to the buyer', async () => {
    mockDb({ data: [ORDER] })
    await POST(req({ ...BODY, brief: '<b>modern</b>', film: 'made-for-you' }))
    const mail = (sendEmail as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0]
    expect(mail.to).toEqual({ email: 'contact@unite-group.in' })
    expect(mail.replyTo).toEqual({ email: 'sample@example.invalid' })
    expect(mail.subject).toContain('Business Pack')
    expect(mail.text).toContain('Show at the end of the film: Sample Client, Director, 0400 000 000')
    expect(mail.text).toContain('Logo link: https://example.invalid/logo.png')
    expect(mail.html).toContain('&lt;b&gt;modern&lt;/b&gt;')
    expect(mail.html).not.toContain('<b>')
  })

  it('stores the full payload on the claim before anything is sent', async () => {
    const db = statefulDb()
    ;(sendEmail as unknown as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('down'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await POST(req({ ...BODY, brief: 'modern look' }))
    expect(db.rows.get('intake-1')).toMatchObject({
      film: 'forge',
      contact_details: 'Sample Client, Director, 0400 000 000',
      logo_link: 'https://example.invalid/logo.png',
      brief: 'modern look',
    })
  })

  it.each([
    ['the send throws', (m: ReturnType<typeof vi.fn>) => m.mockRejectedValueOnce(new Error('down'))],
    ['the send returns null', (m: ReturnType<typeof vi.fn>) => m.mockResolvedValueOnce(null)],
  ])('when %s: 202, state failed, details kept, no delete, retry is 409 with no second email', async (_l, arrange) => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const db = statefulDb()
    arrange(sendEmail as unknown as ReturnType<typeof vi.fn>)
    const res = await POST(req(BODY))
    expect(res.status).toBe(202)
    expect((await res.json()).message).toContain('reply to your payment receipt email')
    expect(db.rows.get('intake-1')?.delivery_state).toBe('failed')
    expect(db.rows.get('intake-1')?.film).toBe('forge')
    expect(db.del).not.toHaveBeenCalled()
    vi.mocked(sendEmail).mockClear()
    expect((await POST(req(BODY))).status).toBe(409)
    expect(sendEmail).not.toHaveBeenCalled()
  })

  it('on success marks the row sent with the provider message id and a delivery time', async () => {
    const db = statefulDb()
    ;(sendEmail as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce('msg-42')
    expect((await POST(req(BODY))).status).toBe(201)
    const row = db.rows.get('intake-1')!
    expect(row.delivery_state).toBe('sent')
    expect(row.provider_message_id).toBe('msg-42')
    expect(typeof row.delivered_at).toBe('string')
  })

  it('still returns the same response when the status update itself fails (details are already stored)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const db = statefulDb({ updateError: { message: 'permission denied' } })
    expect((await POST(req(BODY))).status).toBe(201)
    ;(sendEmail as unknown as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('down'))
    db.rows.clear()
    expect((await POST(req(BODY))).status).toBe(202)
    expect(db.rows.size).toBe(1)
  })

  it('two concurrent submits for one order send exactly one email and one gets 409', async () => {
    const db = statefulDb()
    const res = await Promise.all([POST(req(BODY)), POST(req({ ...BODY, film: 'blueprint' }))])
    expect(res.map((r) => r.status).sort()).toEqual([201, 409])
    expect(sendEmail).toHaveBeenCalledTimes(1)
    expect(db.rows.size).toBe(1)
  })

  it('sends nothing when the claim insert loses on the unique order (23505)', async () => {
    mockDb({ data: [ORDER] }, { error: { code: '23505' } })
    expect((await POST(req(BODY))).status).toBe(409)
    expect(sendEmail).not.toHaveBeenCalled()
  })

  it('claims the order before it emails', async () => {
    const order: string[] = []
    const db = statefulDb()
    db.insert.mockImplementationOnce(((row: { order_id: string }) => {
      order.push('insert')
      return { select: () => ({ single: async () => ({ data: { id: 'intake-1' }, error: null }) }) }
    }) as never)
    ;(sendEmail as unknown as ReturnType<typeof vi.fn>).mockImplementationOnce(async () => {
      order.push('send')
      return 'msg-1'
    })
    await POST(req(BODY))
    expect(order).toEqual(['insert', 'send'])
  })

  it('returns 500, not a success, when the lookup or the write fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    mockDb({ data: null, error: { message: 'down' } })
    expect((await POST(req(BODY))).status).toBe(500)
    mockDb({ data: [ORDER] }, { error: { code: '57P01', message: 'down' } })
    expect((await POST(req(BODY))).status).toBe(500)
  })
})

describe('POST /api/cards/intake: staff cards in the alert email', () => {
  beforeEach(() => vi.clearAllMocks())
  afterEach(() => vi.restoreAllMocks())

  const EMAIL = 'sample@example.invalid'
  const alert = () => (sendEmail as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0] as { text: string; html: string }

  it('shows the businesses and payments for this buyer, adding up quantity', async () => {
    const db = mockDb({ data: [ORDER] }, undefined, [], {
      data: [
        { customer_email: EMAIL, quantity: 2 },
        { customer_email: 'Sample@Example.Invalid', quantity: 1 },
      ],
    })
    expect((await POST(req(BODY))).status).toBe(201)
    expect(alert().text).toContain('Staff cards paid with this email: 3 (2 payments)')
    expect(alert().html).toContain('Staff cards paid with this email: 3 (2 payments)')
    expect(db.extrasEq).toHaveBeenCalledWith('founder_id', 'founder-1')
    expect(db.extrasEq).toHaveBeenCalledWith('tier', 'extra_business')
    expect(db.extrasEq).toHaveBeenCalledWith('livemode', false)
    expect(db.extrasIlike).toHaveBeenCalledWith('customer_email', EMAIL)
  })

  it('says one payment in the singular, and a plain 0 when there are none', async () => {
    mockDb({ data: [ORDER] }, undefined, [], { data: [{ customer_email: EMAIL, quantity: 4 }] })
    await POST(req(BODY))
    expect(alert().text).toContain('Staff cards paid with this email: 4 (1 payment)')
    vi.clearAllMocks()
    mockDb({ data: [ORDER] })
    await POST(req(BODY))
    expect(alert().text).toContain('Staff cards paid with this email: 0')
  })

  it('counts live payments only for a live order', async () => {
    const db = mockDb({ data: [{ ...ORDER, livemode: true }] })
    await POST(req(BODY))
    expect(db.extrasEq).toHaveBeenCalledWith('livemode', true)
  })

  it('treats _ and % in an email as plain characters, not wildcards', async () => {
    const paid = 'a_b%c@example.invalid'
    const db = mockDb({ data: [{ ...ORDER, customer_email: paid }] }, undefined, [], {
      // What an unescaped pattern would also have matched: another buyer. Must not be counted.
      data: [
        { customer_email: paid, quantity: 1 },
        { customer_email: 'axbyc@example.invalid', quantity: 5 },
      ],
    })
    await POST(req({ ...BODY, email: paid }))
    expect(db.extrasIlike).toHaveBeenCalledWith('customer_email', 'a\\_b\\%c@example.invalid')
    expect(alert().text).toContain('Staff cards paid with this email: 1 (1 payment)')
  })

  it('uses the submitted email when Stripe recorded none', async () => {
    const db = mockDb({ data: [{ ...ORDER, customer_email: null }] })
    await POST(req({ ...BODY, email: ' Other@Example.Invalid ' }))
    expect(db.extrasIlike).toHaveBeenCalledWith('customer_email', 'other@example.invalid')
  })

  it('a failed lookup says so, not 0, and the alert still goes', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    mockDb({ data: [ORDER] }, undefined, [], { data: null, error: { message: 'boom' } })
    expect((await POST(req(BODY))).status).toBe(201)
    expect(alert().text).toContain('Staff cards paid with this email: could not be checked')
    expect(alert().text).not.toContain('with this email: 0')
    quiet.mockRestore()
  })

  it('a lookup that never answers still lets the alert go, and records it sent', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const db = mockDb({ data: [ORDER] }, undefined, [], { data: null, hang: true })
      const pending = POST(req(BODY))
      await vi.advanceTimersByTimeAsync(3_000)
      expect((await pending).status).toBe(201)
      expect(alert().text).toContain('Staff cards paid with this email: could not be checked')
      expect(db.update).toHaveBeenCalledWith(expect.objectContaining({ delivery_state: 'sent' }))
    } finally {
      vi.useRealTimers()
      quiet.mockRestore()
    }
  })

  it('does not read extras at all when the claim is lost', async () => {
    const db = mockDb({ data: [ORDER] }, { error: { code: '23505' } })
    expect((await POST(req(BODY))).status).toBe(409)
    expect(db.extrasIlike).not.toHaveBeenCalled()
    expect(sendEmail).not.toHaveBeenCalled()
  })
})

describe('POST /api/cards/intake makes the CRM client and draft card (UNI-2996 G6)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => vi.restoreAllMocks())

  it('builds for the stored order', async () => {
    const db = statefulDb()
    expect((await POST(req(BODY))).status).toBe(201)
    expect(db.rpc).toHaveBeenCalledWith('card_intake_to_client', { p_order_id: 'order-1' })
  })

  it('a failed build changes nothing for the buyer, and sending the form again repairs it', async () => {
    let broken = true
    const db = statefulDb({ rpc: async () => (broken ? { data: null, error: { code: '23514' } } : { data: [{ contact_id: 'c', card_slug: 's', created: true }], error: null }) })
    expect((await POST(req(BODY))).status).toBe(201)
    broken = false
    expect((await POST(req(BODY))).status).toBe(409)
    expect(db.rpc).toHaveBeenCalledTimes(2)
    expect(sendEmail).toHaveBeenCalledTimes(1)
  })

  it('still builds when the alert email fails', async () => {
    vi.mocked(sendEmail).mockRejectedValueOnce(new Error('provider down'))
    const db = statefulDb()
    expect((await POST(req(BODY))).status).toBe(202)
    expect(db.rpc).toHaveBeenCalledTimes(1)
  })

  it('does not build for a wrong email', async () => {
    const db = statefulDb()
    expect((await POST(req({ ...BODY, email: 'someone@example.invalid' }))).status).toBe(404)
    expect(db.rpc).not.toHaveBeenCalled()
  })
})
