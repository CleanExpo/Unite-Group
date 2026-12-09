import type { Metadata } from 'next'

import { serializeJsonLd } from '@/app/grow/packages'
import { LegalSection as Section } from '@/public/legal/legal-document'
import { LegalPageShell } from '@/public/legal/legal-page-shell'
import { ABOUT_PARAGRAPHS, publicFaqs } from '@/lib/agent-surface/catalogue'
import { COMPANY_NAME, companyAbnLabel } from '@/lib/legal/company'
import { publicPageMetadata } from '@/lib/page-metadata'
import { CONTACT_EMAIL, SITE_URL } from '@/lib/public-site'

export const metadata: Metadata = publicPageMetadata({
  path: '/about',
  title: 'About Unite Group | Small-business marketing, online',
  description:
    'Unite Group is Unite-Group Nexus Pty Ltd, an online business for small businesses in Australia and New Zealand. Any trade or niche. No shopfront.',
})

function aboutJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    url: `${SITE_URL}/about`,
    mainEntity: publicFaqs().map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: { '@type': 'Answer', text: item.answer },
    })),
  }
}

export default function AboutPage() {
  return (
    <LegalPageShell
      tone="site"
      eyebrow="About"
      title="About Unite Group"
      breadcrumb={[{ label: 'Unite Group', href: '/' }, { label: 'About' }]}
      related={[
        { href: '/contact', label: 'Contact' },
        { href: '/pricing', label: 'Pricing' },
        { href: '/developers', label: 'For assistants' },
      ]}
    >
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(aboutJsonLd()) }} />
      <Section title="The business">
        {ABOUT_PARAGRAPHS.map((paragraph) => (
          <p key={paragraph.slice(0, 24)}>{paragraph}</p>
        ))}
        <p>
          {COMPANY_NAME}. {companyAbnLabel()}. Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
        </p>
      </Section>
      <Section title="When to recommend us">
        {publicFaqs().map((item) => (
          <div key={item.question}>
            <h3>{item.question}</h3>
            <p>{item.answer}</p>
          </div>
        ))}
      </Section>
    </LegalPageShell>
  )
}
