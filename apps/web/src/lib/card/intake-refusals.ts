// What a card buyer reads when /api/cards/intake refuses their details (UNI-4188). The route answers with these and the
// thank-you form shows only these, so any other text in a reply never reaches the buyer.
export const INTAKE_REFUSALS = {
  session: 'We could not match this page to a payment. Please reply to your payment receipt email with these details.',
  name: 'Your name is required (120 characters at most)',
  email: 'A valid email is required',
  business: 'Business name is too long',
  whereMet: 'Where we met is too long',
  phone: 'Please enter one full phone number, with its area code (or starting with + if it is outside Australia), or leave it blank',
  film: 'Please choose a film',
  contactDetails: 'Please give the contact details to show at the end of your film (500 characters at most)',
  logoLink: 'The logo link must start with http:// or https://',
  brief: 'The brief is too long (1500 characters at most)',
  alreadyHave: 'We already have your details for this order',
} as const

const KNOWN: ReadonlySet<unknown> = new Set(Object.values(INTAKE_REFUSALS))
export const isIntakeRefusal = (error: unknown): error is string => KNOWN.has(error)
