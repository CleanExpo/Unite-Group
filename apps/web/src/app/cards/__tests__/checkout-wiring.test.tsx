// @vitest-environment jsdom
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// UNI-3855. The return page reads the Stripe session; the SDK is never called, retrieve is a fake.
const retrieve = vi.hoisted(() => vi.fn())
vi.mock('@/lib/integrations/stripe/client', () => ({
  getCardStripe: () => ({ checkout: { sessions: { retrieve } } }),
  getStripe: () => {
    throw new Error('the card pages must not use the main STRIPE_SECRET_KEY client')
  },
  isStripeConfigured: () => true,
}))

import { liveCardOffers } from '@/app/grow/living-card'
import { parseCheckoutRequest } from '@/lib/cards/checkout'
import { MAX_STAFF_CARDS_PER_PAYMENT } from '@/lib/cards/products'
import { liveCardTiers } from '@/lib/public-pricing'

import CardsShowroomPage from '../page'
import CardThanksPage from '../thanks/page'
import { ExtraBusiness, newPurchaseNonce } from '../order/extra-business'
import { OrderView } from '../order/order-view'

/**
 * UNI-3855. Card checkout is dormant until CARD_CHECKOUT_ENABLED=1 and CARD_STRIPE_SECRET_KEY are both set; then every
 * card buy button goes to the checkout route, never to a Payment Link. Until then the old Payment Link (when still
 * set) stays. Placeholder values only; no real key or link.
 */
const KEY = 'sk_test_placeholder_not_a_key'
const LINKS = {
  STRIPE_PAYMENT_LINK_CARD_READY: 'https://buy.stripe.com/test_ready',
  STRIPE_PAYMENT_LINK_CARD_CUSTOM: 'https://buy.stripe.com/test_custom',
  STRIPE_PAYMENT_LINK_CARD_EXTRA_BUSINESS: 'https://buy.stripe.com/test_extra',
}
const arm = () => {
  vi.stubEnv('CARD_CHECKOUT_ENABLED', '1')
  vi.stubEnv('CARD_STRIPE_SECRET_KEY', KEY)
}

const order = (edition: string | null = null) => renderToStaticMarkup(createElement(OrderView, { edition, referrer: null }))
const tierHref = (h: string, id: string) => {
  const start = h.indexOf(`data-tier="${id}"`)
  expect(start).toBeGreaterThan(-1)
  const slice = h.slice(start, h.indexOf('</article>', start))
  return /href="([^"]+)"[^>]*data-track-label="order-tier-/.exec(slice)?.[1]?.replace(/&amp;/g, '&')
}

beforeEach(() => {
  retrieve.mockReset()
  vi.stubEnv('CARD_CHECKOUT_ENABLED', '')
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('order page buy buttons', () => {
  it('link each tier to the checkout route once armed, even with old links still set', () => {
    arm()
    for (const [k, v] of Object.entries(LINKS)) vi.stubEnv(k, v)
    const h = order()
    expect(tierHref(h, 'ready')).toBe('/api/cards/checkout?tier=ready')
    expect(tierHref(h, 'custom')).toBe('/api/cards/checkout?tier=custom')
    expect(h).not.toContain('buy.stripe.com')
    expect(h).toContain('data-extra-business')
  })

  it('stay on the old Payment Links when only the card Stripe key is set (merging arms nothing)', () => {
    vi.stubEnv('CARD_STRIPE_SECRET_KEY', KEY)
    for (const [k, v] of Object.entries(LINKS)) vi.stubEnv(k, v)
    const h = order()
    expect(tierHref(h, 'ready')).toBe(LINKS.STRIPE_PAYMENT_LINK_CARD_READY)
    expect(tierHref(h, 'custom')).toBe(LINKS.STRIPE_PAYMENT_LINK_CARD_CUSTOM)
    expect(h).not.toContain('/api/cards/checkout')
  })

  it('carries the chosen edition on the Starter pack link only', () => {
    arm()
    const h = order('blueprint')
    expect(tierHref(h, 'ready')).toBe('/api/cards/checkout?tier=ready&edition=blueprint')
    expect(tierHref(h, 'custom')).toBe('/api/cards/checkout?tier=custom')
  })

  it('fall back to the old Payment Links while no card Stripe key is set, even with the main key set', () => {
    vi.stubEnv('CARD_CHECKOUT_ENABLED', '1')
    vi.stubEnv('CARD_STRIPE_SECRET_KEY', '')
    vi.stubEnv('STRIPE_SECRET_KEY', KEY)
    for (const [k, v] of Object.entries(LINKS)) vi.stubEnv(k, v)
    const h = order()
    expect(tierHref(h, 'ready')).toBe(LINKS.STRIPE_PAYMENT_LINK_CARD_READY)
    expect(tierHref(h, 'custom')).toBe(LINKS.STRIPE_PAYMENT_LINK_CARD_CUSTOM)
  })

  it('stay enquiry-only with neither', () => {
    vi.stubEnv('CARD_STRIPE_SECRET_KEY', KEY)
    expect(order()).toContain('data-state="orders-offline"')
  })
})

describe('staff-card add-on through the checkout route', () => {
  it('sends the chosen count and a nonce, in the same tab, with no "set the quantity" step', () => {
    render(createElement(ExtraBusiness, { link: '/api/cards/checkout?tier=extra', priceAud: 199 }))
    fireEvent.click(screen.getByLabelText('One more staff card'))
    fireEvent.click(screen.getByLabelText('One more staff card'))
    const a = screen.getByText('Pay for 2 staff cards').closest('a')!
    const url = new URL(a.getAttribute('href')!, 'https://unite-group.in')
    expect(url.pathname).toBe('/api/cards/checkout')
    expect(url.searchParams.get('tier')).toBe('extra')
    expect(url.searchParams.get('quantity')).toBe('2')
    expect(url.searchParams.get('nonce')).toMatch(/^[0-9a-f-]{36}$/)
    expect(a.getAttribute('target')).toBeNull()
    expect(screen.queryByText(/Set the quantity/)).toBeNull()
  })

  it('keeps the same nonce while the count changes, so a double click cannot open two sessions', () => {
    render(createElement(ExtraBusiness, { link: '/api/cards/checkout?tier=extra', priceAud: 199 }))
    fireEvent.click(screen.getByLabelText('One more staff card'))
    const first = new URL(screen.getByText('Pay for 1 staff card').closest('a')!.getAttribute('href')!, 'https://x.invalid')
    fireEvent.click(screen.getByLabelText('One more staff card'))
    const second = new URL(screen.getByText('Pay for 2 staff cards').closest('a')!.getAttribute('href')!, 'https://x.invalid')
    expect(second.searchParams.get('nonce')).toBe(first.searchParams.get('nonce'))
  })

  it('stops at the most the route accepts in one payment and says how to buy more (Codex review)', () => {
    render(createElement(ExtraBusiness, { link: '/api/cards/checkout?tier=extra', priceAud: 199 }))
    const plus = screen.getByLabelText('One more staff card') as HTMLButtonElement
    for (let i = 0; i < MAX_STAFF_CARDS_PER_PAYMENT + 5; i += 1) fireEvent.click(plus)
    expect(plus.disabled).toBe(true)
    const a = screen.getByText(`Pay for ${MAX_STAFF_CARDS_PER_PAYMENT} staff cards`).closest('a')!
    const url = new URL(a.getAttribute('href')!, 'https://x.invalid')
    const quantity = url.searchParams.get('quantity')
    expect(quantity).toBe(String(MAX_STAFF_CARDS_PER_PAYMENT))
    // The link the selector builds is one the route accepts.
    expect(parseCheckoutRequest({ tier: 'extra', quantity, nonce: url.searchParams.get('nonce') }).ok).toBe(true)
    expect(screen.getByText(/is the most in one payment\. For more, pay for these, then come back/)).toBeTruthy()
    fireEvent.click(screen.getByLabelText('One fewer staff card'))
    expect(plus.disabled).toBe(false)
    expect(document.querySelector('[data-staff-max]')).toBeNull()
  })

  const payHref = (label: string) =>
    new URL(screen.getByText(label).closest('a')!.getAttribute('href')!, 'https://x.invalid')

  it('works on Safari 15.0-15.3, which has no crypto.randomUUID: a getRandomValues nonce the route accepts (Codex r3)', () => {
    // Simulate the old browser: an own property shadows the inherited method, so randomUUID reads as absent.
    expect(Object.prototype.hasOwnProperty.call(globalThis.crypto, 'randomUUID')).toBe(false)
    Object.defineProperty(globalThis.crypto, 'randomUUID', { value: undefined, configurable: true })
    expect(globalThis.crypto.randomUUID).toBeUndefined()
    try {
      expect(newPurchaseNonce()).toMatch(/^[0-9a-f]{32}$/)
      render(createElement(ExtraBusiness, { link: '/api/cards/checkout?tier=extra', priceAud: 199 }))
      fireEvent.click(screen.getByLabelText('One more staff card'))
      const url = payHref('Pay for 1 staff card')
      expect(url.searchParams.get('nonce')).toMatch(/^[0-9a-f]{32}$/)
      const parsed = parseCheckoutRequest({ tier: 'extra', quantity: url.searchParams.get('quantity'), nonce: url.searchParams.get('nonce') })
      expect(parsed.ok && parsed.value.nonce).toBe(url.searchParams.get('nonce'))
    } finally {
      delete (globalThis.crypto as { randomUUID?: unknown }).randomUUID
    }
    expect(typeof globalThis.crypto.randomUUID).toBe('function')
  })

  it('still renders and pays without any Web Crypto: the link simply carries no nonce', () => {
    vi.stubGlobal('crypto', undefined)
    expect(newPurchaseNonce()).toBeNull()
    render(createElement(ExtraBusiness, { link: '/api/cards/checkout?tier=extra', priceAud: 199 }))
    fireEvent.click(screen.getByLabelText('One more staff card'))
    const url = payHref('Pay for 1 staff card')
    expect(url.searchParams.get('quantity')).toBe('1')
    expect(url.searchParams.has('nonce')).toBe(false)
  })

  it('a buyer back from paying (back-forward cache) gets a fresh nonce for the same count, so Stripe cannot replay the paid session (Codex r3)', () => {
    render(createElement(ExtraBusiness, { link: '/api/cards/checkout?tier=extra', priceAud: 199 }))
    fireEvent.click(screen.getByLabelText('One more staff card'))
    const paid = payHref('Pay for 1 staff card').searchParams.get('nonce')
    // A normal pageshow (first load) keeps the nonce: only a restore from the cache starts a new purchase attempt.
    act(() => {
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: false }))
    })
    expect(payHref('Pay for 1 staff card').searchParams.get('nonce')).toBe(paid)
    act(() => {
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    })
    const again = payHref('Pay for 1 staff card')
    expect(again.searchParams.get('quantity')).toBe('1')
    expect(again.searchParams.get('nonce')).toMatch(/^[0-9a-f-]{32,36}$/)
    expect(again.searchParams.get('nonce')).not.toBe(paid)
  })

  it('keeps the old new-tab behaviour for a legacy Payment Link', () => {
    render(createElement(ExtraBusiness, { link: LINKS.STRIPE_PAYMENT_LINK_CARD_EXTRA_BUSINESS, priceAud: 199 }))
    fireEvent.click(screen.getByLabelText('One more staff card'))
    const a = screen.getByText('Pay for 1 staff card').closest('a')!
    expect(a.getAttribute('href')).toBe(LINKS.STRIPE_PAYMENT_LINK_CARD_EXTRA_BUSINESS)
    expect(a.getAttribute('target')).toBe('_blank')
  })
})

describe('return page after paying (Codex review)', () => {
  const thanks = async (params: Record<string, string>) =>
    renderToStaticMarkup(await CardThanksPage({ searchParams: Promise.resolve(params) }))
  const session = (payment_status: string, card_tier?: string) =>
    retrieve.mockResolvedValue({ payment_status, metadata: card_tier ? { card_tier } : {} })

  it('shows the intake form for a paid card order', async () => {
    session('paid', 'ready')
    const h = await thanks({ session_id: 'cs_test_abc123' })
    expect(retrieve).toHaveBeenCalledWith('cs_test_abc123')
    expect(h).toContain('Order reference: cs_test_abc123')
    expect(h).toContain('<form')
    expect(h).not.toContain('data-state="payment-processing"')
  })

  it('shows a processing state and no intake form while a delayed card payment clears', async () => {
    session('unpaid', 'custom')
    const h = await thanks({ session_id: 'cs_test_delayed' })
    expect(h).toContain('data-state="payment-processing"')
    expect(h).toContain('still being processed')
    expect(h).toContain('Order reference: cs_test_delayed')
    expect(h).not.toContain('<form')
    expect(h).not.toContain('Your payment came through')
  })

  it('shows the staff confirmation, not the intake form, only once a staff payment is paid', async () => {
    session('paid', 'extra')
    const paid = await thanks({ session_id: 'cs_test_staff' })
    expect(paid).toContain('data-state="staff-cards-paid"')
    expect(paid).toContain('Your staff card payment came through.')
    expect(paid).not.toContain('<form')

    session('unpaid', 'extra')
    const pending = await thanks({ session_id: 'cs_test_staff' })
    expect(pending).toContain('data-state="payment-processing"')
    expect(pending).toContain('staff cards are added')
    expect(pending).not.toContain('came through')
    expect(pending).not.toContain('<form')
  })

  it('ignores a purchase hint in the URL; only the Stripe session decides', async () => {
    session('paid', 'ready')
    const h = await thanks({ purchase: 'staff-cards', session_id: 'cs_test_abc123' })
    expect(h).not.toContain('data-state="staff-cards-paid"')
    expect(h).toContain('<form')
  })

  it('keeps the old page when Stripe cannot be read (the intake route still refuses unknown orders)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    retrieve.mockRejectedValue(new Error('No such checkout.session'))
    const h = await thanks({ session_id: 'cs_live_unreadable' })
    expect(retrieve).toHaveBeenCalledWith('cs_live_unreadable')
    expect(h).toContain('<form')
    expect(h).not.toContain('data-state="staff-cards-paid"')
  })

  it('asks the buyer to reply when there is no order reference, and calls Stripe for nothing', async () => {
    const h = await thanks({})
    expect(h).toContain('did not get your order reference')
    expect(retrieve).not.toHaveBeenCalled()
  })
})

describe('the other card price surfaces follow the same rule', () => {
  it('/cards hero one-click buy goes to the checkout route once armed', () => {
    arm()
    const h = renderToStaticMarkup(createElement(CardsShowroomPage))
    expect(h).toMatch(/href="\/api\/cards\/checkout\?tier=ready"[^>]*data-track-label="cards-hero-buy-ready"/)
  })

  it('/pricing and /grow count the tiers as live and link them to the route once armed', () => {
    const env = { CARD_STRIPE_SECRET_KEY: KEY, CARD_CHECKOUT_ENABLED: '1' }
    expect(liveCardTiers(env).map((t) => t.id)).toEqual(['ready', 'custom'])
    const offers = liveCardOffers(env)
    expect(offers.map((o) => [o.id, o.link])).toEqual([
      ['ready', '/api/cards/checkout?tier=ready'],
      ['custom', '/api/cards/checkout?tier=custom'],
      ['extra_business', '/api/cards/checkout?tier=extra'],
    ])
  })

  it('/pricing and /grow stay dormant with only the card Stripe key', () => {
    const env = { CARD_STRIPE_SECRET_KEY: KEY }
    expect(liveCardTiers(env)).toEqual([])
    expect(liveCardOffers(env).every((o) => !o.link?.startsWith('/api/cards/checkout'))).toBe(true)
  })

  it('/pricing and /grow stay dormant with the flag on but only the main STRIPE_SECRET_KEY (another account)', () => {
    const env = { STRIPE_SECRET_KEY: KEY, CARD_CHECKOUT_ENABLED: '1' }
    expect(liveCardTiers(env)).toEqual([])
    expect(liveCardOffers(env).every((o) => !o.link?.startsWith('/api/cards/checkout'))).toBe(true)
  })
})
