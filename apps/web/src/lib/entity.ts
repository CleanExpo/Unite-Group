// The single source of the public JSON-LD (spec 2026-10-23, s9): an online-only business, so
// OnlineBusiness and never LocalBusiness. sameAs lists only profiles confirmed as Unite-Group's own
// (UNI-3061, 27/10/2026): the LinkedIn company page, whose listed homepage is unite-group.in.
// Not listed: YouTube @UniteGroupAU (UNI-1747) did not resolve publicly on 27/10/2026, and
// youtube.com/@Unite-Group is a different company (UK student housing).

import { publicFaqs } from '@/lib/agent-surface/catalogue'
import { COMPANY_NAME, COMPANY_REGISTERED_ADDRESS } from '@/lib/legal/company'
import { GST_INCLUDED, liveCardTiers, SIGNATURE_ADDON, STARTER_PLAN } from '@/lib/public-pricing'
import { CONTACT_EMAIL, SITE_URL } from '@/lib/public-site'

export const LOGO_URL = `${SITE_URL}/logos/unite-group-nexus-logo.png`
export const SAME_AS = ['https://www.linkedin.com/company/unite-group-australia'] as const
const ORG_ID = `${SITE_URL}/#organization`

export function organizationJsonLd() {
  return {
    '@type': 'OnlineBusiness',
    '@id': ORG_ID,
    name: COMPANY_NAME,
    description: 'Online services for small businesses in Australia and New Zealand: living business cards, a monthly Starter plan, email signatures, short videos and websites. Any trade or niche.',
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
    knowsAbout: ['living business cards', 'email signatures', 'small-business marketing', 'short business videos'],
    sameAs: [...SAME_AS],
    areaServed: [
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

function serviceOffer(name: string, price: number, description: string, url: string) {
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
      description: GST_INCLUDED,
      availability: 'https://schema.org/InStock',
      url,
    },
  }
}

/** Starter and signatures are always offered. Card products stay gated on a live pay link. */
export function serviceOffersJsonLd() {
  return [
    serviceOffer(`${STARTER_PLAN.name} plan`, STARTER_PLAN.priceAud, STARTER_PLAN.line, `${SITE_URL}/pricing`),
    serviceOffer(SIGNATURE_ADDON.name, SIGNATURE_ADDON.priceAud, SIGNATURE_ADDON.line, `${SITE_URL}${SIGNATURE_ADDON.href}`),
  ]
}

export function faqPageJsonLd() {
  return {
    '@type': 'FAQPage',
    '@id': `${SITE_URL}/#faq`,
    mainEntity: publicFaqs().map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: { '@type': 'Answer', text: item.answer },
    })),
  }
}

export function entityJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@graph': [organizationJsonLd(), websiteJsonLd(), ...serviceOffersJsonLd(), faqPageJsonLd(), ...cardProductsJsonLd()],
  }
}
