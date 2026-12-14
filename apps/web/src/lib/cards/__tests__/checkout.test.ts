import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// UNI-3855. The Stripe SDK is never called: getCardStripe is replaced by a fake whose sessions.create records its input.
const create = vi.hoisted(() => vi.fn())
const retrieve = vi.hoisted(() => vi.fn())
const getStripe = vi.hoisted(() => vi.fn())
const getCardStripe = vi.hoisted(() => vi.fn())
vi.mock('@/lib/integrations/stripe/client', () => ({ getStripe, getCardStripe }))

import { CARD_EXTRA_BUSINESS, CARD_TIERS } from '@/app/cards/order/order-view'
import { SITE_URL } from '@/lib/public-site'

import {
  buildCheckoutSessionParams,
  checkoutIdempotencyKey,
  createCardCheckoutSession,
  MAX_STAFF_CARDS_PER_PAYMENT,
  parseCheckoutRequest,
  readReturnSession,
  type CardCheckoutRequest,
} from '../checkout'
import { CHECKOUT_PRODUCTS, cardBuyHref, cardCheckoutArmed, checkoutHref } from '../products'

const req = (over: Partial<CardCheckoutRequest> = {}): CardCheckoutRequest => ({
  tier: 'ready',
  quantity: 1,
  edition: null,
  nonce: null,
  ...over,
})
// Test-mode shapes only; no real key, tax rate or session.
const TAX = 'txr_test_gst10'
const NONCE = '0b6f6f2a-7c1e-4b8e-9a51-2f1d3c4e5a6b'

beforeEach(() => {
  create.mockReset()
  retrieve.mockReset()
  // The card checkout must reach Stripe only through getCardStripe (CARD_STRIPE_SECRET_KEY). getStripe is the site's main
  // key, a different Stripe account: it returns a client whose calls throw, so any use of it fails the test.
  getCardStripe.mockReset().mockReturnValue({ checkout: { sessions: { create, retrieve } } })
  getStripe.mockReset().mockReturnValue({ checkout: { sessions: { create: wrongAccount, retrieve: wrongAccount } } })
})
const wrongAccount = vi.hoisted(() =>
  vi.fn(() => {
    throw new Error('card checkout called the main STRIPE_SECRET_KEY account')
  }),
)
afterEach(() => vi.restoreAllMocks())

describe('buildCheckoutSessionParams', () => {
  it.each([
    ['ready', CARD_TIERS[0].priceAud],
    ['custom', CARD_TIERS[1].priceAud],
    ['extra', CARD_EXTRA_BUSINESS.priceAud],
  ] as const)('%s: one AUD payment line at the shown price, in cents, GST inclusive', (tier, priceAud) => {
    const p = buildCheckoutSessionParams(req({ tier }), { STRIPE_GST_TAX_RATE_ID: TAX })
    expect(p.mode).toBe('payment')
    expect(p.currency).toBe('aud')
    expect(p.line_items).toHaveLength(1)
    const line = p.line_items![0]
    expect(line.price_data?.currency).toBe('aud')
    expect(line.price_data?.unit_amount).toBe(priceAud * 100)
    expect(line.price_data?.tax_behavior).toBe('inclusive')
    expect(line.price_data?.product_data?.name).toBe(CHECKOUT_PRODUCTS[tier].name)
    expect(line.price_data?.product_data?.description).toBe(CHECKOUT_PRODUCTS[tier].description)
    expect(line.tax_rates).toEqual([TAX])
  })

  it('pins the prices the order page shows (A$249, A$449, A$199)', () => {
    const cents = (['ready', 'custom', 'extra'] as const).map(
      (tier) => buildCheckoutSessionParams(req({ tier }), {}).line_items![0].price_data?.unit_amount,
    )
    expect(cents).toEqual([24900, 44900, 19900])
  })

  it('leaves tax_rates off when STRIPE_GST_TAX_RATE_ID is unset or blank', () => {
    for (const env of [{}, { STRIPE_GST_TAX_RATE_ID: '   ' }]) {
      const line = buildCheckoutSessionParams(req(), env).line_items![0]
      expect('tax_rates' in line).toBe(false)
    }
  })

  it('puts the same metadata on the session and on the payment intent', () => {
    const p = buildCheckoutSessionParams(req({ tier: 'ready', edition: 'blueprint' }), {})
    expect(p.metadata).toEqual({ card_tier: 'ready', card_edition: 'blueprint' })
    expect(p.payment_intent_data?.metadata).toEqual({ card_tier: 'ready', card_edition: 'blueprint' })
    const q = buildCheckoutSessionParams(req({ tier: 'custom' }), {})
    expect(q.metadata).toEqual({ card_tier: 'custom' })
    expect(q.payment_intent_data?.metadata).toEqual({ card_tier: 'custom' })
  })

  it('returns to fixed site URLs with the session id placeholder', () => {
    const p = buildCheckoutSessionParams(req(), {})
    expect(SITE_URL).toBe('https://unite-group.in')
    expect(p.success_url).toBe('https://unite-group.in/cards/thanks?session_id={CHECKOUT_SESSION_ID}')
    expect(p.cancel_url).toBe('https://unite-group.in/cards/order')
  })

  it('returns every tier with its session id; the thanks page reads the session to tell staff cards apart', () => {
    for (const tier of ['ready', 'custom', 'extra'] as const) {
      expect(buildCheckoutSessionParams(req({ tier }), {}).success_url).toBe(
        'https://unite-group.in/cards/thanks?session_id={CHECKOUT_SESSION_ID}',
      )
    }
  })

  it('carries the staff-card count and lets the buyer adjust it on Stripe; tiers are fixed at one', () => {
    const extra = buildCheckoutSessionParams(req({ tier: 'extra', quantity: 4 }), {}).line_items![0]
    expect(extra.quantity).toBe(4)
    expect(extra.adjustable_quantity).toEqual({ enabled: true, minimum: 1, maximum: MAX_STAFF_CARDS_PER_PAYMENT })
    const ready = buildCheckoutSessionParams(req(), {}).line_items![0]
    expect(ready.quantity).toBe(1)
    expect(ready.adjustable_quantity).toBeUndefined()
  })
})

describe('parseCheckoutRequest', () => {
  it.each([null, '', 'gold', 'READY', 'extra_business', ['ready']])('rejects tier %j', (tier) => {
    expect(parseCheckoutRequest({ tier }).ok).toBe(false)
  })

  it.each(['0', '-1', '1.5', 'abc', String(MAX_STAFF_CARDS_PER_PAYMENT + 1), '1e2'])('rejects staff quantity %s', (quantity) => {
    expect(parseCheckoutRequest({ tier: 'extra', quantity }).ok).toBe(false)
  })

  it('accepts a staff quantity and ignores quantity on a tier', () => {
    expect(parseCheckoutRequest({ tier: 'extra', quantity: '7' })).toEqual({
      ok: true,
      value: { tier: 'extra', quantity: 7, edition: null, nonce: null },
    })
    const tier = parseCheckoutRequest({ tier: 'custom', quantity: '7' })
    expect(tier.ok && tier.value.quantity).toBe(1)
  })

  it('keeps only a real edition name and only a safe nonce', () => {
    const ok = parseCheckoutRequest({ tier: 'ready', edition: 'blueprint', nonce: NONCE })
    expect(ok.ok && ok.value).toEqual({ tier: 'ready', quantity: 1, edition: 'blueprint', nonce: NONCE })
    const bad = parseCheckoutRequest({ tier: 'ready', edition: 'restoration', nonce: 'short' })
    expect(bad.ok && bad.value).toEqual({ tier: 'ready', quantity: 1, edition: null, nonce: null })
    const spaced = parseCheckoutRequest({ tier: 'ready', nonce: `${NONCE} ` })
    expect(spaced.ok && spaced.value.nonce).toBeNull()
  })
})

describe('checkoutIdempotencyKey', () => {
  it('is null without a nonce, and binds tier, quantity, edition and nonce', () => {
    expect(checkoutIdempotencyKey(req())).toBeNull()
    const a = checkoutIdempotencyKey(req({ nonce: NONCE }))
    expect(a).toBe(`card-checkout:ready:1:-:${NONCE}`)
    expect(checkoutIdempotencyKey(req({ nonce: NONCE }))).toBe(a)
    expect(checkoutIdempotencyKey(req({ tier: 'custom', nonce: NONCE }))).not.toBe(a)
    expect(checkoutIdempotencyKey(req({ tier: 'extra', quantity: 2, nonce: NONCE }))).toBe(`card-checkout:extra:2:-:${NONCE}`)
  })
})

describe('createCardCheckoutSession', () => {
  it('creates one session with the built params and the idempotency key, and returns the Stripe URL', async () => {
    create.mockResolvedValue({ url: 'https://checkout.stripe.com/c/pay/cs_test_x' })
    const out = await createCardCheckoutSession(req({ nonce: NONCE }), { STRIPE_GST_TAX_RATE_ID: TAX })
    expect(out).toEqual({ ok: true, url: 'https://checkout.stripe.com/c/pay/cs_test_x' })
    expect(create).toHaveBeenCalledTimes(1)
    expect(create.mock.calls[0][0]).toEqual(buildCheckoutSessionParams(req({ nonce: NONCE }), { STRIPE_GST_TAX_RATE_ID: TAX }))
    expect(create.mock.calls[0][1]).toEqual({ idempotencyKey: `card-checkout:ready:1:-:${NONCE}` })
  })

  it('sends no request options when there is no nonce', async () => {
    create.mockResolvedValue({ url: 'https://checkout.stripe.com/c/pay/cs_test_x' })
    await createCardCheckoutSession(req(), { STRIPE_GST_TAX_RATE_ID: TAX })
    expect(create.mock.calls[0][1]).toBeUndefined()
  })

  it('GST fallback (the intended production path): creates every session, logs one info line per process, never warns', async () => {
    // A fresh module, so the once-per-process note has not been used by an earlier test.
    vi.resetModules()
    const fresh = await import('../checkout')
    const info = vi.spyOn(console, 'info').mockImplementation(() => {})
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    create.mockResolvedValue({ url: 'https://checkout.stripe.com/c/pay/cs_test_x' })
    for (let i = 0; i < 3; i++) expect((await fresh.createCardCheckoutSession(req(), {})).ok).toBe(true)
    expect(create).toHaveBeenCalledTimes(3)
    expect(info).toHaveBeenCalledTimes(1)
    expect(info).toHaveBeenCalledWith(expect.stringContaining('STRIPE_GST_TAX_RATE_ID is not set'))
    expect(warn).not.toHaveBeenCalled()
    expect(error).not.toHaveBeenCalled()
  })

  it('logs nothing about GST when the tax rate is set', async () => {
    vi.resetModules()
    const fresh = await import('../checkout')
    const info = vi.spyOn(console, 'info').mockImplementation(() => {})
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    create.mockResolvedValue({ url: 'https://checkout.stripe.com/c/pay/cs_test_x' })
    await fresh.createCardCheckoutSession(req(), { STRIPE_GST_TAX_RATE_ID: TAX })
    expect(info).not.toHaveBeenCalled()
    expect(warn).not.toHaveBeenCalled()
  })

  it('reports not_configured without a Stripe client, and calls nothing', async () => {
    getCardStripe.mockReturnValue(null)
    expect(await createCardCheckoutSession(req(), {})).toEqual({ ok: false, reason: 'not_configured' })
    expect(create).not.toHaveBeenCalled()
  })

  it('reports a Stripe error instead of throwing', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    create.mockRejectedValue(new Error('idempotency key reused with other parameters'))
    expect(await createCardCheckoutSession(req({ nonce: NONCE }), {})).toEqual({ ok: false, reason: 'stripe_error' })
  })

  it.each([null, '', 'https://evil.example/c/pay', 'http://checkout.stripe.com/c/pay'])(
    'refuses to redirect to a session URL of %j',
    async (url) => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      create.mockResolvedValue({ url })
      expect(await createCardCheckoutSession(req(), { STRIPE_GST_TAX_RATE_ID: TAX })).toEqual({
        ok: false,
        reason: 'bad_session_url',
      })
    },
  )
})

describe('products defined in code', () => {
  it('describes the A$199 item as a staff card, one per staff member, no limit, never "up to 5"', () => {
    const extra = CHECKOUT_PRODUCTS.extra
    expect(extra.name).toContain('Staff card')
    expect(extra.description).toContain('One card per staff member, no limit.')
    for (const p of Object.values(CHECKOUT_PRODUCTS)) {
      expect(`${p.name} ${p.description}`).not.toMatch(/up to (5|five)/i)
    }
  })

  it('brands every checkout line "Unite-Group Business Card" and says GST is included (Phill, 10/12/2026)', () => {
    expect(Object.fromEntries(Object.entries(CHECKOUT_PRODUCTS).map(([k, p]) => [k, p.name]))).toEqual({
      ready: 'Unite-Group Business Card - Starter pack',
      custom: 'Unite-Group Business Card - Business Pack',
      extra: 'Unite-Group Business Card - Staff card',
    })
    for (const p of Object.values(CHECKOUT_PRODUCTS)) expect(p.description).toMatch(/GST included\.$/)
  })

  it('every session carries the payment line on Stripe, word for word', () => {
    for (const tier of ['ready', 'custom', 'extra'] as const) {
      expect(buildCheckoutSessionParams(req({ tier }), {}).custom_text).toEqual({
        submit: { message: 'Payment is taken by Unite-Group Nexus Pty Ltd. Your statement shows Unite-Group Nexus.' },
      })
    }
  })
})

describe('cardCheckoutArmed (dormant by default)', () => {
  it('is armed only with CARD_CHECKOUT_ENABLED exactly "1" and the card Stripe key', () => {
    expect(cardCheckoutArmed({ CARD_CHECKOUT_ENABLED: '1', CARD_STRIPE_SECRET_KEY: 'rk_test_placeholder' })).toBe(true)
    expect(cardCheckoutArmed({ CARD_CHECKOUT_ENABLED: ' 1 ', CARD_STRIPE_SECRET_KEY: 'rk_test_placeholder' })).toBe(true)
    for (const env of [
      {},
      { CARD_STRIPE_SECRET_KEY: 'rk_test_placeholder' },
      { CARD_CHECKOUT_ENABLED: '1' },
      { CARD_CHECKOUT_ENABLED: 'true', CARD_STRIPE_SECRET_KEY: 'rk_test_placeholder' },
      { CARD_CHECKOUT_ENABLED: '0', CARD_STRIPE_SECRET_KEY: 'rk_test_placeholder' },
      { CARD_CHECKOUT_ENABLED: '1', CARD_STRIPE_SECRET_KEY: '  ' },
    ]) {
      expect(cardCheckoutArmed(env), JSON.stringify(env)).toBe(false)
    }
  })

  it('stays unarmed with only the main STRIPE_SECRET_KEY: that key is another Stripe account, never a fallback', () => {
    expect(cardCheckoutArmed({ CARD_CHECKOUT_ENABLED: '1', STRIPE_SECRET_KEY: 'sk_test_placeholder' })).toBe(false)
    expect(
      cardCheckoutArmed({ CARD_CHECKOUT_ENABLED: '1', STRIPE_SECRET_KEY: 'sk_test_placeholder', CARD_STRIPE_SECRET_KEY: ' ' }),
    ).toBe(false)
    expect(cardBuyHref('ready', 'STRIPE_PAYMENT_LINK_CARD_READY', { CARD_CHECKOUT_ENABLED: '1', STRIPE_SECRET_KEY: 'sk_test_placeholder' })).toBeNull()
  })
})

describe('readReturnSession', () => {
  it.each([
    ['paid', { payment_status: 'paid', metadata: { card_tier: 'ready' } }, { payment: 'paid', tier: 'ready' }],
    ['a settled staff payment', { payment_status: 'paid', metadata: { card_tier: 'extra' } }, { payment: 'paid', tier: 'extra' }],
    ['a delayed payment', { payment_status: 'unpaid', metadata: { card_tier: 'custom' } }, { payment: 'processing', tier: 'custom' }],
    ['a Payment Link session', { payment_status: 'paid', metadata: {} }, { payment: 'paid', tier: null }],
    ['an unknown tier', { payment_status: 'paid', metadata: { card_tier: 'gold' } }, { payment: 'paid', tier: null }],
  ])('reads %s from the Stripe session', async (_n, session, expected) => {
    retrieve.mockResolvedValue(session)
    expect(await readReturnSession('cs_test_ret')).toEqual(expected)
    expect(retrieve).toHaveBeenCalledWith('cs_test_ret')
  })

  it('reads the session back with the card key, the account that created it, never the main key', async () => {
    retrieve.mockResolvedValue({ payment_status: 'paid', metadata: { card_tier: 'custom' } })
    expect(await readReturnSession('cs_test_ret')).toEqual({ payment: 'paid', tier: 'custom' })
    expect(getCardStripe).toHaveBeenCalled()
    expect(getStripe).not.toHaveBeenCalled()
    expect(wrongAccount).not.toHaveBeenCalled()
  })

  it('is unknown, never paid, when Stripe cannot be read or is not configured', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    retrieve.mockRejectedValue(new Error('No such checkout.session'))
    expect(await readReturnSession('cs_test_ret')).toEqual({ payment: 'unknown', tier: null })
    getCardStripe.mockReturnValue(null)
    expect(await readReturnSession('cs_test_ret')).toEqual({ payment: 'unknown', tier: null })
  })
})

describe('cardBuyHref', () => {
  const LEGACY = 'STRIPE_PAYMENT_LINK_CARD_READY'

  it('keeps the old link while checkout is not armed, even with the Stripe key set (merging arms nothing)', () => {
    const env = { CARD_STRIPE_SECRET_KEY: 'rk_test_placeholder', [LEGACY]: 'https://buy.stripe.com/test_ready' }
    expect(cardBuyHref('ready', LEGACY, env)).toBe('https://buy.stripe.com/test_ready')
    expect(cardBuyHref('ready', LEGACY, { CARD_STRIPE_SECRET_KEY: 'rk_test_placeholder' })).toBeNull()
  })

  it('uses the checkout route once armed, even with an old link present', () => {
    const env = {
      CARD_CHECKOUT_ENABLED: '1',
      CARD_STRIPE_SECRET_KEY: 'rk_test_placeholder',
      [LEGACY]: 'https://buy.stripe.com/test_ready',
    }
    expect(cardBuyHref('ready', LEGACY, env)).toBe('/api/cards/checkout?tier=ready')
    expect(cardBuyHref('ready', LEGACY, env, { edition: 'blueprint', skip: null })).toBe(
      '/api/cards/checkout?tier=ready&edition=blueprint',
    )
  })

  it('falls back to a valid old Payment Link only while not armed, else null', () => {
    expect(cardBuyHref('ready', LEGACY, { [LEGACY]: 'https://buy.stripe.com/test_ready' })).toBe(
      'https://buy.stripe.com/test_ready',
    )
    expect(cardBuyHref('ready', LEGACY, { [LEGACY]: 'https://evil.example/pay' })).toBeNull()
    expect(cardBuyHref('ready', LEGACY, { CARD_CHECKOUT_ENABLED: '1', CARD_STRIPE_SECRET_KEY: '  ' })).toBeNull()
  })

  it('builds encoded query strings', () => {
    expect(checkoutHref('extra', { quantity: 3, nonce: 'a b' })).toBe('/api/cards/checkout?tier=extra&quantity=3&nonce=a+b')
  })
})
