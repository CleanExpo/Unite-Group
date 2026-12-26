import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import PrivacyPolicyPage from '@/app/privacy-policy/page'
import TermsOfServicePage from '@/app/terms-of-service/page'
import { privacyPolicyMarkdown, termsOfServiceMarkdown } from '@/lib/agent-surface/legal-markdown'

// A request for text/markdown must carry the same words as the HTML page.
// Every paragraph and list item the HTML renders has to appear in the Markdown
// copy, after the tags, the Markdown marks and the typographic quotes are removed.

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

function plain(text: string): string {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_m, dec: string) => String.fromCodePoint(Number(dec)))
    .replace(/&([a-z]+);/gi, (m, name: string) => ENTITIES[name.toLowerCase()] ?? m)
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
}

function htmlBlocks(html: string): string[] {
  // The document body only: the page header, breadcrumb and footer are not policy text.
  const body = html.slice(html.indexOf('<h2'), html.indexOf('</main>'))
  const blocks: string[] = []
  for (const match of body.matchAll(/<(h2|h3|p|li|td|th|address)\b[^>]*>([\s\S]*?)<\/\1>/g)) {
    const text = plain(match[2].replace(/<br\s*\/?>/g, ' ').replace(/<[^>]+>/g, ''))
    if (text.length > 0) blocks.push(text)
  }
  return blocks
}

function markdownText(markdown: string): string {
  return plain(markdown.replace(/^#{1,6} /gm, '').replace(/^- /gm, '').replace(/\|/g, ' ').replace(/\n/g, ' '))
}

function missing(html: string, markdown: string): string[] {
  const copy = markdownText(markdown)
  return htmlBlocks(html).filter((block) => !copy.includes(block))
}

describe('legal pages: the Markdown copy carries the HTML wording', () => {
  it('privacy policy has every paragraph and list item of the HTML page', () => {
    const absent = missing(renderToStaticMarkup(<PrivacyPolicyPage />), privacyPolicyMarkdown())
    expect(absent).toEqual([])
  })

  it.each([
    ['privacy policy', <PrivacyPolicyPage key="p" />, privacyPolicyMarkdown],
    ['terms of service', <TermsOfServicePage key="t" />, termsOfServiceMarkdown],
  ] as const)('%s has the same last-updated date in both copies', (_name, page, markdown) => {
    const date = plain(renderToStaticMarkup(page).replace(/<[^>]+>/g, ' ')).match(/Last updated: (\d{1,2} \w+ \d{4})/)?.[1]
    expect(date).toBeDefined()
    expect(markdown()).toContain(`Last updated: ${date}.`)
  })

  it('terms of service has every paragraph and list item of the HTML page', () => {
    const absent = missing(renderToStaticMarkup(<TermsOfServicePage />), termsOfServiceMarkdown())
    expect(absent).toEqual([])
  })

  it('keeps the disclosures a reader could otherwise lose', () => {
    const privacy = markdownText(privacyPolicyMarkdown())
    const terms = markdownText(termsOfServiceMarkdown())
    expect(privacy).toContain('Mailtrap')
    expect(privacy).toMatch(/alert mailbox/)
    expect(terms).toContain('You should not rely on them as a substitute for professional advice')
    expect(terms).toContain('arising out of or in connection with: Your use of or inability to use the Application')
  })

  it('detects a dropped phrase (the check can fail)', () => {
    const html = '<main><h2>7. Disclaimers</h2><p>You should not rely on them as a substitute for professional advice.</p></main>'
    expect(missing(html, '## 7. Disclaimers\n\nSome other text.')).toHaveLength(1)
    expect(missing(html, '## 7. Disclaimers\n\nYou should not rely on them as a substitute for professional advice.')).toHaveLength(0)
  })
})
