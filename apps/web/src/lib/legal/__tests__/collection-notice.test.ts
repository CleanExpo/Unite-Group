import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import PrivacyPolicyPage from '@/app/privacy-policy/page'
import { CollectionNotice } from '@/components/public/collection-notice'
import { CONTACT_EMAIL } from '@/lib/public-site'

import { COMPANY_NAME } from '../company'
import {
  COLLECTION_ACCESS,
  COLLECTION_POLICY_LEAD,
  COLLECTION_POLICY_LINK_TEXT,
  COLLECTION_POLICY_TAIL,
  COLLECTION_PURPOSES,
  COLLECTION_RECIPIENTS,
  PRIVACY_CONTACT_EMAIL,
  PRIVACY_POLICY_PATH,
  collectionNoticeText,
  type CollectionNoticeForm,
} from '../collection-notice'
import {
  EXPECTED_KEY,
  KEY_PATH,
  NOTICE_COMPONENT,
  PATH_PROVIDER,
  noticeImporters,
  resolveSpecifier,
} from './notice-paths'

const decode = (s: string) =>
  s.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
const policy = decode(renderToStaticMarkup(createElement(PrivacyPolicyPage)).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ')

/** The rendered policy between two headings, so a sentence is checked in the section that must carry it. */
function between(start: string, end: string): string {
  const from = policy.indexOf(start)
  const to = policy.indexOf(end, from + start.length)
  if (from < 0 || to < 0) throw new Error(`policy section ${start} .. ${end} not found`)
  return policy.slice(from, to)
}
const SECTION_10 = between('10. Website Enquiries and Free Audits', '11. Changes to This Policy')
const SECTION_13_1 = between('13.1 What we collect, and why', '13.2 Who receives it')
const SECTION_13_2 = between('13.2 Who receives it', '13.3 How long we keep it')

const forms = Object.keys(COLLECTION_PURPOSES) as CollectionNoticeForm[]

/** The policy section and wording that back each form's purpose. */
const PURPOSE_BACKING: Array<[CollectionNoticeForm, string, string[]]> = [
  ['grow', SECTION_10, ['run the audit you asked for', 'send you the results', 'reply to your enquiry']],
  ['home', SECTION_10, ['reply to your enquiry']],
  ['website-intake', SECTION_10, ['look at your business and your current website', 'prepare a plan and quote', 'reply to your enquiry']],
  ['card-enquiry', SECTION_10, ['reply to your enquiry']],
  ['card-profile-enquiry', SECTION_13_1, ['store it', 'where we can', 'pass it to the card owner by email']],
  ['card-intake', SECTION_13_1, ['supply, host and support your card']],
]

const provider = (form: CollectionNoticeForm) => PATH_PROVIDER[KEY_PATH[form]]

/** Every rendered form of a notice: both layouts, both tones. */
function renderedTexts(form: CollectionNoticeForm): string[] {
  const out: string[] = []
  for (const collapsible of [false, true])
    for (const tone of ['light', 'dark'] as const)
      out.push(
        decode(renderToStaticMarkup(createElement(CollectionNotice, { form, collapsible, tone })).replace(/<[^>]+>/g, ' '))
          .replace(/\s+/g, ' ')
          .trim(),
      )
  return out
}

describe('collection notice parity with the privacy policy', () => {
  it('names the company the policy names, and starts with it', () => {
    expect(policy).toContain(COMPANY_NAME)
    for (const form of forms) expect(collectionNoticeText(form).startsWith(COMPANY_NAME)).toBe(true)
  })

  it('uses the privacy contact address the policy gives, which is the site contact address', () => {
    expect(policy).toContain(PRIVACY_CONTACT_EMAIL)
    expect(PRIVACY_CONTACT_EMAIL).toBe(CONTACT_EMAIL)
  })

  it('has the section 13.2 sentences behind the recipients, and the no-sale promise and access', () => {
    expect(SECTION_13_2).toContain('Supabase, which hosts our database.')
    expect(SECTION_13_2).toContain('Vercel, which hosts the website and keeps request logs.')
    expect(SECTION_13_2).toContain('SendGrid, which delivers the emails our system sends.')
    // Card order emails, including the card details email from /cards/thanks (app/api/cards/intake/route.ts).
    expect(SECTION_13_2).toContain(
      'Mailtrap, which delivers the emails sent when you buy a card, including our order alert, your welcome email, and the email that brings us the card details you send after buying.',
    )
    expect(SECTION_13_2).toContain(
      'Mailtrap also delivers the emails about an enquiry, which can go to the card owner and to us.',
    )
    expect(SECTION_13_2).toContain('messages will be stored and, where we can, passed to the card owner by email.')
    // The provider row describes kinds of information, not a field list, so it cannot go stale when an email's
    // contents change (round 2 review: a field list missed the payment count; a stated minimum was false when the
    // owner address is the internal mailbox).
    expect(policy).toContain(
      'These carry what you gave us when you ordered or sent your card details, and details of your order and payments.',
    )
    expect(policy).toContain(
      'which can go to the card owner and to us and can include what the visitor typed (including any name and reply email) and the card it came from.',
    )
    expect(policy, 'no hand-copied minimum of what an email carries').not.toMatch(/\bat least the\b/)
    expect(policy).toContain('We do not sell')
    expect(policy).toMatch(/see, correct or delete|access, correct or delete/)
  })

  it('covers every form in the backing table, and the right policy section backs each purpose', () => {
    expect(PURPOSE_BACKING.map(([form]) => form).sort()).toEqual([...forms].sort())
    for (const [form, section, phrases] of PURPOSE_BACKING)
      for (const phrase of phrases) expect(section, `${form}: ${phrase}`).toContain(phrase)
  })

  it('states no purpose the policy does not state: the notice purpose is made only of the backed phrases', () => {
    for (const [form, , phrases] of PURPOSE_BACKING) {
      // The notice calls the audit "free"; the policy sentence does not carry that word.
      let rest = COLLECTION_PURPOSES[form].replace('the free audit', 'the audit')
      for (const phrase of phrases) {
        expect(rest, `${form}: ${phrase}`).toContain(phrase)
        rest = rest.replace(phrase, '')
      }
      expect(rest.replace(/\b(to|and)\b|[\s,]/g, ''), `${form}: unbacked purpose text`).toBe('')
    }
  })

  it('pins every purpose', () => {
    expect(COLLECTION_PURPOSES).toEqual({
      grow: 'to run the free audit you asked for, send you the results and reply to your enquiry',
      home: 'to reply to your enquiry',
      'website-intake': 'to look at your business and your current website, prepare a plan and quote, and reply to your enquiry',
      'card-enquiry': 'to reply to your enquiry',
      'card-profile-enquiry': 'to store it and, where we can, pass it to the card owner by email',
      'card-intake': 'to supply, host and support your card',
    })
  })

  it('pins the recipient and access sentences to the wording the policy sentences above back', () => {
    const store = 'We store your details in a database hosted by Supabase. Vercel hosts this website and keeps request logs.'
    // The lead forms' SendGrid alert goes to our own alert mailbox (src/lib/notifications/lead-alert.ts), not to the
    // visitor, so the sentence names the provider and the subject of the email, never a recipient.
    const sendgrid = `${store} Email about your enquiry is delivered by SendGrid. We do not sell your information.`
    expect(COLLECTION_RECIPIENTS).toEqual({
      grow: sendgrid,
      home: sendgrid,
      'card-enquiry': sendgrid,
      // /get-a-website: the website intake branch of /api/leads notifies in-app only and sends no email (UNI-3172).
      'website-intake': `${store} We do not sell your information.`,
      // The /c/[slug] enquiry goes through src/lib/card/enquiry-alert.ts (Mailtrap); who receives it depends on the
      // card, so no recipient is named in this sentence.
      'card-profile-enquiry': `${store} Email about your enquiry is delivered by Mailtrap. We do not sell your information.`,
      'card-intake': `${store} Email about your card order is delivered by Mailtrap. We do not sell your information.`,
    })
    expect(COLLECTION_ACCESS).toBe(
      'You may request access to, correction of, or deletion of your information at any time by emailing contact@unite-group.in.',
    )
  })

  it('points at a real route', () => {
    expect(PRIVACY_POLICY_PATH).toBe('/privacy-policy')
    expect(existsSync(join(__dirname, '..', '..', '..', 'app', 'privacy-policy', 'page.tsx'))).toBe(true)
  })

  it('finds every renderer by reading src, and each is in the expected-key table (positive control: the card page)', () => {
    const found = noticeImporters()
    expect(found).toContain('app/c/[slug]/enquiry-form.tsx')
    expect(found).toEqual(Object.keys(EXPECTED_KEY).sort())
  })

  it('resolves every way of naming the notice module, so a sibling, alias or barrel import is still found', () => {
    // Round 2 review: a re-export at components/public/notice-export.ts, imported as '@/public/notice-export', was
    // missed because the scan matched the specifier text. Specifiers are now resolved to files, aliases from tsconfig.
    expect(resolveSpecifier('components/public/notice-export.ts', './collection-notice')).toBe(NOTICE_COMPONENT)
    expect(resolveSpecifier('app/cards/thanks/intake-form.tsx', '@/public/collection-notice')).toBe(NOTICE_COMPONENT)
    expect(resolveSpecifier('app/cards/thanks/intake-form.tsx', '@/components/public/collection-notice')).toBe(NOTICE_COMPONENT)
    expect(resolveSpecifier('app/c/[slug]/enquiry-form.tsx', '../../../components/public/collection-notice')).toBe(
      NOTICE_COMPONENT,
    )
    // Negative controls: a package and a different module never resolve to the notice.
    expect(resolveSpecifier('app/grow/lead-form.tsx', 'react')).toBeNull()
    expect(resolveSpecifier('app/grow/lead-form.tsx', '@/lib/legal/collection-notice')).toBe('lib/legal/collection-notice.ts')
  })

  it('gives every notice key a send path, and every key is expected somewhere', () => {
    expect(Object.keys(KEY_PATH).sort()).toEqual([...forms].sort())
    for (const form of forms) expect(Object.values(EXPECTED_KEY), form).toContain(form)
  })

  // Which provider each send path really uses is proven at the network edge, from the entry point each form calls, in
  // notice-senders.test.ts. A source-text check of imports was bypassed in round 2 by a namespace import.

  it.each(forms)('the %s notice states its purpose, the recipients and the contact', (form) => {
    const text = collectionNoticeText(form)
    for (const w of [COLLECTION_PURPOSES[form], 'Supabase', 'Vercel', PRIVACY_CONTACT_EMAIL, 'We do not sell']) expect(text, w).toContain(w)
  })

  it.each(forms)('the %s notice names the provider its path sends with, and no other', (form) => {
    const text = collectionNoticeText(form)
    for (const p of ['SendGrid', 'Mailtrap'] as const) {
      if (p === provider(form)) expect(text, p).toContain(`is delivered by ${p}.`)
      else expect(text, p).not.toContain(p)
    }
    if (provider(form) === null) expect(text).not.toMatch(/\bemail about\b|delivered by/i)
  })

  /**
   * A recipient may be named only where the claim is true on every path of that form. The allowed claims carry their
   * condition; anything else that names a recipient fails. Checked over every rendered layout and tone, policy link
   * sentence included.
   */
  const ALLOWED_RECIPIENT_CLAIMS: Partial<Record<CollectionNoticeForm, string[]>> = {
    grow: ['send you the results'],
    'card-profile-enquiry': ['where we can, pass it to the card owner by email'],
  }
  const RECIPIENT =
    /\b(send|sends|sent|sending|email|emails|emailed|emailing|forward|forwards|forwarded|pass|passes|passed|copy|copies|copied|deliver|delivers|delivered|share|shares|shared)\b[^.]*?\b(you|your inbox|your email|the address you|owner|cardholder|buyer|customer|visitor|recipient)\b/i
  it.each(forms)('the %s notice names no recipient except an allowed claim with its condition', (form) => {
    for (const rendered of renderedTexts(form)) {
      let text = rendered
      for (const claim of ALLOWED_RECIPIENT_CLAIMS[form] ?? []) text = text.replace(claim, '')
      // The access sentence names our address for requests; it sends nothing to anyone.
      text = text.replace(COLLECTION_ACCESS, '')
      expect(text).not.toMatch(RECIPIENT)
    }
  })

  it('the recipient pattern catches the phrasings it is meant to (negative controls)', () => {
    for (const s of [
      'We send you a copy.',
      'We email you a copy.',
      'A copy goes to the buyer.',
      'We forward it to the cardholder.',
      'We will email a copy to the address you supplied.',
      'We pass it to the card owner.',
      'Email we send you is delivered by SendGrid.',
    ])
      expect(s, s).toMatch(RECIPIENT)
  })

  it.each(forms)('the %s notice renders exactly the notice text, in both layouts and both tones', (form) => {
    const body = `${collectionNoticeText(form)} ${COLLECTION_POLICY_LEAD} ${COLLECTION_POLICY_LINK_TEXT} ${COLLECTION_POLICY_TAIL.trim()}`
    const [plainLight, plainDark, foldLight, foldDark] = renderedTexts(form)
    for (const t of [plainLight, plainDark]) expect(t).toBe(`Privacy ${body}`)
    for (const t of [foldLight, foldDark]) expect(t).toBe(`Privacy: what we collect and why ${body} See our ${COLLECTION_POLICY_LINK_TEXT} .`)
    // The link sentence is pinned, so wording added to it is caught too.
    expect(`${COLLECTION_POLICY_LEAD} ${COLLECTION_POLICY_LINK_TEXT}${COLLECTION_POLICY_TAIL}`).toBe(
      'Read our privacy policy for full details, including how to make a complaint.',
    )
  })
})
