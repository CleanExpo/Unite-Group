// The card account's webhook (UNI-3855). Test-mode fixtures only; no Stripe API is called.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

// The main-account client must never be used here: every call on it throws, so a fallback to it fails loudly.
const wrongAccount = vi.hoisted(() => vi.fn(() => {
  throw new Error('main Stripe account used for a card webhook')
}))
vi.mock('@/lib/integrations/stripe/client', () => ({
  getStripe: vi.fn(() => ({ webhooks: { constructEvent: wrongAccount } })),
  getCardStripe: vi.fn(),
}))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: vi.fn() }))
// Account and seat set-up has its own suite (lib/card/__tests__/staff-provisioning.test.ts).
const provisionCardOrder = vi.hoisted(() => vi.fn(async () => 'none'))
vi.mock('@/lib/card/staff-provisioning', () => ({ provisionCardOrder }))
vi.mock('@/lib/integrations/mailtrap', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/integrations/mailtrap')>()),
  sendEmail: vi.fn(),
}))

import { getCardStripe, getStripe } from '@/lib/integrations/stripe/client'
import { createServiceClient } from '@/lib/supabase/service'
import { sendEmail } from '@/lib/integrations/mailtrap'
import { POST } from '../route'

function req(body = '{}', signature: string | null = 'sig'): NextRequest {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (signature) headers['stripe-signature'] = signature
  return new NextRequest('http://localhost/api/webhooks/stripe-cards', { method: 'POST', headers, body })
}

function cardClient(constructEvent: (...args: unknown[]) => unknown) {
  const fn = vi.fn(constructEvent)
  vi.mocked(getCardStripe).mockReturnValue({ webhooks: { constructEvent: fn } } as never)
  return fn
}

type Result = { error?: unknown }
/** from(table).insert(row): stripe_events and card_orders each take their own scripted result. */
function mockTables(events: Result, orders: Result) {
  const inserts = { stripe_events: vi.fn(async () => events), card_orders: vi.fn(async () => orders) }
  ;(createServiceClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
    from: vi.fn((t: keyof typeof inserts) => ({ insert: inserts[t] })),
  })
  return inserts
}

/** A session made by our own checkout route in the card account: it names its tier in metadata. */
const checkoutEvent = (over: Record<string, unknown> = {}) => ({
  id: 'evt_card_1',
  type: 'checkout.session.completed',
  api_version: '2024-01-01',
  livemode: false,
  data: {
    object: {
      id: 'cs_test_card_1',
      object: 'checkout.session',
      client_reference_id: null,
      amount_total: 24900,
      currency: 'aud',
      payment_status: 'paid',
      payment_link: null,
      metadata: { card_tier: 'ready' },
      customer_details: { name: 'Sample Client', email: 'sample@example.invalid' },
      ...over,
    },
  },
})

describe('POST /api/webhooks/stripe-cards', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv('CARD_STRIPE_WEBHOOK_SECRET', 'whsec_test_card')
    vi.stubEnv('STRIPE_WEBHOOK_SECRET', 'whsec_test_main')
    vi.stubEnv('LEAD_ALERT_EMAIL_TO', 'alerts@example.invalid')
    vi.stubEnv('MAILTRAP_FROM_EMAIL', 'noreply@example.invalid')
    vi.stubEnv('FOUNDER_USER_ID', '00000000-0000-0000-0000-000000000001')
    vi.stubEnv('STRIPE_CARD_PAYMENT_LINK_IDS', '')
    vi.mocked(sendEmail).mockResolvedValue('sg-1')
  })
  afterEach(() => vi.unstubAllEnvs())

  it('answers 503 without the card key, even with the main key and STRIPE_WEBHOOK_SECRET set', async () => {
    vi.mocked(getCardStripe).mockReturnValue(null)
    const t = mockTables({ error: null }, { error: null })
    expect((await POST(req())).status).toBe(503)
    expect(wrongAccount).not.toHaveBeenCalled()
    expect(t.stripe_events).not.toHaveBeenCalled()
  })

  it('answers 503 without CARD_STRIPE_WEBHOOK_SECRET, and never falls back to STRIPE_WEBHOOK_SECRET', async () => {
    vi.stubEnv('CARD_STRIPE_WEBHOOK_SECRET', '  ')
    const construct = cardClient(() => checkoutEvent())
    const t = mockTables({ error: null }, { error: null })
    expect((await POST(req())).status).toBe(503)
    expect(construct).not.toHaveBeenCalled()
    expect(t.stripe_events).not.toHaveBeenCalled()
  })

  it('verifies with the card client and the card secret, never the main ones', async () => {
    const construct = cardClient(() => checkoutEvent())
    mockTables({ error: null }, { error: null })
    const res = await POST(req('{"raw":1}', 'sig_card'))
    expect(res.status).toBe(200)
    expect(construct).toHaveBeenCalledWith('{"raw":1}', 'sig_card', 'whsec_test_card')
    expect(getStripe).not.toHaveBeenCalled()
    expect(wrongAccount).not.toHaveBeenCalled()
  })

  it('answers 400 when the signature header is missing', async () => {
    cardClient(() => checkoutEvent())
    const t = mockTables({ error: null }, { error: null })
    expect((await POST(req('{}', null))).status).toBe(400)
    expect(t.stripe_events).not.toHaveBeenCalled()
  })

  it('refuses an event signed for the other account before writing anything', async () => {
    cardClient(() => {
      throw new Error('No signatures found matching the expected signature for payload')
    })
    const t = mockTables({ error: null }, { error: null })
    const res = await POST(req())
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'invalid_signature' })
    expect(t.stripe_events).not.toHaveBeenCalled()
    expect(t.card_orders).not.toHaveBeenCalled()
    expect(sendEmail).not.toHaveBeenCalled()
  })

  it('records one order for a paid checkout-route session and saves the event to the ledger', async () => {
    cardClient(() => checkoutEvent())
    const t = mockTables({ error: null }, { error: null })
    const res = await POST(req())
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ received: true })
    expect(t.stripe_events).toHaveBeenCalledWith(
      expect.objectContaining({ stripe_event_id: 'evt_card_1', type: 'checkout.session.completed', livemode: false }),
    )
    expect(t.card_orders).toHaveBeenCalledTimes(1)
    expect(t.card_orders).toHaveBeenCalledWith(
      expect.objectContaining({ stripe_session_id: 'cs_test_card_1', reference: 'cs_test_card_1', tier: 'ready', amount_total: 24900 }),
    )
    expect(provisionCardOrder).toHaveBeenCalledWith(expect.anything(), 'cs_test_card_1')
  })

  it('records the order when a delayed payment succeeds', async () => {
    cardClient(() => ({ ...checkoutEvent(), id: 'evt_card_2', type: 'checkout.session.async_payment_succeeded' }))
    const t = mockTables({ error: null }, { error: null })
    expect((await POST(req())).status).toBe(200)
    expect(t.card_orders).toHaveBeenCalledWith(expect.objectContaining({ tier: 'ready', stripe_event_id: 'evt_card_2' }))
  })

  it('answers 200 and repeats nothing when the same event arrives twice', async () => {
    cardClient(() => checkoutEvent())
    const t = mockTables({ error: null }, { error: null })
    await POST(req())
    t.stripe_events.mockResolvedValue({ error: { code: '23505' } })
    t.card_orders.mockResolvedValue({ error: { code: '23505' } })
    const res = await POST(req())
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ received: true, idempotent: true })
    // one alert plus one buyer welcome, never repeated on redelivery
    expect(sendEmail).toHaveBeenCalledTimes(2)
  })

  it('answers 500 so Stripe retries when the ledger cannot be written', async () => {
    cardClient(() => checkoutEvent())
    const t = mockTables({ error: { code: '57P01', message: 'down' } }, { error: null })
    expect((await POST(req())).status).toBe(500)
    expect(t.card_orders).not.toHaveBeenCalled()
  })

  it('answers 500 so Stripe retries when the order cannot be written', async () => {
    cardClient(() => checkoutEvent())
    mockTables({ error: null }, { error: { code: '57P01', message: 'down' } })
    expect((await POST(req())).status).toBe(500)
    expect(sendEmail).not.toHaveBeenCalled()
  })

  it('writes no order when the amount does not match the named tier', async () => {
    cardClient(() => checkoutEvent({ amount_total: 100 }))
    const t = mockTables({ error: null }, { error: null })
    expect((await POST(req())).status).toBe(200)
    expect(t.card_orders).not.toHaveBeenCalled()
    expect(sendEmail).not.toHaveBeenCalled()
  })
})
