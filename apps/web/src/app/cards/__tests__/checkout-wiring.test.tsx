// @vitest-environment jsdom
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { liveCardOffers } from '@/app/grow/living-card'
import { parseCheckoutRequest } from '@/lib/cards/checkout'
import { MAX_STAFF_CARDS_PER_PAYMENT } from '@/lib/cards/products'
import { liveCardTiers } from '@/lib/public-pricing'

import CardsShowroomPage from '../page'
import CardThanksPage from '../thanks/page'
import { ExtraBusiness } from '../order/extra-business'
import { OrderView } from '../order/order-view'

/**
 * UNI-3855. With STRIPE_SECRET_KEY set, every card buy button goes to the checkout route, never to a Payment Link.
 * Without it, an old Payment Link (when still set) is the fallback. Placeholder values only; no real key or link.
 */
const KEY = 'sk_test_placeholder_not_a_key'
const LINKS = {
  STRIPE_PAYMENT_LINK_CARD_READY: 'https://buy.stripe.com/test_ready',
  STRIPE_PAYMENT_LINK_CARD_CUSTOM: 'https://buy.stripe.com/test_custom',
  STRIPE_PAYMENT_LINK_CARD_EXTRA_BUSINESS: 'https://buy.stripe.com/test_extra',
}

const order = (edition: string | null = null) => renderToStaticMarkup(createElement(OrderView, { edition, referrer: null }))
const tierHref = (h: string, id: string) => {
  const start = h.indexOf(`data-tier="${id}"`)
  expect(start).toBeGreaterThan(-1)
  const slice = h.slice(start, h.indexOf('</article>', start))
  return /href="([^"]+)"[^>]*data-track-label="order-tier-/.exec(slice)?.[1]?.replace(/&amp;/g, '&')
}

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

describe('order page buy buttons', () => {
  it('link each tier to the checkout route when the Stripe key is set, even with old links still set', () => {
    vi.stubEnv('STRIPE_SECRET_KEY', KEY)
    for (const [k, v] of Object.entries(LINKS)) vi.stubEnv(k, v)
    const h = order()
    expect(tierHref(h, 'ready')).toBe('/api/cards/checkout?tier=ready')
    expect(tierHref(h, 'custom')).toBe('/api/cards/checkout?tier=custom')
    expect(h).not.toContain('buy.stripe.com')
    expect(h).toContain('data-extra-business')
  })

  it('carries the chosen edition on the Starter pack link only', () => {
    vi.stubEnv('STRIPE_SECRET_KEY', KEY)
    const h = order('blueprint')
    expect(tierHref(h, 'ready')).toBe('/api/cards/checkout?tier=ready&edition=blueprint')
    expect(tierHref(h, 'custom')).toBe('/api/cards/checkout?tier=custom')
  })

  it('fall back to the old Payment Links only while no Stripe key is set', () => {
    vi.stubEnv('STRIPE_SECRET_KEY', '')
    for (const [k, v] of Object.entries(LINKS)) vi.stubEnv(k, v)
    const h = order()
    expect(tierHref(h, 'ready')).toBe(LINKS.STRIPE_PAYMENT_LINK_CARD_READY)
    expect(tierHref(h, 'custom')).toBe(LINKS.STRIPE_PAYMENT_LINK_CARD_CUSTOM)
  })

  it('stay enquiry-only with neither', () => {
    vi.stubEnv('STRIPE_SECRET_KEY', '')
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

  it('shows a staff-card confirmation and no intake form after a staff-card payment', async () => {
    const h = await thanks({ purchase: 'staff-cards' })
    expect(h).toContain('data-state="staff-cards-paid"')
    expect(h).toContain('Your staff card payment came through.')
    expect(h).not.toContain('<form')
    expect(h).not.toContain('Order reference')
  })

  it('never shows the intake form for a staff purchase, even if a session id is added to the URL', async () => {
    const h = await thanks({ purchase: 'staff-cards', session_id: 'cs_test_abc123' })
    expect(h).toContain('data-state="staff-cards-paid"')
    expect(h).not.toContain('<form')
  })

  it('still shows the intake form for a card order', async () => {
    const h = await thanks({ session_id: 'cs_test_abc123' })
    expect(h).toContain('Order reference: cs_test_abc123')
    expect(h).toContain('<form')
    expect(h).not.toContain('data-state="staff-cards-paid"')
  })
})

describe('the other card price surfaces follow the same rule', () => {
  it('/cards hero one-click buy goes to the checkout route', () => {
    vi.stubEnv('STRIPE_SECRET_KEY', KEY)
    const h = renderToStaticMarkup(createElement(CardsShowroomPage))
    expect(h).toMatch(/href="\/api\/cards\/checkout\?tier=ready"[^>]*data-track-label="cards-hero-buy-ready"/)
  })

  it('/pricing and /grow count the tiers as live and link them to the route', () => {
    const env = { STRIPE_SECRET_KEY: KEY }
    expect(liveCardTiers(env).map((t) => t.id)).toEqual(['ready', 'custom'])
    const offers = liveCardOffers(env)
    expect(offers.map((o) => [o.id, o.link])).toEqual([
      ['ready', '/api/cards/checkout?tier=ready'],
      ['custom', '/api/cards/checkout?tier=custom'],
      ['extra_business', '/api/cards/checkout?tier=extra'],
    ])
  })
})
