import type { Metadata } from 'next'

import { ContactForm, STARTER_INTEREST } from '@/public/contact-form'
import { LegalSection as Section } from '@/public/legal/legal-document'
import { LegalPageShell } from '@/public/legal/legal-page-shell'
import { CONTACT_PARAGRAPHS } from '@/lib/agent-surface/catalogue'
import { publicPageMetadata } from '@/lib/page-metadata'
import { CONTACT_EMAIL } from '@/lib/public-site'

export const metadata: Metadata = publicPageMetadata({
  path: '/contact',
  title: 'Contact Unite Group',
  description:
    'Email contact@unite-group.in or send the form. No account. Australia and New Zealand, online only.',
})

export default async function ContactPage({
  searchParams,
}: {
  searchParams?: Promise<{ plan?: string | string[] }>
} = {}) {
  const params = searchParams ? await searchParams : {}
  const plan = Array.isArray(params.plan) ? params.plan[0] : params.plan
  const starter = plan === 'starter'
  return (
    <LegalPageShell
      tone="site"
      eyebrow="Contact"
      title="Contact Unite Group"
      breadcrumb={[{ label: 'Unite Group', href: '/' }, { label: 'Contact' }]}
      related={[
        { href: '/about', label: 'About' },
        { href: '/pricing', label: 'Pricing' },
        { href: '/cards/order', label: 'Order a card' },
      ]}
    >
      <Section title="How to reach us">
        {CONTACT_PARAGRAPHS.map((paragraph) => (
          <p key={paragraph.slice(0, 24)}>{paragraph}</p>
        ))}
        <p>
          Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
        </p>
      </Section>
      <Section title="Send a message">
        <ContactForm referralSource="contact" defaultInterest={starter ? STARTER_INTEREST : ''} />
      </Section>
    </LegalPageShell>
  )
}
