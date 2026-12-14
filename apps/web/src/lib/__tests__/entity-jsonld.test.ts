import { afterEach, describe, expect, it, vi } from 'vitest'

import { CARD_TIERS } from '@/app/cards/order/order-view'
import { homeFaqItems } from '@/components/public/home/faq-data'

import { entityJsonLd } from '../entity'
import { GST_INCLUDED, SIGNATURE_ADDON, STARTER_PLAN } from '../public-pricing'

const graph = () => entityJsonLd()['@graph'] as Record<string, any>[]
const ofType = (t: string) => graph().filter((n) => n['@type'] === t)

afterEach(() => vi.unstubAllEnvs())

describe('entity JSON-LD (AC-8)', () => {
  it('has one Organization for Brisbane and Queensland, with no street and no LocalBusiness', () => {
    const orgs = ofType('Organization')
    expect(orgs).toHaveLength(1)
    const org = orgs[0]
    expect(org.name).toBe('Unite-Group Nexus Pty Ltd')
    expect(org.url).toBe('https://unite-group.in')
    expect(org.logo).toMatch(/^https:\/\/unite-group\.in\/.+\.png$/)
    expect(org.areaServed.map((a: { name: string }) => a.name)).toEqual(['Brisbane', 'Queensland', 'Australia', 'New Zealand'])
    expect(org.sameAs).toEqual(['https://www.linkedin.com/company/unite-group-australia'])
    expect(org.description).toMatch(/small businesses/i)
    expect(org.address).toEqual({ '@type': 'PostalAddress', addressRegion: 'QLD', postalCode: '4305', addressCountry: 'AU' })
    expect(org.address).not.toHaveProperty('streetAddress')
    expect(org.contactPoint.email).toBe('contact@unite-group.in')
    expect(org).not.toHaveProperty('telephone')
    expect(JSON.stringify(entityJsonLd())).not.toMatch(/LocalBusiness|OnlineBusiness|ProfessionalService/)
  })

  it('has one WebSite', () => {
    expect(ofType('WebSite')).toHaveLength(1)
  })

  it('offers the Starter plan, email signatures and a video business card, and answers the public questions', () => {
    vi.stubEnv('STRIPE_PAYMENT_LINK_CARD_READY', '')
    vi.stubEnv('STRIPE_PAYMENT_LINK_CARD_CUSTOM', '')
    const services = ofType('Service')
    const card = services.find((s) => s.name === 'Video business card')
    expect(card).toBeTruthy()
    expect(card).not.toHaveProperty('offers')
    expect(services.filter((s) => s.offers).map((s) => s.offers.price).sort()).toEqual(['22', '99'])
    const faq = ofType('FAQPage')
    expect(faq).toHaveLength(1)
    expect(faq[0].mainEntity.length).toBeGreaterThanOrEqual(3)
  })

  it('builds the FAQPage from the questions the home page shows, not the /about catalogue', () => {
    const faq = ofType('FAQPage')[0]
    const names = faq.mainEntity.map((q: { name: string }) => q.name)
    expect(names).toEqual(homeFaqItems().map((item) => item.q))
    expect(faq.mainEntity.map((q: { acceptedAnswer: { text: string } }) => q.acceptedAnswer.text))
      .toEqual(homeFaqItems().map((item) => item.a))
    expect(names).not.toContain('Is there a public API?')
  })

  it('keeps the billing unit beside the GST wording on the plan and the signature offer', () => {
    const offers = ofType('Service').filter((s) => s.offers && s.name !== 'Video business card').map((s) => s.offers)
    const starter = offers.find((o) => o.price === String(STARTER_PLAN.priceAud))
    const signature = offers.find((o) => o.price === String(SIGNATURE_ADDON.priceAud))
    expect(starter.description).toContain(GST_INCLUDED)
    expect(starter.description).toContain(STARTER_PLAN.period)
    expect(starter.priceSpecification.unitText).toBe(STARTER_PLAN.period)
    expect(signature.description).toContain(GST_INCLUDED)
    expect(signature.description).toContain(SIGNATURE_ADDON.unit)
    expect(signature.priceSpecification.unitText).toBe(SIGNATURE_ADDON.unit)
  })

  it('has a Product and an AUD Offer for each card tier, priced from CARD_TIERS', () => {
    vi.stubEnv('STRIPE_PAYMENT_LINK_CARD_READY', 'https://buy.stripe.com/test_ready')
    vi.stubEnv('STRIPE_PAYMENT_LINK_CARD_CUSTOM', 'https://buy.stripe.com/test_custom')
    const products = ofType('Product')
    expect(products).toHaveLength(CARD_TIERS.length)
    CARD_TIERS.forEach((t, i) => {
      expect(products[i].offers['@type']).toBe('Offer')
      expect(products[i].offers.price).toBe(String(t.priceAud))
      expect(products[i].offers.priceCurrency).toBe('AUD')
      expect(products[i].offers.priceSpecification).toEqual({
        '@type': 'PriceSpecification',
        price: String(t.priceAud),
        priceCurrency: 'AUD',
        valueAddedTaxIncluded: true,
      })
      expect(products[i].offers.availability).toBe('https://schema.org/InStock')
    })
  })

  it('offers no card a buyer cannot pay for: none while ordering is off, made-for-you alone when only it is live', () => {
    vi.stubEnv('STRIPE_PAYMENT_LINK_CARD_READY', '')
    vi.stubEnv('STRIPE_PAYMENT_LINK_CARD_CUSTOM', '')
    expect(ofType('Product')).toHaveLength(0)
    vi.stubEnv('STRIPE_PAYMENT_LINK_CARD_CUSTOM', 'https://buy.stripe.com/test_custom')
    expect(ofType('Product').map((p) => p.offers.price)).toEqual(['449'])
    expect(ofType('Service').find((s) => s.name === 'Video business card')?.offers).toMatchObject({
      price: '449',
      description: GST_INCLUDED,
    })
  })

  it('never names the internal agency', () => {
    expect(JSON.stringify(entityJsonLd())).not.toMatch(/synthex/i)
  })
})
