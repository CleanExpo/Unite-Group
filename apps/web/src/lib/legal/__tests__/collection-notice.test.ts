import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { INTAKE_SOURCE } from '@/app/get-a-website/offer'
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

const decode = (s: string) =>
  s.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
const policy = decode(renderToStaticMarkup(createElement(PrivacyPolicyPage)).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ')

const forms = Object.keys(COLLECTION_PURPOSES) as CollectionNoticeForm[]

const SRC = join(__dirname, '..', '..', '..')
const source = (path: string) => readFileSync(join(SRC, path), 'utf8')

/** The policy wording that backs each form's purpose (sections 10 and 13.1). */
const PURPOSE_BACKING: Array<[CollectionNoticeForm, string[]]> = [
  ['grow', ['run the audit you asked for', 'send you the results', 'reply to your enquiry']],
  ['home', ['reply to your enquiry']],
  ['website-intake', ['reply to your enquiry']],
  ['card-enquiry', ['reply to your enquiry']],
  ['card-profile-enquiry', ['store it', 'when the card lists an email address', 'pass it to the card owner']],
  ['card-intake', ['supply, host and support your card']],
]

describe('collection notice parity with the privacy policy', () => {
  it('names the company the policy names, and starts with it', () => {
    expect(policy).toContain(COMPANY_NAME)
    for (const form of forms) expect(collectionNoticeText(form).startsWith(COMPANY_NAME)).toBe(true)
  })

  it('uses the privacy contact address the policy gives, which is the site contact address', () => {
    expect(policy).toContain(PRIVACY_CONTACT_EMAIL)
    expect(PRIVACY_CONTACT_EMAIL).toBe(CONTACT_EMAIL)
  })

  it('has the policy sentences behind the recipients, the no-sale promise and access', () => {
    expect(policy).toContain('Supabase, which hosts our database.')
    expect(policy).toContain('Vercel, which hosts the website and keeps request logs.')
    expect(policy).toContain('SendGrid, which delivers the emails our system sends.')
    expect(policy).toContain('Mailtrap, which delivers the emails sent when you buy a card')
    expect(policy).toContain('Mailtrap also delivers the email that passes an enquiry to the card owner')
    // The card intake form's own email (app/api/cards/intake/route.ts), separate from the order alert and welcome email.
    // Section 13.2 itself, not only the provider table.
    expect(policy).toContain(
      'Mailtrap, which delivers the emails sent when you buy a card: our order alert, your welcome email, and the email that brings us the card details you send after buying.',
    )
    expect(policy).toContain(
      'the card details you send after buying (your name, business name, email address, the contact details for your card, a logo link, your brief and where we met)',
    )
    expect(policy).toContain('We do not sell')
    expect(policy).toMatch(/see, correct or delete|access, correct or delete/)
  })

  it('covers every form in the backing table, and the policy backs each purpose', () => {
    expect(PURPOSE_BACKING.map(([form]) => form).sort()).toEqual([...forms].sort())
    for (const [form, phrases] of PURPOSE_BACKING)
      for (const phrase of phrases) expect(policy, `${form}: ${phrase}`).toContain(phrase)
  })

  it('states no purpose the policy does not state: the notice purpose is made only of the backed phrases', () => {
    for (const [form, phrases] of PURPOSE_BACKING) {
      // The notice calls the audit "free"; the policy sentence does not carry that word.
      let rest = COLLECTION_PURPOSES[form].replace('the free audit', 'the audit')
      for (const phrase of phrases) {
        expect(rest, `${form}: ${phrase}`).toContain(phrase)
        rest = rest.replace(phrase, '')
      }
      expect(rest.replace(/\b(to|and)\b|[\s,]/g, ''), `${form}: unbacked purpose text`).toBe('')
    }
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
      // The /c/[slug] enquiry goes through src/lib/card/enquiry-alert.ts (Mailtrap): to the owner only when the card
      // has a usable owner address, and always to our internal alert mailbox. So no recipient is named here either.
      'card-profile-enquiry': `${store} Email about your enquiry is delivered by Mailtrap. We do not sell your information.`,
      // UNI-3179: card order and intake emails are sent through Mailtrap, not SendGrid.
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

  /**
   * Where each notice key's forms send their details, and the provider that emails them (null: no email). UNI-3179.
   * A key names a send path, so every form that renders it must post to that path. Each path is checked against the
   * code below; the behaviour of the website intake branch (in-app notification, no email) is tested in
   * src/app/api/leads/__tests__/route.test.ts.
   */
  type SendPath = 'leads' | 'leads-website-intake' | 'card-page-action' | 'cards-intake'
  const KEY_PATH: Record<CollectionNoticeForm, SendPath> = {
    grow: 'leads',
    home: 'leads',
    'website-intake': 'leads-website-intake',
    'card-enquiry': 'leads',
    'card-profile-enquiry': 'card-page-action',
    'card-intake': 'cards-intake',
  }
  const PATH_PROVIDER: Record<SendPath, 'SendGrid' | 'Mailtrap' | null> = {
    leads: 'SendGrid',
    'leads-website-intake': null,
    'card-page-action': 'Mailtrap',
    'cards-intake': 'Mailtrap',
  }
  /** What a renderer's own file must contain to reach each path. */
  const PATH_MARKER: Record<SendPath, string> = {
    leads: "fetch('/api/leads'",
    'leads-website-intake': "fetch('/api/leads'",
    'card-page-action': "from './actions'",
    'cards-intake': "fetch('/api/cards/intake'",
  }
  const provider = (form: CollectionNoticeForm) => PATH_PROVIDER[KEY_PATH[form]]

  /** Every file under src that renders a collection notice, found by reading the tree, never listed by hand. */
  function renderers(dir = SRC): Array<{ file: string; form: string }> {
    const found: Array<{ file: string; form: string }> = []
    for (const name of readdirSync(dir)) {
      const full = join(dir, name)
      if (statSync(full).isDirectory()) {
        if (name !== '__tests__' && name !== 'node_modules') found.push(...renderers(full))
      } else if (/\.tsx?$/.test(name)) {
        for (const m of readFileSync(full, 'utf8').matchAll(/<CollectionNotice\b[^>]*?\bform=(?:"([^"]*)"|\{([^}]*)\})/g))
          found.push({ file: full.slice(SRC.length + 1), form: m[1] ?? `{${m[2]}}` })
      }
    }
    return found
  }
  const RENDERERS = renderers()

  it('finds the renderers (positive control: the scan sees the known card page form)', () => {
    expect(RENDERERS).toContainEqual({ file: join('app', 'c', '[slug]', 'enquiry-form.tsx'), form: 'card-profile-enquiry' })
    expect(RENDERERS.length).toBeGreaterThanOrEqual(8)
  })

  it.each(RENDERERS)('$file renders a literal notice key whose send path its own code reaches', ({ file, form }) => {
    expect(forms, `${file} renders form=${form}`).toContain(form)
    const key = form as CollectionNoticeForm
    const code = source(file)
    expect(code, `${file} must reach ${KEY_PATH[key]}`).toContain(PATH_MARKER[KEY_PATH[key]])
    // /api/leads sends email unless the body carries the website intake source, so the two leads paths are told apart
    // by whether the form sends that source.
    const sendsIntakeSource = /\bsource:\s*INTAKE_SOURCE\b|['"]website_intake['"]/.test(code)
    if (KEY_PATH[key] === 'leads-website-intake') expect(sendsIntakeSource, file).toBe(true)
    if (KEY_PATH[key] === 'leads') expect(sendsIntakeSource, file).toBe(false)
  })

  it('ties each send path to the module that sends its email and the provider that module imports', () => {
    // /api/leads (not website intake): route -> lib/notifications -> lead-alert.ts -> SendGrid.
    expect(source('app/api/leads/route.ts')).toContain("from '@/lib/notifications'")
    expect(source('lib/notifications/index.ts')).toContain("from './lead-alert'")
    expect(source('lib/notifications/lead-alert.ts')).toContain("from '@/lib/integrations/sendgrid'")
    // /api/leads website intake: the source the form sends is the one the route branches on.
    expect(source('app/api/leads/route.ts')).toContain(`const WEBSITE_INTAKE_SOURCE = '${INTAKE_SOURCE}'`)
    // Card page: actions.ts -> enquiry-alert.ts -> Mailtrap.
    expect(source('app/c/[slug]/actions.ts')).toContain("from '@/lib/card/enquiry-alert'")
    expect(source('lib/card/enquiry-alert.ts')).toContain("from '@/lib/integrations/mailtrap'")
    // Card intake: the route sends through Mailtrap itself.
    expect(source('app/api/cards/intake/route.ts')).toContain("from '@/lib/integrations/mailtrap'")
  })

  it('gives every notice key a send path, and every key is rendered somewhere', () => {
    expect(Object.keys(KEY_PATH).sort()).toEqual([...forms].sort())
    for (const form of forms) expect(RENDERERS.map((r) => r.form), form).toContain(form)
  })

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
   * condition; anything else that names a recipient fails. Applies to the purpose and to the recipients sentence.
   */
  const ALLOWED_RECIPIENT_CLAIMS: Partial<Record<CollectionNoticeForm, string[]>> = {
    grow: ['send you the results'],
    'card-profile-enquiry': ['when the card lists an email address, pass it to the card owner'],
  }
  it.each(forms)('the %s notice names no recipient except an allowed claim with its condition', (form) => {
    let text = collectionNoticeText(form)
    for (const claim of ALLOWED_RECIPIENT_CLAIMS[form] ?? []) text = text.replace(claim, '')
    expect(text).not.toMatch(/send(s)? you|sent to you|emailed? (to )?you|to you\b|your inbox|card owner|the owner/i)
  })

  /** The whole rendered notice, both layouts, so wording added in the component is caught too. */
  it.each(forms)('the %s notice renders exactly the notice text, in both layouts', (form) => {
    const textOf = (collapsible: boolean) =>
      decode(renderToStaticMarkup(createElement(CollectionNotice, { form, collapsible })).replace(/<[^>]+>/g, ' '))
        .replace(/\s+/g, ' ')
        .trim()
    const body = `${collectionNoticeText(form)} ${COLLECTION_POLICY_LEAD} ${COLLECTION_POLICY_LINK_TEXT} ${COLLECTION_POLICY_TAIL.trim()}`
    expect(textOf(false)).toBe(`Privacy ${body}`)
    expect(textOf(true)).toBe(`Privacy: what we collect and why ${body} See our ${COLLECTION_POLICY_LINK_TEXT} .`)
  })

  it('pins every purpose', () => {
    expect(COLLECTION_PURPOSES).toEqual({
      grow: 'to run the free audit you asked for, send you the results and reply to your enquiry',
      home: 'to reply to your enquiry',
      'website-intake': 'to reply to your enquiry',
      'card-enquiry': 'to reply to your enquiry',
      'card-profile-enquiry': 'to store it and, when the card lists an email address, pass it to the card owner',
      'card-intake': 'to supply, host and support your card',
    })
  })
})
