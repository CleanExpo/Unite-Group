// @vitest-environment jsdom
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { liveCardOffers } from '@/app/grow/living-card'
import { liveCardTiers } from '@/lib/public-pricing'

import CardsShowroomPage from '../page'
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

  it('keeps the old new-tab behaviour for a legacy Payment Link', () => {
    render(createElement(ExtraBusiness, { link: LINKS.STRIPE_PAYMENT_LINK_CARD_EXTRA_BUSINESS, priceAud: 199 }))
    fireEvent.click(screen.getByLabelText('One more staff card'))
    const a = screen.getByText('Pay for 1 staff card').closest('a')!
    expect(a.getAttribute('href')).toBe(LINKS.STRIPE_PAYMENT_LINK_CARD_EXTRA_BUSINESS)
    expect(a.getAttribute('target')).toBe('_blank')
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
