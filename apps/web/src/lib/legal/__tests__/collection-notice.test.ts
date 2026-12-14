import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import PrivacyPolicyPage from '@/app/privacy-policy/page'
import { CONTACT_EMAIL } from '@/lib/public-site'

import { COMPANY_NAME } from '../company'
import {
  COLLECTION_ACCESS,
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
  ['card-enquiry', ['reply to your enquiry']],
  ['card-profile-enquiry', ['pass it to the card owner']],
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
   * The provider that actually sends each form's email (UNI-3179). The lead forms (/grow, home, /cards/order) post to
   * /api/leads, whose alert goes through src/lib/integrations/sendgrid.ts (src/lib/notifications/lead-alert.ts). The
   * /cards/thanks intake form posts to /api/cards/intake, and every card order email goes through
   * src/lib/integrations/mailtrap.ts (route.ts there, src/lib/cards/paid-order.ts). The enquiry form on a card's own
   * page (/c/[slug]) alerts through src/lib/card/enquiry-alert.ts, which also uses Mailtrap.
   */
  const EMAIL_PROVIDER: Record<CollectionNoticeForm, 'SendGrid' | 'Mailtrap'> = {
    grow: 'SendGrid',
    home: 'SendGrid',
    'card-enquiry': 'SendGrid',
    'card-profile-enquiry': 'Mailtrap',
    'card-intake': 'Mailtrap',
  }

  /**
   * Each enquiry form, the notice key it renders, and the module that sends its email. The provider table above is
   * checked against the code, not only against itself: the form file must render that key, and the sender module must
   * import that provider's integration. Two forms once shared one key while sending through different providers.
   */
  const ENQUIRY_FORMS: Array<{ file: string; form: CollectionNoticeForm; reaches: string; sender: string }> = [
    {
      file: 'app/cards/order/enquiry-form.tsx',
      form: 'card-enquiry',
      reaches: "fetch('/api/leads'",
      sender: 'lib/notifications/lead-alert.ts',
    },
    {
      file: 'app/c/[slug]/enquiry-form.tsx',
      form: 'card-profile-enquiry',
      reaches: "from './actions'",
      sender: 'lib/card/enquiry-alert.ts',
    },
  ]

  it.each(ENQUIRY_FORMS)('$file renders the $form notice, whose provider is the one $sender imports', ({ file, form, reaches, sender }) => {
    const code = source(file)
    expect(code).toContain(`<CollectionNotice form="${form}"`)
    expect(code).toContain(reaches)
    expect(source(sender)).toContain(`from '@/lib/integrations/${EMAIL_PROVIDER[form].toLowerCase()}'`)
  })

  it('wires the /api/leads alert and the card page enquiry action to those sender modules', () => {
    expect(source('lib/notifications/index.ts')).toContain("from './lead-alert'")
    expect(source('app/api/leads/route.ts')).toContain("from '@/lib/notifications'")
    expect(source('app/c/[slug]/actions.ts')).toContain("from '@/lib/card/enquiry-alert'")
  })

  it('maps every form to an email provider', () => {
    expect(Object.keys(EMAIL_PROVIDER).sort()).toEqual([...forms].sort())
  })

  it.each(forms)('the %s notice states its purpose, the recipients and the contact', (form) => {
    const text = collectionNoticeText(form)
    for (const w of [COLLECTION_PURPOSES[form], 'Supabase', 'Vercel', EMAIL_PROVIDER[form], PRIVACY_CONTACT_EMAIL, 'We do not sell']) expect(text, w).toContain(w)
  })

  // Who receives a form's email depends on the path (our alert mailbox, the card owner only when the card has an
  // address, the buyer for order emails), so a notice that names a recipient is wrong on some path. Name none.
  it.each(forms)('the %s notice does not claim who receives its email', (form) => {
    expect(COLLECTION_RECIPIENTS[form]).not.toMatch(/send you|sent to you|to the card owner|to the owner|to you\b/i)
  })

  it.each(forms)('the %s notice names only the provider that sends its email', (form) => {
    const other = EMAIL_PROVIDER[form] === 'SendGrid' ? 'Mailtrap' : 'SendGrid'
    expect(collectionNoticeText(form)).not.toContain(other)
  })
})
