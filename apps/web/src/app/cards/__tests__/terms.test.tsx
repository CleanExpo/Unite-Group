import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

import CardTermsPage, { metadata } from '../terms/page'

const SOURCE = readFileSync(join(__dirname, 'fixtures', 'card-order-terms-source.md'), 'utf8')

const decode = (s: string) =>
  s.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')

const page = () => renderToStaticMarkup(createElement(CardTermsPage))

/** The text of every block in the terms article, in order, as a reader sees it. */
const blocks = (html: string) => {
  const article = /<article[^>]*>([\s\S]*)<\/article>/.exec(html)?.[1] ?? ''
  return [...article.matchAll(/<(h1|h2|p|li)[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => decode(m[2].replace(/<[^>]+>/g, '')))
}

const PRIVACY_LINE = 'Read our privacy policy for the full detail.'

/**
 * The staff-card add-on sentence (25/10/2026, reworded to staff cards with no limit by Phill 02/11/2026, UNI-3146). NOT in the approved source: it is a declared addition,
 * pending Phill's lawyer read, placed as the fourth item under Business Pack, with the control sentence after it.
 */
const EXTRA_BUSINESS_LINE =
  'You can add staff cards to a Business Pack order, at AUD 199 each (GST included), with no limit. Each staff card is for one staff member and includes 3 rounds. A new staff member needs a new staff card. They are paid as a separate payment.'
const STAFF_CONTROL_LINE =
  'The Business Pack buyer holds the main account and controls the business details shown on every staff card. A staff member can change only their own name, photo and mobile. Staff cards cannot be transferred to another person, and the main account holder can deactivate a staff card.'
const MADE_FOR_YOU_SOURCE_LAST = '3. Your own card web page with that film, your business name and your contact details.'
const MADE_FOR_YOU_LAST = MADE_FOR_YOU_SOURCE_LAST

/** UNI-3146: the tier names Phill set on 02/11/2026 differ from the approved source. Declared deviations, pending the lawyer read. */
const TIER_NAME_DEVIATIONS: Record<string, string> = {
  '**Ready-made, AUD 249 (GST included)**': '**Starter pack, AUD 249 (GST included)**',
  '**Made for you, AUD 449 (GST included)**': '**Business Pack, AUD 449 (GST included)**',
  '2. Ready-made includes 3 rounds. Made for you includes 10 rounds.': '2. Starter pack includes 3 rounds. Business Pack includes 10 rounds.',
}

/**
 * UNI-3017: declared deviations from the approved source. Card enquiry forms are not switched on, so the approved
 * "emailed to you" sentence was untrue. Pending a lawyer read.
 */
const ENQUIRY_SOURCE_LINE =
  '2. People who view your card can send you an enquiry or feedback. Unite-Group Nexus Pty Ltd stores it and emails it to you. Our staff who look after the database can see it.'
const ENQUIRY_TRUE_LINE =
  '2. Enquiry forms on cards are not switched on yet. When they are, messages sent through a card will be stored in the Unite-Group database and passed to the card owner. Our database administrators can technically read them.'

const RETENTION_SOURCE_LINE =
  '6. We keep order and enquiry records while your card is hosted and for 12 months after, then delete them, except records we must keep by law (such as tax records).'
const RETENTION_TRUE_LINE =
  '6. We keep order and enquiry records only as long as we need them to supply your card and respond to you, and we delete them when you ask us to, except records we must keep by law (such as tax records).'

/** 3.4: no automatic tax invoice email exists, so the page says "on request". Declared deviation. */
const INVOICE_SOURCE_LINE =
  '4. Your order starts when your payment clears. Unite-Group Nexus Pty Ltd emails you a tax invoice when you pay.'
const INVOICE_TRUE_LINE = '4. Your order starts when your payment clears. We send a tax invoice on request.'

/**
 * UNI-3855: Phill, 10/12/2026: the card is sold by CARSI Pty Ltd, which takes the payment. Declared deviations in 1.2
 * and 13.4 only; every other sentence stays as approved.
 */
const SELLER_DEVIATIONS: Record<string, string> = {
  '2. Payment is processed by our related company, CARSI Pty Ltd. That name appears on the checkout page and on your bank statement. Unite-Group Nexus Pty Ltd is responsible for your order and any refund.':
    '2. Unite-Group Business Card is sold by CARSI Pty Ltd, which takes your payment. That name appears on the checkout page and on your bank statement. Unite-Group Nexus Pty Ltd is responsible for your order and any refund.',
  '4. Our related company CARSI Pty Ltd handles your payment and sees your payment details. We do not sell your personal information.':
    '4. Unite-Group Business Card is sold by CARSI Pty Ltd, which handles your payment and sees your payment details. We do not sell your personal information.',
}

/** An independent reading of the approved source: drop the draft header line and the draft note, strip markers. */
const expectedBlocks = (abn: string) =>
  SOURCE.split('\n')
    .slice(1) // line 1 is the DRAFT header line
    .filter((l) => l.trim() !== '' && !l.startsWith('Draft dated 25 October 2026.'))
    .map((l) => TIER_NAME_DEVIATIONS[l] ?? l)
    .map((l) => SELLER_DEVIATIONS[l] ?? l)
    .map((l) => (l === ENQUIRY_SOURCE_LINE ? ENQUIRY_TRUE_LINE : l === RETENTION_SOURCE_LINE ? RETENTION_TRUE_LINE : l === INVOICE_SOURCE_LINE ? INVOICE_TRUE_LINE : l))
    .flatMap((l) => (l.startsWith('6. We keep order and enquiry records') ? [l, PRIVACY_LINE] : [l]))
    .flatMap((l) => (l === MADE_FOR_YOU_LAST ? [l, EXTRA_BUSINESS_LINE, STAFF_CONTROL_LINE] : [l]))
    .map((l) => (l === PRIVACY_LINE || l === EXTRA_BUSINESS_LINE || l === STAFF_CONTROL_LINE ? l : /^#{1,2} /.test(l) ? l.replace(/^#{1,2} /, '') : l.replace(/^\d+\. /, '').replace(/^\*\*(.*)\*\*$/, '$1')))
    .map((l) => l.replace('(ABN 95 691 477 844)', `(${abn})`))

afterEach(() => vi.unstubAllEnvs())

describe('/cards/terms', () => {
  it('renders the approved text word for word, in order, with the verified ABN when COMPANY_ABN is unset', () => {
    vi.stubEnv('COMPANY_ABN', '')
    expect(blocks(page())).toEqual(expectedBlocks('ABN 95 691 477 844'))
  })

  it('adds the staff-card sentences once, as the last Business Pack items, before the supply line', () => {
    vi.stubEnv('COMPANY_ABN', '')
    const text = blocks(page())
    const at = text.indexOf(EXTRA_BUSINESS_LINE)
    expect(text.filter((t) => t === EXTRA_BUSINESS_LINE)).toHaveLength(1)
    expect(text[at - 1]).toBe(MADE_FOR_YOU_LAST.replace(/^3\. /, ''))
    expect(text[at + 1]).toBe(STAFF_CONTROL_LINE)
    expect(text[at + 2]).toBe('We supply only what this section lists. Anything else is quoted separately before we start.')
  })

  it('shows the real ABN through companyAbnLabel() once it is set', () => {
    vi.stubEnv('COMPANY_ABN', '51 824 753 556')
    expect(blocks(page())).toEqual(expectedBlocks('ABN 51 824 753 556'))
    expect(decode(page())).toContain('Unite-Group Nexus Pty Ltd (ABN 51 824 753 556)')
  })

  it('carries the key clauses in the exact source wording', () => {
    vi.stubEnv('COMPANY_ABN', '')
    const text = blocks(page())
    for (const clause of [
      'After we send your first preview, we do not give refunds for change of mind.',
      'Cancel by email before we send your first preview and we refund you in full.',
      'Nothing in this section limits your rights under the Australian Consumer Law (section 12).',
      'Our services come with guarantees that cannot be excluded under the Australian Consumer Law.',
      'Nothing in these terms excludes, restricts or changes those rights or any other right that cannot lawfully be excluded. If anything here conflicts with that law, the law wins.',
      'We host your card for 12 months from the day it goes live. There is no monthly fee.',
      'We email you at least 30 days before hosting ends with the renewal price. Hosting does not renew unless you choose to pay.',
      'Your card is supplied by Unite-Group Nexus Pty Ltd (ABN 95 691 477 844) ("we", "us").',
    ]) {
      expect(text, clause).toContain(clause)
    }
  })

  it('has a single h1, fourteen numbered sections and the section 12 heading the refund clause points to', () => {
    const html = page()
    expect(html.match(/<h1/g)).toHaveLength(1)
    // Count inside the terms article: the site footer (fcf5d42a) carries its own h2 for the call to action.
    const article = /<article[^>]*>([\s\S]*)<\/article>/.exec(html)?.[1] ?? ''
    const h2 = [...article.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)].map((m) => decode(m[1]))
    expect(h2).toHaveLength(14)
    expect(h2[11]).toBe('12. Your rights under the Australian Consumer Law')
  })

  it('links the privacy policy from section 13 and nowhere else in the article', () => {
    const html = page()
    const article = /<article[^>]*>([\s\S]*)<\/article>/.exec(html)?.[1] ?? ''
    const s13 = article.slice(article.indexOf('13. Privacy'), article.indexOf('14. General'))
    expect(s13).toContain('<a href="/privacy-policy"')
    expect(article.match(/href="\/privacy-policy"/g)).toHaveLength(1)
  })

  it('leaves out the draft header line and every internal placeholder', () => {
    const html = decode(page())
    for (const banned of ['DRAFT', 'not legal advice', 'PHILL', 'Approved by Phill', '[', 'lawyer']) {
      expect(html, banned).not.toContain(banned)
    }
  })

  it('is plain: no Tailwind utility classes, no emoji, indexable with its own canonical', () => {
    const html = page()
    expect(html).not.toMatch(/class="[^"]*\b(?:flex|grid|text-|bg-|px-|py-|mt-|mb-|rounded)/)
    expect(html).not.toMatch(/\p{Extended_Pictographic}/u)
    expect(metadata.alternates?.canonical).toBe('https://unite-group.in/cards/terms')
    expect(metadata.robots).toEqual({ index: true, follow: true })
  })
})
