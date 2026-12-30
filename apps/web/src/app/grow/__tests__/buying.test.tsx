import { render, screen } from '@testing-library/react'
import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const create = vi.fn(async (_params: { metadata: Record<string, string>; cancel_url: string }) => ({ url: 'https://checkout.stripe.com/c/1' as string | null }))
vi.mock('@/lib/integrations/stripe/client', () => ({ getCardStripe: () => ({ checkout: { sessions: { create } } }) }))

import { GET } from '@/app/api/grow/checkout/route'
import { CARD_STRIPE_KEY_ENV } from '@/lib/cards/products'

import { BuyLink } from '../buy-link'
import { GROW_PACKAGES } from '../packages'

const ask = (query: string) => GET(new NextRequest(`https://unite-group.in/api/grow/checkout?${query}`))
const good = `package=${GROW_PACKAGES[0]!.id}`

describe('the checkout door', () => {
  beforeEach(() => { create.mockClear(); vi.stubEnv(CARD_STRIPE_KEY_ENV, 'sk'); vi.stubEnv('GROW_CHECKOUT_ENABLED', '1') })
  afterEach(() => vi.unstubAllEnvs())
  it('makes nothing in Stripe while selling is off, even with the Stripe key set', async () => {
    vi.stubEnv('GROW_CHECKOUT_ENABLED', '')
    expect((await ask(good)).status).toBe(404); expect(create).not.toHaveBeenCalled()
  })
  it('refuses a package we do not sell', async () => {
    expect((await ask('package=free')).status).toBe(400); expect(create).not.toHaveBeenCalled()
  })
  it('sends the buyer to Stripe, with a referral code only when it is well formed', async () => {
    expect((await ask(`${good}&ref=abcdef1234`)).headers.get('location')).toBe('https://checkout.stripe.com/c/1')
    expect(create.mock.calls[0]![0].metadata.grow_ref).toBe('abcdef1234')
    expect(create.mock.calls[0]![0].cancel_url).toContain('/grow?ref=abcdef1234#packages')
    await ask(`${good}&ref=%3Cscript%3E`); expect(create.mock.calls[1]![0].metadata.grow_ref).toBeUndefined()
  })
  it('keeps the referral when Stripe cannot take the payment', async () => {
    create.mockRejectedValueOnce(new Error('down'))
    expect((await ask(`${good}&ref=abcdef1234`)).headers.get('location')).toMatch(/checkout=unavailable&ref=abcdef1234#audit$/)
  })
  it('never sends a buyer anywhere but Stripe', async () => {
    for (const url of ['https://evil.test/', null]) { create.mockResolvedValueOnce({ url }); expect((await ask(good)).headers.get('location')).toMatch(/\/grow\?checkout=unavailable/) }
  })
})

describe('BuyLink', () => {
  afterEach(() => window.history.replaceState(null, '', '/'))
  it('carries a referral in the address itself, so a new tab or a copied link keeps it', () => {
    window.history.replaceState(null, '', '/grow?ref=abcdef1234')
    render(<BuyLink href="/api/grow/checkout?package=a">Start</BuyLink>)
    expect(screen.getByRole('link').getAttribute('href')).toBe('/api/grow/checkout?package=a&ref=abcdef1234')
  })
  it('ignores a malformed code', () => {
    window.history.replaceState(null, '', '/grow?ref=%22%3E')
    render(<BuyLink href="/api/grow/checkout?package=a">Start</BuyLink>)
    expect(screen.getByRole('link').getAttribute('href')).toBe('/api/grow/checkout?package=a')
  })
})
