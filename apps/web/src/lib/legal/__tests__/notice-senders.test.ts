// UNI-3179: which email provider does each form send path really use? Observed at the network boundary, starting from
// the entry point the form calls. Only the two provider edges (the SendGrid SDK and global fetch) and the database are
// faked; every module between the entry point and the network runs for real, so an alias import, a namespace import or
// a re-export cannot hide a sender from this test the way it could from a source-text check.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

import { PATH_PROVIDER, type SendPath } from './notice-paths'

const net = vi.hoisted(() => ({ events: [] as string[], ip: '1.1.1.1' }))

vi.mock('@sendgrid/mail', () => {
  const record = async () => {
    net.events.push('SendGrid')
    return [{ statusCode: 202, headers: { 'x-message-id': 'sg-1' } }]
  }
  const client = () => ({ send: vi.fn(record), setApiKey: vi.fn(), setTimeout: vi.fn() })
  class MailService {
    send = vi.fn(record)
    setApiKey = vi.fn()
    setTimeout = vi.fn()
  }
  return { default: client(), MailService }
})

vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'x-forwarded-for': net.ip }) }))

// --- database fake: any chain of query methods resolves to the data configured for its table --------------------------
type Chain = Record<string, unknown>
function chain(rows: unknown, single: unknown): Chain {
  const ok = { data: rows, error: null }
  const target: Chain = {}
  return new Proxy(target, {
    get(_t, prop) {
      if (prop === 'then') return (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => Promise.resolve(ok).then(res, rej)
      if (prop === 'single' || prop === 'maybeSingle') return () => Promise.resolve({ data: single, error: null })
      return () => chain(rows, single)
    },
  })
}

const LEAD_ROW = { id: 'lead-1', captured_at: '2026-12-01T00:00:00Z', email: 'jane@example.invalid' }
const ORDER = { id: 'order-1', founder_id: 'founder-1', customer_email: 'sample@example.invalid', tier: 'ready', livemode: false, quantity: 1 }
let cardOwnerEmail: string | null = null

vi.mock('@/lib/supabase/service', () => {
  const from = (table: string) => {
    if (table === 'crm_leads') return chain([LEAD_ROW], LEAD_ROW)
    if (table === 'card_profiles') return chain(null, { published_at: '2026-01-01T00:00:00Z', email: cardOwnerEmail })
    if (table === 'card_orders') return chain([ORDER], ORDER)
    if (table === 'card_order_intakes') return chain([], { id: 'intake-1' })
    return chain(null, null)
  }
  const rpc = (fn: string) => {
    if (fn === 'claim_alert') return chain([{ channel: 'email' }], null)
    if (fn === 'card_submit_enquiry') return chain(null, { id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee', created_at: new Date(Date.now() + 1000).toISOString() })
    return chain(null, null)
  }
  const hasSupabaseServiceConfig = () => true
  return { createServiceClient: () => ({ from, rpc }), hasSupabaseServiceConfig }
})

// Imported after the mocks above are registered.
import { POST as postLead } from '@/app/api/leads/route'
import { POST as postIntake } from '@/app/api/cards/intake/route'
import { submitEnquiryAction } from '@/app/c/[slug]/actions'

const MAILTRAP_PREFIX = 'https://send.api.mailtrap.io'
const INTERNAL = 'lead-alerts@example.invalid'

beforeEach(() => {
  net.events = []
  net.ip = '1.1.1.1'
  cardOwnerEmail = null
  vi.stubEnv('SENDGRID_API_KEY', 'test-key')
  vi.stubEnv('SENDGRID_FROM_EMAIL', 'from@example.invalid')
  vi.stubEnv('MAILTRAP_API_KEY', 'test-key')
  vi.stubEnv('LEAD_ALERT_EMAIL_TO', INTERNAL)
  vi.stubEnv('CARD_ENQUIRY_RECEIPT_ENABLED', '1')
  vi.stubEnv('FOUNDER_USER_ID', 'founder-1')
  vi.stubEnv('ALERT_DEDUP_SECRET', 'test-key')
  vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://app.example.invalid')
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: unknown) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : (input as Request).url
      if (url.startsWith(MAILTRAP_PREFIX)) {
        net.events.push('Mailtrap')
        return new Response(JSON.stringify({ message_ids: ['mt-1'] }), { status: 200, headers: { 'content-type': 'application/json' } })
      }
      net.events.push(`other:${url}`)
      return new Response('{}', { status: 500 })
    }),
  )
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'log').mockImplementation(() => {})
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/** The providers seen at the network edge, each once, plus any call to an unknown destination (kept as other:<url>). */
const providersSeen = () => [...new Set(net.events)].sort()
const expected = (path: SendPath) => (PATH_PROVIDER[path] ? [PATH_PROVIDER[path] as string] : [])

const leadReq = (body: unknown) =>
  new NextRequest('http://localhost/api/leads', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } })
const intakeReq = (body: unknown) =>
  new NextRequest('http://localhost/api/cards/intake', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } })

describe('which provider each send path really emails through (observed at the network edge)', () => {
  it("'leads': a normal enquiry emails through SendGrid only", async () => {
    const res = await postLead(leadReq({ first_name: 'Jane', email: 'jane@example.invalid', company: 'Sample Cafe', interests: 'living-card' }))
    expect(res.status).toBe(201)
    expect(providersSeen()).toEqual(expected('leads'))
    expect(net.events.length).toBeGreaterThanOrEqual(1)
  })

  it("'leads-website-intake': a website intake sends no email at all", async () => {
    const res = await postLead(
      leadReq({ first_name: 'Jane', email: 'jane@example.invalid', company: 'Sample Cafe', source: 'website_intake', contact_consent: true, intake: { goals: 'More bookings' } }),
    )
    expect(res.status).toBe(201)
    expect(PATH_PROVIDER['leads-website-intake']).toBeNull()
    expect(net.events).toEqual([])
  })

  describe("'card-page-action': every owner and reply address branch emails through Mailtrap only", () => {
    const owners: Array<[string, string | null]> = [
      ['no owner email', null],
      ['an owner email', 'owner@example.invalid'],
      ['the internal address in a different letter case', INTERNAL.toUpperCase()],
    ]
    const replies: Array<[string, string | null]> = [
      ['no reply email', null],
      ['a reply email', 'visitor@example.invalid'],
    ]
    let n = 0
    for (const [ownerName, owner] of owners) {
      for (const [replyName, reply] of replies) {
        it(`${ownerName}, ${replyName}`, async () => {
          cardOwnerEmail = owner
          net.ip = `10.0.0.${++n}` // the guard rate-limits per address; one address per case
          const result = await submitEnquiryAction('sam', {
            firstName: 'Jo',
            ask: 'Can you call me?',
            replyEmail: reply,
            consent: true,
            website: '',
            startedAt: Date.now() - 10_000,
          })
          expect(result.ok).toBe(true)
          expect(providersSeen()).toEqual(expected('card-page-action'))
          expect(net.events.filter((e) => e === 'Mailtrap').length).toBeGreaterThanOrEqual(1)
        })
      }
    }
  })

  it("'cards-intake': the paid buyer's details email through Mailtrap only", async () => {
    const res = await postIntake(
      intakeReq({
        session_id: 'cs_test_a1',
        film: 'made-for-you',
        name: 'Sample Client',
        email: 'sample@example.invalid',
        contact_details: 'Sample Client, 0400 000 000',
      }),
    )
    expect(res.status).toBe(201)
    expect(providersSeen()).toEqual(expected('cards-intake'))
    expect(net.events.filter((e) => e === 'Mailtrap').length).toBeGreaterThanOrEqual(1)
  })

  it('covers exactly the send paths in PATH_PROVIDER, so a new path cannot be added without a case here', () => {
    expect(Object.keys(PATH_PROVIDER).sort()).toEqual(['card-page-action', 'cards-intake', 'leads', 'leads-website-intake'])
  })
})
