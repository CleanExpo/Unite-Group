import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// UNI-3855: sessions our checkout route creates name their tier in metadata.card_tier. The webhook classifies by that
// first (amount still checked) and keeps the Payment Link rules as the fallback for links already handed out.

const sendEmail = vi.hoisted(() => vi.fn())
const provisionCardOrder = vi.hoisted(() => vi.fn(async () => 'none'))
vi.mock('@/lib/card/staff-provisioning', () => ({ provisionCardOrder }))
vi.mock('@/lib/integrations/mailtrap', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/integrations/mailtrap')>()),
  sendEmail,
}))

import { purchaseFromMetadata, recordPaidCardOrder } from '../paid-order'

// Test-mode fixture shapes only; nothing here is a real Stripe object or payment.
const event = (over: Record<string, unknown>) =>
  ({
    id: 'evt_test_meta',
    type: 'checkout.session.completed',
    livemode: false,
    data: {
      object: {
        id: 'cs_test_meta',
        payment_status: 'paid',
        currency: 'aud',
        payment_link: null,
        client_reference_id: null,
        customer_details: { name: 'Sam Buyer', email: 'sam@example.invalid' },
        ...over,
      },
    },
  }) as never

describe('recordPaidCardOrder with checkout-route metadata', () => {
  const insert = vi.fn()
  const admin = { from: vi.fn(() => ({ insert })) } as never

  beforeEach(() => {
    // No Payment Link ids configured at all: a metadata session must not need them.
    vi.stubEnv('STRIPE_CARD_PAYMENT_LINK_IDS', '')
    vi.stubEnv('STRIPE_CARD_EXTRA_BUSINESS_PAYMENT_LINK_ID', '')
    vi.stubEnv('FOUNDER_USER_ID', '00000000-0000-0000-0000-00000000000a')
    vi.stubEnv('LEAD_ALERT_EMAIL_TO', 'alerts@example.invalid')
    vi.stubEnv('MAILTRAP_FROM_EMAIL', 'from@example.invalid')
    insert.mockReset().mockResolvedValue({ error: null })
    sendEmail.mockReset().mockResolvedValue(undefined)
  })
  afterEach(() => vi.unstubAllEnvs())

  it.each([
    ['ready', 24900],
    ['custom', 44900],
  ])('records a %s order from metadata with no payment link', async (tier, amount) => {
    const out = await recordPaidCardOrder(admin, event({ amount_total: amount, metadata: { card_tier: tier } }))
    expect(out).toBe('created')
    const row = insert.mock.calls[0][0] as Record<string, unknown>
    expect(row.tier).toBe(tier)
    expect(row.stripe_session_id).toBe('cs_test_meta')
    expect(row.amount_total).toBe(amount)
  })

  it('records staff cards from metadata, with the count read from the amount', async () => {
    const out = await recordPaidCardOrder(admin, event({ amount_total: 3 * 19900, metadata: { card_tier: 'extra' } }))
    expect(out).toBe('created')
    const row = insert.mock.calls[0][0] as Record<string, unknown>
    expect(row.tier).toBe('extra_business')
    expect(row.quantity).toBe(3)
  })

  it.each([
    ['ready at the custom price', 'ready', 44900],
    ['custom at the ready price', 'custom', 24900],
    ['staff cards at a part amount', 'extra', 19950],
    ['ready at no amount', 'ready', null],
  ])('records nothing when the metadata names %s', async (_n, tier, amount) => {
    const out = await recordPaidCardOrder(admin, event({ amount_total: amount, metadata: { card_tier: tier } }))
    expect(out).toBe('ignored')
    expect(insert).not.toHaveBeenCalled()
    expect(sendEmail).not.toHaveBeenCalled()
  })

  it('ignores an unknown card_tier and falls back to the Payment Link rules (which fail closed here)', async () => {
    const out = await recordPaidCardOrder(admin, event({ amount_total: 24900, metadata: { card_tier: 'gold' } }))
    expect(out).toBe('ignored')
    expect(insert).not.toHaveBeenCalled()
  })

  it('keeps legacy Payment Link sessions working when they carry no card_tier', async () => {
    vi.stubEnv('STRIPE_CARD_PAYMENT_LINK_IDS', 'plink_card')
    const out = await recordPaidCardOrder(admin, event({ amount_total: 44900, payment_link: 'plink_card', metadata: {} }))
    expect(out).toBe('created')
    expect((insert.mock.calls[0][0] as Record<string, unknown>).tier).toBe('custom')
  })

  describe('delayed payment methods (Codex review, UNI-3855)', () => {
    const typed = (type: string, over: Record<string, unknown>) =>
      ({ ...(event(over) as unknown as Record<string, unknown>), type }) as never

    it('records nothing on an unpaid completion, then records the order once the async payment succeeds', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      const unpaid = typed('checkout.session.completed', {
        amount_total: 24900,
        payment_status: 'unpaid',
        metadata: { card_tier: 'ready' },
      })
      expect(await recordPaidCardOrder(admin, unpaid)).toBe('ignored')
      expect(insert).not.toHaveBeenCalled()
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('async_payment_succeeded'))

      const succeeded = typed('checkout.session.async_payment_succeeded', {
        amount_total: 24900,
        payment_status: 'paid',
        metadata: { card_tier: 'ready' },
      })
      expect(await recordPaidCardOrder(admin, succeeded)).toBe('created')
      expect(insert).toHaveBeenCalledTimes(1)
      expect((insert.mock.calls[0][0] as Record<string, unknown>).tier).toBe('ready')
      expect(sendEmail).toHaveBeenCalled()
      warn.mockRestore()
    })

    it('records a delayed staff-card payment and a delayed legacy Payment Link payment', async () => {
      vi.stubEnv('STRIPE_CARD_PAYMENT_LINK_IDS', 'plink_card')
      const staff = typed('checkout.session.async_payment_succeeded', {
        amount_total: 2 * 19900,
        payment_status: 'paid',
        metadata: { card_tier: 'extra' },
      })
      expect(await recordPaidCardOrder(admin, staff)).toBe('created')
      const legacy = typed('checkout.session.async_payment_succeeded', {
        id: 'cs_test_legacy',
        amount_total: 44900,
        payment_status: 'paid',
        payment_link: 'plink_card',
        metadata: {},
      })
      expect(await recordPaidCardOrder(admin, legacy)).toBe('created')
      expect(insert.mock.calls.map((c) => (c[0] as Record<string, unknown>).tier)).toEqual(['extra_business', 'custom'])
    })

    it('a paid completion followed by an async success records one order (the second is a duplicate)', async () => {
      const paid = { amount_total: 24900, payment_status: 'paid', metadata: { card_tier: 'ready' } }
      expect(await recordPaidCardOrder(admin, typed('checkout.session.completed', paid))).toBe('created')
      insert.mockResolvedValueOnce({ error: { code: '23505', message: 'duplicate' } })
      sendEmail.mockClear()
      expect(await recordPaidCardOrder(admin, typed('checkout.session.async_payment_succeeded', paid))).toBe('duplicate')
      expect(sendEmail).not.toHaveBeenCalled()
    })

    it.each(['checkout.session.async_payment_failed', 'checkout.session.expired'])('records nothing on %s', async (type) => {
      const out = await recordPaidCardOrder(
        admin,
        typed(type, { amount_total: 24900, payment_status: 'unpaid', metadata: { card_tier: 'ready' } }),
      )
      expect(out).toBe('ignored')
      expect(insert).not.toHaveBeenCalled()
    })
  })

  it('a duplicate delivery of a metadata session inserts once and sends no second email', async () => {
    insert.mockResolvedValueOnce({ error: { code: '23505', message: 'duplicate' } })
    const out = await recordPaidCardOrder(admin, event({ amount_total: 24900, metadata: { card_tier: 'ready' } }))
    expect(out).toBe('duplicate')
    expect(sendEmail).not.toHaveBeenCalled()
  })
})

describe('purchaseFromMetadata', () => {
  it('returns null when the session names no card tier', () => {
    expect(purchaseFromMetadata({ metadata: null, amount_total: 24900, currency: 'aud' } as never)).toBeNull()
    expect(purchaseFromMetadata({ metadata: {}, amount_total: 24900, currency: 'aud' } as never)).toBeNull()
  })

  it('checks the currency as well as the amount', () => {
    expect(purchaseFromMetadata({ metadata: { card_tier: 'ready' }, amount_total: 24900, currency: 'usd' } as never)).toBe('mismatch')
  })
})
