// @vitest-environment jsdom
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ExtraBusiness } from '../order/extra-business'
import { OrderView } from '../order/order-view'

/**
 * UNI-3843. Unite-Group Nexus Pty Ltd takes the payment (Phill, 10/12/2026). The checkout page and the
 * buyer's statement show Unite-Group Nexus. Each pay button must say so beside it, not only inside the terms.
 */
const LINE = 'Payment is taken by Unite-Group Nexus Pty Ltd. Your statement shows Unite-Group Nexus.'

const html = () => renderToStaticMarkup(createElement(OrderView, { edition: null, referrer: null }))
const tierSlice = (h: string, id: string) => {
  const start = h.indexOf(`data-tier="${id}"`)
  expect(start).toBeGreaterThan(-1)
  return h.slice(start, h.indexOf('</article>', start))
}

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

describe('payment entity line beside the pay buttons', () => {
  it('puts the line directly under each tier Order button', () => {
    vi.stubEnv('STRIPE_PAYMENT_LINK_CARD_READY', 'https://buy.stripe.com/test_ready')
    vi.stubEnv('STRIPE_PAYMENT_LINK_CARD_CUSTOM', 'https://buy.stripe.com/test_custom')
    const h = html()
    for (const id of ['ready', 'custom']) {
      const t = tierSlice(h, id)
      expect(t, id).toContain(LINE)
      expect(t.indexOf(LINE), id).toBeGreaterThan(t.indexOf('</a>'))
      expect(t.split(LINE).length - 1, id).toBe(1)
    }
  })

  it('shows no payment line when orders are not online (no pay button, so nothing to explain)', () => {
    expect(html()).not.toContain(LINE)
    expect(html()).not.toMatch(/carsi/i)
  })

  it('shows the line beside the extra-business pay link once it appears', () => {
    render(createElement(ExtraBusiness, { link: 'https://buy.stripe.com/test_extra', priceAud: 199 }))
    expect(screen.queryByText(LINE)).toBeNull()
    fireEvent.click(screen.getByLabelText('One more staff card'))
    expect(screen.getByText('Pay for 1 staff card')).toBeTruthy()
    expect(screen.getByText(LINE)).toBeTruthy()
  })
})
