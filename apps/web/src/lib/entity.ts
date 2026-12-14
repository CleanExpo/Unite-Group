// The single source of the public JSON-LD. Organization, service-area only:
// Brisbane and Queensland are named, and the address has no street (none is published).
// Not LocalBusiness, and not ProfessionalService: that type is a LocalBusiness,
// which reads as a premises, and this site has no shopfront.
// sameAs lists only profiles confirmed as Unite-Group's own
// (UNI-3061, 27/10/2026): the LinkedIn company page, whose listed homepage is unite-group.in.
// Not listed: YouTube @UniteGroupAU (UNI-1747) did not resolve publicly on 27/10/2026, and
// youtube.com/@Unite-Group is a different company (UK student housing).

import { homeFaqItems } from '@/components/public/home/faq-data'
import { COMPANY_NAME, COMPANY_REGISTERED_ADDRESS } from '@/lib/legal/company'
import { GST_INCLUDED, liveCardTiers, SIGNATURE_ADDON, STARTER_PLAN } from '@/lib/public-pricing'
import { CONTACT_EMAIL, SITE_URL } from '@/lib/public-site'

export const LOGO_URL = `${SITE_URL}/logos/unite-group-nexus-logo.png`
export const SAME_AS = ['https://www.linkedin.com/company/unite-group-australia'] as const
const ORG_ID = `${SITE_URL}/#organization`

export function organizationJsonLd() {
  return {
    '@type': 'Organization',
    '@id': ORG_ID,
    name: COMPANY_NAME,
    description: 'AI marketing and video business cards for small businesses in Brisbane, Queensland, and online across Australia and New Zealand. Any trade or niche. No shopfront.',
    url: SITE_URL,
    logo: LOGO_URL,
    email: CONTACT_EMAIL,
    address: { '@type': 'PostalAddress', ...COMPANY_REGISTERED_ADDRESS },
    contactPoint: {
      '@type': 'ContactPoint',
      contactType: 'customer support',
      email: CONTACT_EMAIL,
      areaServed: ['AU', 'NZ'],
      availableLanguage: 'English',
    },
    knowsAbout: ['video business cards', 'AI marketing', 'email signatures', 'small-business marketing', 'short business videos'],
    sameAs: [...SAME_AS],
    areaServed: [
      { '@type': 'City', name: 'Brisbane' },
      { '@type': 'State', name: 'Queensland' },
      { '@type': 'Country', name: 'Australia' },
      { '@type': 'Country', name: 'New Zealand' },
    ],
  }
}

export function websiteJsonLd() {
  return {
    '@type': 'WebSite',
    '@id': `${SITE_URL}/#website`,
    url: SITE_URL,
    name: 'Unite Group',
    inLanguage: 'en-AU',
    publisher: { '@id': ORG_ID },
  }
}

/** Offers only for tiers a buyer can pay for now: structured data must not offer what cannot be bought. */
export function cardProductsJsonLd() {
  return liveCardTiers().map((tier) => ({
    '@type': 'Product',
    '@id': `${SITE_URL}/cards/order#${tier.id}`,
    name: `Video business card, ${tier.name}`,
    description: tier.line,
    image: `${SITE_URL}/cards/media/thumbs/edition-signature-thumb.jpg`,
    brand: { '@id': ORG_ID },
    offers: {
      '@type': 'Offer',
      price: String(tier.priceAud),
      priceCurrency: 'AUD',
      priceSpecification: { '@type': 'PriceSpecification', price: String(tier.priceAud), priceCurrency: 'AUD', valueAddedTaxIncluded: true },
      availability: 'https://schema.org/InStock',
      url: `${SITE_URL}/cards/order`,
      seller: { '@id': ORG_ID },
    },
  }))
}

/** `unit` is the billing basis from the pricing data: a period such as month, or each. */
function serviceOffer(name: string, price: number, unit: string, description: string, url: string) {
  return {
    '@type': 'Service',
    name,
    description,
    provider: { '@id': ORG_ID },
    areaServed: ['Australia', 'New Zealand'],
    offers: {
      '@type': 'Offer',
      price: String(price),
      priceCurrency: 'AUD',
      priceSpecification: {
        '@type': 'UnitPriceSpecification',
        price: String(price),
        priceCurrency: 'AUD',
        valueAddedTaxIncluded: true,
        unitText: unit,
      },
      description: `${GST_INCLUDED}, ${unit === 'each' ? unit : `per ${unit}`}`,
      availability: 'https://schema.org/InStock',
      url,
    },
  }
}

/** A card the buyer cannot pay for is still named, and it carries no price. */
function cardServiceJsonLd() {
  const tiers = liveCardTiers()
  const service: Record<string, unknown> = {
    '@type': 'Service',
    name: 'Video business card',
    serviceType: 'Video business card',
    description: 'A short film that ends on your logo and contact details, shared by one link or a QR code.',
    provider: { '@id': ORG_ID },
    areaServed: ['Brisbane', 'Queensland', 'Australia', 'New Zealand'],
    url: `${SITE_URL}/cards`,
  }
  if (tiers.length > 0) {
    const price = Math.min(...tiers.map((tier) => tier.priceAud))
    service.offers = {
      '@type': 'Offer',
      price: String(price),
      priceCurrency: 'AUD',
      description: GST_INCLUDED,
      availability: 'https://schema.org/InStock',
      url: `${SITE_URL}/cards/order`,
    }
  }
  return service
}

/** Starter and signatures are always offered. The card service has a price only while ordering is open. */
export function serviceOffersJsonLd() {
  return [
    serviceOffer(`${STARTER_PLAN.name} plan`, STARTER_PLAN.priceAud, STARTER_PLAN.period, STARTER_PLAN.line, `${SITE_URL}/pricing`),
    serviceOffer(SIGNATURE_ADDON.name, SIGNATURE_ADDON.priceAud, SIGNATURE_ADDON.unit, SIGNATURE_ADDON.line, `${SITE_URL}${SIGNATURE_ADDON.href}`),
    cardServiceJsonLd(),
  ]
}

/** The home page questions, read from the data the home page renders. /about keeps its own catalogue FAQ. */
export function faqPageJsonLd() {
  return {
    '@type': 'FAQPage',
    '@id': `${SITE_URL}/#faq`,
    mainEntity: homeFaqItems().map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a },
    })),
  }
}

export function entityJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@graph': [organizationJsonLd(), websiteJsonLd(), ...serviceOffersJsonLd(), faqPageJsonLd(), ...cardProductsJsonLd()],
  }
}
