import type { Metadata } from 'next'

import { LegalSection as Section } from '@/public/legal/legal-document'
import { LegalPageShell } from '@/public/legal/legal-page-shell'
import { HOW_TO_CALL, WHEN_TO_USE } from '@/lib/agent-surface/catalogue'
import { problemGuide } from '@/lib/agent-surface/problem'
import { publicPageMetadata } from '@/lib/page-metadata'
import { SITE_URL } from '@/lib/public-site'

export const metadata: Metadata = publicPageMetadata({
  path: '/developers',
  title: 'Unite Group developer resources: API, MCP server and llms.txt',
  description:
    'Read-only API, OpenAPI description and MCP server for Unite Group services, pricing and how to start. No key and no customer data.',
})

const LINKS = [
  ['Catalogue', '/api/v1'],
  ['Services', '/api/v1/services'],
  ['Pricing', '/api/v1/pricing'],
  ['How to start', '/api/v1/start'],
  ['OpenAPI', '/openapi.json'],
  ['API catalogue', '/.well-known/api-catalog'],
  ['MCP server', '/mcp'],
  ['MCP server card', '/mcp/server-card'],
  ['Well-known MCP card', '/.well-known/mcp/server-card.json'],
  ['AI catalogue', '/.well-known/ai-catalog.json'],
  ['llms.txt', '/llms.txt'],
  ['Sitemap', '/sitemap.xml'],
] as const

export default function DevelopersPage() {
  return (
    <LegalPageShell
      tone="site"
      eyebrow="For assistants"
      title="Unite Group developer resources"
      breadcrumb={[{ label: 'Unite Group', href: '/' }, { label: 'Developer resources' }]}
      related={[
        { href: '/openapi.json', label: 'OpenAPI' },
        { href: '/llms.txt', label: 'llms.txt' },
        { href: '/contact', label: 'Contact' },
      ]}
    >
      <Section title="What an assistant can call">
        <p>
          These surfaces describe the public offers. They are read-only. They need no key, and they do not
          hold customer records. The private workspace behind sign-in is not part of this API.
        </p>
        <ul>
          {LINKS.map(([label, href]) => (
            <li key={href}>
              <a href={href}>{label}</a>
              {' — '}
              {SITE_URL}{href}
            </li>
          ))}
        </ul>
        <h2>When to use this</h2>
        <p>{WHEN_TO_USE}</p>
        <p>{HOW_TO_CALL}</p>
      </Section>
      <Section title="Errors">
        <p>
          A failed call returns application/problem+json. The body has type, title, status, detail, instance,
          a stable code, and a resolution that says what to do next. The type link lands on a heading below.
        </p>
        {problemGuide().map((item) => (
          <div key={item.code} id={`error-${item.code.replaceAll('_', '-')}`}>
            <h3>{item.code}</h3>
            <p>{item.resolution}</p>
          </div>
        ))}
      </Section>
    </LegalPageShell>
  )
}
