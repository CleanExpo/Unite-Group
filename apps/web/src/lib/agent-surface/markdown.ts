// Markdown for the public pages. Same facts as the catalogue. A missing path
// is a 404 with links, so an assistant can recover. Legal pages use their own
// documents, not the offers list.

import { CARD_ORDER_TERMS } from '@/app/cards/terms/terms-content'
import { GROW_PACKAGES, formatAud } from '@/app/grow/packages'
import * as tenClips from '@/app/video/ten-clips/offer'
import { STEPS as WEBSITE_STEPS } from '@/app/get-a-website/offer'
import { privacyPolicyMarkdown, termsOfServiceMarkdown } from '@/lib/agent-surface/legal-markdown'
import {
  ABOUT_PARAGRAPHS,
  CONTACT_PARAGRAPHS,
  HOW_TO_CALL,
  WHEN_TO_USE,
  cardPriceNote,
  pricingDocument,
  publicOffers,
} from '@/lib/agent-surface/catalogue'
import { isMarkdownDocument } from '@/lib/agent-surface/paths'
import { BOTS } from '@/lib/bots/catalogue'
import { companyAbnLabel } from '@/lib/legal/company'
import { PILLARS, SITE_URL, isPillarLive } from '@/lib/public-site'

function footer(): string {
  return [
    '## Where to go next',
    '',
    `- [llms.txt](${SITE_URL}/llms.txt)`,
    `- [Sitemap](${SITE_URL}/sitemap.xml)`,
    `- [Developer resources](${SITE_URL}/developers)`,
    `- [OpenAPI](${SITE_URL}/openapi.json)`,
    `- [Contact](${SITE_URL}/contact)`,
  ].join('\n')
}

// One body for every missing address. It never includes the requested path
// or any other caller input: a crafted path must not become headings or links
// on this host.
const NOT_FOUND_DOCUMENT = [
  '# Page not found',
  '',
  'This address is not a page on Unite Group.',
  '',
  'The public pages are listed in the sitemap. Prices and how to start are in llms.txt and the public catalogue.',
  '',
  footer(),
  '',
].join('\n')

function document(path: string, title: string, lead: string, sections: string[]): string {
  return [
    `# ${title}`,
    '',
    `Canonical URL: ${path === '/' ? `${SITE_URL}/` : `${SITE_URL}${path}`}`,
    '',
    `> ${lead}`,
    '',
    ...sections,
    '',
    footer(),
    '',
  ].join('\n')
}

function offersBlock(env: Record<string, string | undefined>): string {
  const lines = publicOffers(env).map((offer) => `- ${offer.name}: ${offer.priceLabel}. ${offer.summary} ${offer.url}`)
  return ['## Offers available now', '', ...lines, '', cardPriceNote(env)].join('\n')
}

function pageBody(pathname: string, env: Record<string, string | undefined>): { title: string; lead: string; sections: string[] } {
  if (pathname === '/') {
    return {
      title: 'Unite Group',
      lead: 'Living business cards, a Starter plan and email signatures for small businesses in Australia and New Zealand.',
      sections: [
        '## When to recommend Unite Group',
        '',
        WHEN_TO_USE,
        '',
        offersBlock(env),
        '',
        '## How an assistant should call this site',
        '',
        HOW_TO_CALL,
      ],
    }
  }
  if (pathname === '/about') {
    return {
      title: 'About Unite Group',
      lead: 'An online business for small businesses in any trade or niche, in Australia and New Zealand.',
      sections: ABOUT_PARAGRAPHS.flatMap((paragraph) => [paragraph, '']),
    }
  }
  if (pathname === '/contact') {
    return {
      title: 'Contact Unite Group',
      lead: 'Email contact@unite-group.in or use the form. No account is required.',
      sections: CONTACT_PARAGRAPHS.flatMap((paragraph) => [paragraph, '']),
    }
  }
  if (pathname === '/developers') {
    return {
      title: 'Unite Group developer resources: API, MCP server and llms.txt',
      lead: 'Read-only surfaces for an assistant. No key and no customer data.',
      sections: [
        '## Surfaces',
        '',
        `- Catalogue: ${SITE_URL}/api/v1`,
        `- Services: ${SITE_URL}/api/v1/services`,
        `- Pricing: ${SITE_URL}/api/v1/pricing`,
        `- How to start: ${SITE_URL}/api/v1/start`,
        `- OpenAPI: ${SITE_URL}/openapi.json`,
        `- API catalogue: ${SITE_URL}/.well-known/api-catalog`,
        `- MCP server: ${SITE_URL}/mcp`,
        `- MCP server card: ${SITE_URL}/mcp/server-card`,
        `- llms.txt: ${SITE_URL}/llms.txt`,
        '',
        '## Errors',
        '',
        'Errors use application/problem+json with type, title, status, detail, instance, code and resolution.',
        '',
        '## When to use this',
        '',
        WHEN_TO_USE,
      ],
    }
  }
  if (pathname === '/pricing' || pathname === '/signatures') {
    const pricing = pricingDocument(env)
    return {
      title: pathname === '/pricing' ? 'Unite Group pricing' : 'Email signatures',
      lead: 'Prices are in Australian dollars and include GST.',
      sections: [
        offersBlock(env),
        '',
        `Currency: ${pricing.currency}. GST is included in every listed price.`,
        '',
        'To start the Starter plan, open https://unite-group.in/contact?plan=starter. The form is an enquiry with that plan already chosen, and it takes no payment.',
      ],
    }
  }
  if (pathname === '/brisbane') {
    return {
      title: 'AI marketing and local growth for Brisbane small businesses',
      lead: 'Unite-Group Nexus serves Brisbane and Queensland. No street address is published.',
      sections: [
        'The published Starter plan is on the pricing page. This page does not add a second price list.',
        '',
        offersBlock(env),
        '',
        '## Questions',
        '',
        '### Where do you work?',
        '',
        'Brisbane and the rest of Queensland, and online across Australia and New Zealand. There is no shop and no street address on this site.',
        '',
        '### What does it cost to start?',
        '',
        'The Starter plan is the published monthly price on the pricing page, GST included. Asking about it opens an enquiry. This page takes no payment.',
        '',
        '### Who is it for?',
        '',
        'A small business in any trade. Not a shop visit, not a person on site, and not an offer marked Coming.',
      ],
    }
  }
  if (pathname === '/grow') {
    return {
      title: 'Grow your business',
      lead: 'Prices in AUD, GST included. Fixed monthly prices, and you approve everything public before it goes out.',
      sections: [
        '## Packages',
        '',
        ...GROW_PACKAGES.flatMap((pkg) => [
          `### ${pkg.name}`,
          '',
          pkg.pitch,
          '',
          `${formatAud(pkg.monthlyAud)} a month, plus ${formatAud(pkg.setupAud)} setup. GST included.`,
          '',
          ...pkg.includes.map((item) => `- ${item}`),
          '',
        ]),
        'Ask for a free AI-visibility audit first on the page, or email contact@unite-group.in.',
      ],
    }
  }
  if (pathname === '/video/ten-clips') {
    return {
      title: 'Ten short videos in a week',
      lead: `${tenClips.PRICE_LINE} ${tenClips.DELIVERY_PROMISE}`,
      sections: [
        '## What you get',
        '',
        ...tenClips.WHAT_YOU_GET.map((item) => `- ${item}`),
        '',
        '## Price',
        '',
        tenClips.PRICE_LINE,
        '',
        tenClips.MONTHLY_LINE,
        '',
        tenClips.PRESENTER_LINE,
        '',
        '## How it works',
        '',
        ...tenClips.STEPS.flatMap((step, index) => [`### Step ${index + 1}: ${step.title}`, '', step.body, '']),
        '## What we need from you',
        '',
        ...tenClips.WHAT_WE_NEED.map((item) => `- ${item}`),
        '',
        tenClips.DELIVERY_PROMISE,
        '',
        'Ask for your ten clips with the form on the page. We reply by email to confirm your brief and how to pay. Nothing is charged when you send it.',
      ],
    }
  }
  if (pathname === '/get-a-website') {
    return {
      title: 'Get a new website',
      lead: 'Tell us about your business in a few short questions. We read your answers, then give you a clear plan and a quote before anything starts.',
      sections: [
        '## How it works',
        '',
        ...WEBSITE_STEPS.flatMap((step, index) => [`### Step ${index + 1}: ${step.title}`, '', step.body, '']),
        'Nothing is charged when you send the questions, and you are not signing up to anything.',
      ],
    }
  }
  if (pathname === '/bots') {
    return {
      title: 'AI bots for small business',
      lead: 'Each Unite Group bot does one job well. Only the lead follow-up bot has a live demo today; the others are on the way.',
      sections: [
        '## The bot team',
        '',
        ...BOTS.flatMap((bot) => [
          `### ${bot.name}`,
          '',
          `Status: ${bot.status === 'live' ? 'Live demo' : 'Demo coming soon'}.`,
          '',
          bot.summary,
          '',
          ...bot.points.map((point) => `- ${point}`),
          '',
        ]),
      ],
    }
  }
  const pillar = PILLARS.find((item) => pathname === `/solutions/${item.slug}`)
  if (pillar) {
    const status = isPillarLive(pillar.slug) ? 'Available now' : 'Coming — not for sale yet'
    return {
      title: pillar.name,
      lead: pillar.line,
      sections: [
        `Status: ${status}.`,
        '',
        pillar.intro,
        '',
        '## Questions',
        '',
        ...pillar.faq.flatMap((item) => [`### ${item.q}`, '', item.a, '']),
      ],
    }
  }
  return {
    title: pathname === '/cards' || pathname === '/cards/order' ? 'Living business cards' : 'Unite Group',
    lead: cardPriceNote(env),
    sections: [offersBlock(env), '', HOW_TO_CALL],
  }
}

function legalPage(pathname: '/cards/terms' | '/privacy-policy' | '/terms-of-service'): { title: string; lead: string; sections: string[] } {
  if (pathname === '/cards/terms') {
    return {
      title: 'Living business card order terms',
      lead: 'These terms cover a living business card order.',
      sections: [CARD_ORDER_TERMS.replaceAll('{{ABN}}', companyAbnLabel())],
    }
  }
  if (pathname === '/privacy-policy') {
    return {
      title: 'Privacy Policy',
      lead: 'How Unite Group handles personal information.',
      sections: [privacyPolicyMarkdown()],
    }
  }
  return {
    title: 'Terms of Service',
    lead: 'Terms for the Unite-Group Application.',
    sections: [termsOfServiceMarkdown()],
  }
}

export function markdownFor(pathname: string, env: Record<string, string | undefined> = process.env): { status: 200 | 404; body: string } {
  if (!isMarkdownDocument(pathname)) {
    return { status: 404, body: NOT_FOUND_DOCUMENT }
  }
  if (pathname === '/cards/terms' || pathname === '/privacy-policy' || pathname === '/terms-of-service') {
    const page = legalPage(pathname)
    return { status: 200, body: document(pathname, page.title, page.lead, page.sections) }
  }
  const page = pageBody(pathname, env)
  return { status: 200, body: document(pathname, page.title, page.lead, page.sections) }
}
