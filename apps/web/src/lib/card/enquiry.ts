import type { CardEnquiryAlert } from './enquiry-alert'
import { isValidSlug } from './slug'

export interface EnquiryInput {
  firstName: string
  ask: string
  business?: string | null
  replyEmail?: string | null
}

export type EnquiryResult =
  | { ok: true; receipt: { id: string; reference: string; status: 'received'; acceptedAt: string; ownerNotified: boolean } }
  | { ok: false; status: 400 | 404 | 429 | 500 | 503; error: string }

type DbError = { message: string } | null
export interface EnquiryClient {
  from(table: string): {
    select(columns: string): {
      eq(column: string, value: string): { maybeSingle(): PromiseLike<{ data: { published_at: string | null; email?: string | null } | null; error: DbError }> }
    }
  }
  /** card_submit_enquiry: inserts, or returns the row already stored for the same (slug, email, ask) in the last 10 minutes. */
  rpc(fn: string, args: Record<string, unknown>): {
    single(): PromiseLike<{ data: { id?: string; created_at?: string } | null; error: DbError }>
  }
}

/** What the visitor reads when our side failed. The form adds that nothing was saved. */
export const ENQUIRY_FAILED = 'Something went wrong on our side. Please try again.'

export const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
// card_submit_enquiry hands back the row it already stored for a repeat (same card, email and message inside 10 minutes).
// A row created before this request started, beyond clock skew between the app and the database, is that repeat.
const FRESH_SKEW_MS = 5000
const fail = (status: 400 | 404 | 429 | 500, error: string): EnquiryResult => ({ ok: false, status, error })

/** The visitor-facing reference: LC- plus the first 12 hex characters of the stored row's id, so it can be looked up from the row. */
export function cardReference(id: string): string {
  return `LC-${id.replace(/-/g, '').slice(0, 12).toUpperCase()}`
}

/**
 * Store one enquiry for a published card and return a receipt. The receipt id is the stored row's id and is only
 * returned after the insert gave a row back; every other path is an error. The caller supplies the client
 * (a service-role one in the server action); nothing here connects to a database by itself.
 */
export async function submitCardEnquiry(
  client: EnquiryClient,
  slug: string,
  input: EnquiryInput,
  notify?: (alert: CardEnquiryAlert) => Promise<{ ownerNotified: boolean }>,
): Promise<EnquiryResult> {
  if (!isValidSlug(slug)) return fail(400, 'invalid card')
  const firstName = input.firstName?.trim() ?? ''
  const ask = input.ask?.trim() ?? ''
  const business = input.business?.trim() || null
  const replyEmail = input.replyEmail?.trim() || null
  if (!firstName || firstName.length > 60) return fail(400, 'Please enter your first name (60 characters at most).')
  if (!ask || ask.length > 2000) return fail(400, 'Please tell us what you need (2,000 characters at most).')
  if (business && business.length > 120) return fail(400, 'The business name is too long (120 characters at most).')
  if (replyEmail && (replyEmail.length > 254 || !EMAIL_RE.test(replyEmail))) return fail(400, 'Please check your reply email address.')

  const profile = await client.from('card_profiles').select('published_at, email').eq('card_slug', slug).maybeSingle()
  if (profile.error) return fail(500, ENQUIRY_FAILED)
  if (!profile.data?.published_at) return fail(404, 'card not found')

  // The ten-minute duplicate guard lives in the database function so two racing retries cannot both insert.
  const askedAt = Date.now()
  const { data, error } = await client
    .rpc('card_submit_enquiry', {
      p_card_slug: slug, p_first_name: firstName, p_business: business, p_ask: ask, p_reply_email: replyEmail, p_source: 'card-profile',
    })
    .single()
  // card_submit_enquiry refuses the (n+1)th enquiry for one card inside an hour with this exact message
  if (error?.message.includes('card_enquiry_rate_limited')) return fail(429, 'this card is receiving a lot of enquiries right now, please try again later')
  if (error || !data?.id) return fail(500, ENQUIRY_FAILED)
  const reference = cardReference(data.id)
  // UNI-3021: the row is stored; the owner email is best effort and can never turn a stored enquiry into an error.
  // A repeat gets the same receipt but no second email, so the message and reply email are not sent out twice.
  const createdAt = Date.parse(data.created_at ?? '')
  const isNewRow = Number.isFinite(createdAt) && createdAt >= askedAt - FRESH_SKEW_MS
  let ownerNotified = false
  if (notify && isNewRow) {
    try {
      ownerNotified = (await notify({
        reference, cardSlug: slug, ownerEmail: profile.data.email ?? null, firstName, business, ask, replyEmail,
      })).ownerNotified === true
    } catch (err) {
      console.error('[cards] enquiry alert failed:', err instanceof Error ? err.message : String(err))
    }
  }
  return { ok: true, receipt: { id: data.id, reference, status: 'received', acceptedAt: data.created_at ?? '', ownerNotified } }
}
