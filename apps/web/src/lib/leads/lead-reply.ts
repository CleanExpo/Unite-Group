// The one owner of what a visitor reads when POST /api/leads refuses or fails (UNI-4176). Every public form that posts a
// lead calls this. Allow-list: only the refusals below, which the visitor can act on, are explained. Any other reply is
// our fault, so the visitor gets plain words and never the server's own text.

export const LEAD_NOT_SAVED = 'Something went wrong on our side and your details were not saved. Please try again.'
const TOO_MANY = 'Too many requests from your connection, so your details were not saved. Please wait a minute and try again.'

/** Server refusal -> what the visitor reads. The keys are the exact 400 messages of src/app/api/leads/route.ts. */
const VISITOR_CAN_FIX = new Map([
  ['first_name is required', 'Please enter your name.'],
  ['A valid email is required', 'A valid email is required.'],
  ['Please agree that we may contact you about your website', 'Please agree that we may contact you about your website.'],
])

export async function leadFailureMessage(res: Response): Promise<string> {
  if (res.status === 429) return TOO_MANY
  if (res.status !== 400) return LEAD_NOT_SAVED
  const data = (await res.json().catch(() => null)) as { error?: string } | null
  return VISITOR_CAN_FIX.get(data?.error ?? '') ?? LEAD_NOT_SAVED
}
