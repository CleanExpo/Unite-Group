// src/lib/legal/collection-notice.ts
// The one source for the Australian Privacy Principle 5 collection notice shown on every public form.
//
// Every fact here is taken from the privacy policy page (src/app/privacy-policy/page.tsx):
// the collector is the company in section 1, the purposes are sections 10 and 13.1, the recipients
// are section 13.2 (Supabase hosts the database, Vercel hosts the website and keeps request logs, SendGrid
// delivers the emails our system sends, Mailtrap delivers the emails sent when you buy a card),
// "we do not sell" is sections 10 and 13.1, and access, correction and complaints are sections 10 and 13.4.
// Section 13 "covers the public parts of our website" and "applies in addition to the sections above", so its
// recipients (13.2) apply to /grow and the home form too: an edit to section 13 changes every notice.
// Do not add a fact here that the policy does not state; change the policy first.

import { COMPANY_NAME } from './company'

/** The privacy policy route. The page lives at /privacy-policy; there is no /privacy route. */
export const PRIVACY_POLICY_PATH = '/privacy-policy'

/**
 * The privacy contact address named in sections 10, 12 and 13.4 of the policy. A literal, not an import of
 * CONTACT_EMAIL from @/lib/public-site: that module imports the card order view, which renders this notice, so
 * the import would be circular. A test pins the two equal.
 */
export const PRIVACY_CONTACT_EMAIL = 'contact@unite-group.in'

/**
 * Each notice. A key names a send path, not a page: every form that renders a key must post to the same path, so the
 * notice is true for every form that shows it. lib/legal/__tests__/collection-notice.test.ts finds every renderer in
 * src and checks its path. 'website-intake' is /get-a-website, which posts to /api/leads with source website_intake;
 * that branch notifies in-app only and sends no email (UNI-3172), unlike every other /api/leads form.
 */
export type CollectionNoticeForm =
  | 'grow'
  | 'home'
  | 'website-intake'
  | 'card-enquiry'
  | 'card-profile-enquiry'
  | 'card-intake'

/** Why each form collects the details, in the policy's own terms. */
export const COLLECTION_PURPOSES: Record<CollectionNoticeForm, string> = {
  // Section 10: "run the audit you asked for, send you the results, and reply to your enquiry".
  grow: 'to run the free audit you asked for, send you the results and reply to your enquiry',
  // Section 10: "reply to your enquiry".
  home: 'to reply to your enquiry',
  // Section 10: "look at your business and your current website, prepare a plan and quote, and reply to your enquiry".
  'website-intake': 'to look at your business and your current website, prepare a plan and quote, and reply to your enquiry',
  // Section 10: "reply to your enquiry". The form is a pre-purchase enquiry ("Nothing has been charged"),
  // so the 13.1 buyer purpose "contact you about your order" is not claimed here.
  'card-enquiry': 'to reply to your enquiry',
  // Section 13.1 (card visitors): "store it, and, where we can, pass it to the card owner by email". This is the
  // enquiry form on a card's own page (/c/[slug]). src/lib/card/enquiry-alert.ts emails the owner only when the card
  // carries a usable owner address and Mailtrap is set up (canEmailCardOwner), so the condition is part of the purpose.
  'card-profile-enquiry': 'to store it and, where we can, pass it to the card owner by email',
  // Section 13.1 (card owners): "supply, host and support your card".
  'card-intake': 'to supply, host and support your card',
}

const STORE_AND_HOST = 'We store your details in a database hosted by Supabase. Vercel hosts this website and keeps request logs.'
const NO_SALE = 'We do not sell your information.'

/**
 * The one way an email sentence is written: what the email is about and which provider delivers it. It never names a
 * recipient, because the recipient depends on the path: the lead forms' SendGrid alert goes to our own alert mailbox
 * (src/lib/notifications/lead-alert.ts); a /c/[slug] enquiry email goes to the card owner only when we can email them
 * and, unless the owner address is our own alert mailbox, a short alert goes to us (src/lib/card/enquiry-alert.ts; a
 * repeat of a stored enquiry may send nothing); card order emails go to the buyer and to us. The line names the
 * provider that delivers such email; it does not promise that every submission sends one.
 */
function emailLine(subject: 'your enquiry' | 'your card order', provider: 'SendGrid' | 'Mailtrap'): string {
  return `Email about ${subject} is delivered by ${provider}.`
}

/**
 * Who the details may go to (section 13.2) and the no-sale promise (sections 10 and 13.1), per form. The email line
 * names the provider that actually sends that form's email (UNI-3179): the lead forms post to /api/leads, whose alert
 * goes through src/lib/integrations/sendgrid.ts; the card intake form and every card order email go through
 * src/lib/integrations/mailtrap.ts (13.2: "Mailtrap, which delivers the emails sent when you buy a card"). The
 * enquiry form on a card's own page (/c/[slug]) sends through src/lib/card/enquiry-alert.ts, which also uses Mailtrap
 * (13.2: "Mailtrap also delivers the emails about an enquiry, which can go to the card owner and to us").
 */
export const COLLECTION_RECIPIENTS: Record<CollectionNoticeForm, string> = {
  grow: `${STORE_AND_HOST} ${emailLine('your enquiry', 'SendGrid')} ${NO_SALE}`,
  home: `${STORE_AND_HOST} ${emailLine('your enquiry', 'SendGrid')} ${NO_SALE}`,
  // No email line: the website intake branch of /api/leads sends no email.
  'website-intake': `${STORE_AND_HOST} ${NO_SALE}`,
  'card-enquiry': `${STORE_AND_HOST} ${emailLine('your enquiry', 'SendGrid')} ${NO_SALE}`,
  'card-profile-enquiry': `${STORE_AND_HOST} ${emailLine('your enquiry', 'Mailtrap')} ${NO_SALE}`,
  'card-intake': `${STORE_AND_HOST} ${emailLine('your card order', 'Mailtrap')} ${NO_SALE}`,
}

/** How to access or correct the details (sections 10 and 13.4). */
export const COLLECTION_ACCESS = `You may request access to, correction of, or deletion of your information at any time by emailing ${PRIVACY_CONTACT_EMAIL}.`

/** The sentence that carries the privacy policy link; the component renders LINK_TEXT as the link. */
export const COLLECTION_POLICY_LEAD = 'Read our'
export const COLLECTION_POLICY_LINK_TEXT = 'privacy policy'
export const COLLECTION_POLICY_TAIL = ' for full details, including how to make a complaint.'

/** The full notice text before the privacy policy link, for one form. */
export function collectionNoticeText(form: CollectionNoticeForm): string {
  return `${COMPANY_NAME} collects the information you provide ${COLLECTION_PURPOSES[form]}. ${COLLECTION_RECIPIENTS[form]} ${COLLECTION_ACCESS}`
}
