import type { Metadata } from 'next'

import { formatAud, serializeJsonLd } from '@/app/grow/packages'
import { LegalSection as Section } from '@/public/legal/legal-document'
import { LegalPageShell } from '@/public/legal/legal-page-shell'
import { COMPANY_NAME, companyAbnLabel } from '@/lib/legal/company'
import { publicPageMetadata } from '@/lib/page-metadata'
import { GST_INCLUDED, STARTER_PLAN } from '@/lib/public-pricing'
import { CONTACT_EMAIL, SITE_URL } from '@/lib/public-site'

export const revalidate = 300

const PAGE = `${SITE_URL}/brisbane`

export const metadata: Metadata = publicPageMetadata({
  path: '/brisbane',
  title: 'AI marketing for Brisbane small businesses | Unite-Group Nexus',
  description:
    'Unite-Group Nexus does AI marketing and local growth for small businesses in Brisbane and Queensland. The Starter plan is published. No street address.',
})

const QUESTIONS = [
  {
    question: 'Where do you work?',
    answer:
      'Brisbane and the rest of Queensland, and online across Australia and New Zealand. There is no shop and no street address on this site.',
  },
  {
    question: 'What does the Starter plan cost?',
    answer: `${STARTER_PLAN.name} is ${formatAud(STARTER_PLAN.priceAud)} a month, ${GST_INCLUDED}. Asking about it opens an enquiry with that plan already chosen. This page takes no payment.`,
  },
  {
    question: 'Who is it for?',
    answer:
      'A small business in any trade that wants to be found and to follow up. It is not for a shop visit, a person on site, or any offer this site marks as Coming.',
  },
] as const

function jsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    url: PAGE,
    mainEntity: QUESTIONS.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: { '@type': 'Answer', text: item.answer },
    })),
  }
}

export default function BrisbanePage() {
  return (
    <LegalPageShell
      tone="site"
      eyebrow="Brisbane"
      title="AI marketing and local growth for Brisbane small businesses"
      breadcrumb={[{ label: 'Unite-Group Nexus', href: '/' }, { label: 'Brisbane' }]}
      related={[
        { href: '/about', label: 'About' },
        { href: '/pricing', label: 'Pricing' },
        { href: '/contact?plan=starter', label: 'Ask about Starter' },
      ]}
    >
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd()) }} />
      <Section title="What we do here">
        <p>
          {COMPANY_NAME} ({companyAbnLabel()}) is Unite-Group Nexus. For a Brisbane small business the work is AI
          marketing and local growth: a page people can find, a video business card, and a way to follow up. The same
          offers are open to any trade.
        </p>
        <p>
          The area is Brisbane and Queensland. The business also works online across Australia and New Zealand. No
          street address is published, and there is no shop to visit.
        </p>
        <p>
          The published way to start is the {STARTER_PLAN.name} plan at {formatAud(STARTER_PLAN.priceAud)} a month,{' '}
          {GST_INCLUDED}.{' '}
          <a href="/contact?plan=starter">Ask about Starter</a>. That opens an enquiry with the plan already chosen. It
          does not take a payment.
        </p>
      </Section>
      <Section title="Questions">
        {QUESTIONS.map((item) => (
          <div key={item.question}>
            <h3>{item.question}</h3>
            <p>{item.answer}</p>
          </div>
        ))}
      </Section>
    </LegalPageShell>
  )
}
