import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// UNI-3855. The Stripe SDK is never called: getCardStripe returns a fake whose sessions.create records its input.
const create = vi.hoisted(() => vi.fn())
const getStripe = vi.hoisted(() => vi.fn())
const getCardStripe = vi.hoisted(() => vi.fn())
vi.mock('@/lib/integrations/stripe/client', () => ({ getStripe, getCardStripe }))

import { GET } from '../route'

const STRIPE_URL = 'https://checkout.stripe.com/c/pay/cs_test_route'

const get = (query: string, headers: Record<string, string> = {}) =>
  GET(new NextRequest(`https://unite-group.in/api/cards/checkout${query}`, { headers }))

beforeEach(() => {
  vi.stubEnv('STRIPE_GST_TAX_RATE_ID', 'txr_test_gst10')
  vi.stubEnv('CARD_CHECKOUT_ENABLED', '1')
  vi.stubEnv('CARD_STRIPE_SECRET_KEY', 'rk_test_placeholder')
  vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_main_account_placeholder')
  create.mockReset().mockResolvedValue({ url: STRIPE_URL })
  getCardStripe.mockReset().mockReturnValue({ checkout: { sessions: { create } } })
  getStripe.mockReset()
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('GET /api/cards/checkout', () => {
  it.each([
    ['the flag is unset', undefined, 'rk_test_placeholder'],
    ['the flag is not exactly 1', 'true', 'rk_test_placeholder'],
    ['the card Stripe key is unset (the main STRIPE_SECRET_KEY is no fallback)', '1', ''],
  ])('answers 404 and creates no session while %s (dormant by default)', async (_n, flag, key) => {
    if (flag === undefined) vi.stubEnv('CARD_CHECKOUT_ENABLED', undefined)
    else vi.stubEnv('CARD_CHECKOUT_ENABLED', flag)
    vi.stubEnv('CARD_STRIPE_SECRET_KEY', key)
    const res = await get('?tier=ready')
    expect(res.status).toBe(404)
    expect(create).not.toHaveBeenCalled()
    expect(getStripe).not.toHaveBeenCalled()
    expect(getCardStripe).not.toHaveBeenCalled()
  })

  it('creates the session through the card key client, never the main key client', async () => {
    const res = await get('?tier=custom')
    expect(res.status).toBe(303)
    expect(getCardStripe).toHaveBeenCalled()
    expect(getStripe).not.toHaveBeenCalled()
  })

  it.each(['', '?tier=', '?tier=gold', '?tier=extra_business', '?tier=extra&quantity=0', '?tier=extra&quantity=101'])(
    'answers 400 and creates no session for %j',
    async (query) => {
      const res = await get(query)
      expect(res.status).toBe(400)
      expect(create).not.toHaveBeenCalled()
    },
  )

  it.each(['ready', 'custom', 'extra'])('creates one %s session and redirects 303 to Stripe', async (tier) => {
    const res = await get(`?tier=${tier}`)
    expect(res.status).toBe(303)
    expect(res.headers.get('location')).toBe(STRIPE_URL)
    expect(create).toHaveBeenCalledTimes(1)
    expect(create.mock.calls[0][0].metadata).toMatchObject({ card_tier: tier })
  })

  it('passes the staff-card count, the edition and the nonce through', async () => {
    const nonce = '0b6f6f2a-7c1e-4b8e-9a51-2f1d3c4e5a6b'
    await get(`?tier=extra&quantity=3&nonce=${nonce}`)
    expect(create.mock.calls[0][0].line_items[0].quantity).toBe(3)
    expect(create.mock.calls[0][1]).toEqual({ idempotencyKey: `card-checkout:extra:3:-:${nonce}` })
    expect(create.mock.calls[0][0].success_url).toBe('https://unite-group.in/cards/thanks?session_id={CHECKOUT_SESSION_ID}')
    await get('?tier=ready&edition=blueprint')
    expect(create.mock.calls[1][0].metadata).toEqual({ card_tier: 'ready', card_edition: 'blueprint' })
  })

  it('never takes the return address from request headers', async () => {
    await get('?tier=ready', {
      host: 'evil.example',
      origin: 'https://evil.example',
      referer: 'https://evil.example/cards/order',
      'x-forwarded-host': 'evil.example',
      'x-forwarded-proto': 'http',
    })
    const params = create.mock.calls[0][0]
    expect(params.success_url).toBe('https://unite-group.in/cards/thanks?session_id={CHECKOUT_SESSION_ID}')
    expect(params.cancel_url).toBe('https://unite-group.in/cards/order')
    expect(JSON.stringify(params)).not.toContain('evil.example')
  })

  it('sends the buyer back to the order page enquiry form when Stripe is not configured', async () => {
    getCardStripe.mockReturnValue(null)
    const res = await get('?tier=ready', { host: 'evil.example' })
    expect(res.status).toBe(303)
    expect(res.headers.get('location')).toBe('https://unite-group.in/cards/order?checkout=unavailable#enquire')
  })

  it('sends the buyer back to the order page when Stripe fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    create.mockRejectedValue(new Error('stripe down'))
    const res = await get('?tier=custom')
    expect(res.status).toBe(303)
    expect(res.headers.get('location')).toBe('https://unite-group.in/cards/order?checkout=unavailable#enquire')
  })
})
