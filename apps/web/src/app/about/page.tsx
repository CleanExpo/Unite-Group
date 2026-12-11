import type { Metadata } from 'next'

import { serializeJsonLd } from '@/app/grow/packages'
import { LegalSection as Section } from '@/public/legal/legal-document'
import { LegalPageShell } from '@/public/legal/legal-page-shell'
import { ABOUT_PARAGRAPHS, publicFaqs } from '@/lib/agent-surface/catalogue'
import { COMPANY_NAME, companyAbnLabel } from '@/lib/legal/company'
import { publicPageMetadata } from '@/lib/page-metadata'
import { CONTACT_EMAIL, SITE_URL } from '@/lib/public-site'

export const revalidate = 300

export const metadata: Metadata = publicPageMetadata({
  path: '/about',
  title: 'About Unite-Group Nexus | AI marketing in Brisbane',
  description:
    'Unite-Group Nexus Pty Ltd does AI marketing and video business cards for small businesses in Brisbane, Queensland, and online across Australia and New Zealand. ABN 95 691 477 844. No street address.',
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
      title="About Unite-Group Nexus"
      breadcrumb={[{ label: 'Unite-Group Nexus', href: '/' }, { label: 'About' }]}
      related={[
        { href: '/brisbane', label: 'Brisbane' },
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
