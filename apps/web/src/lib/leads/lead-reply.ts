// The one reader of a reply from POST /api/leads (UNI-4176). Every public form that posts a lead calls this, so whether
// a lead was saved, and what the visitor is told, is decided in one place. Allow-list: only a 201 with a lead id is a
// receipt, and only the refusals below, which the visitor can act on, are explained. The server's own text is never shown.

/** A stored lead can still answer 500 (the store's reply was lost), so this never says the details were not saved. */
export const LEAD_UNCONFIRMED = 'Something went wrong on our side, so we cannot be sure your details were saved. Please try again.'
export const TOO_MANY = 'Too many requests from your connection, so your details were not saved. Please wait a minute and try again.'

/** The route stores 4,000 characters of message and cuts off the rest. This leaves room for the lines a form adds. */
export const LEAD_MESSAGE_MAX = 3500

/** Server refusal -> what the visitor reads. The keys are the exact 400 messages of src/app/api/leads/route.ts. */
const VISITOR_CAN_FIX = new Map<unknown, string>([
  ['first_name is required', 'Please enter your name.'],
  ['A valid email is required', 'A valid email is required.'],
  ['Please agree that we may contact you about your website', 'Please agree that we may contact you about your website.'],
])

export type LeadReply = { saved: true } | { saved: false; message: string }

export async function readLeadReply(res: Response): Promise<LeadReply> {
  if (res.status === 429) return { saved: false, message: TOO_MANY }
  const data = (await res.json().catch(() => null)) as { id?: unknown; error?: unknown } | null
  if (res.status === 201 && typeof data?.id === 'string' && data.id) return { saved: true }
  const refusal = res.status === 400 ? VISITOR_CAN_FIX.get(data?.error) : undefined
  return { saved: false, message: refusal ?? LEAD_UNCONFIRMED }
}
