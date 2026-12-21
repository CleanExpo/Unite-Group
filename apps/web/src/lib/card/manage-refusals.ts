// What a card owner or staff member reads when /api/cards/manage refuses a request (UNI-4177). The server answers with
// these and the page shows only these, so any other text in a reply never reaches them.
import { BUSINESS_FIELDS, STAFF_FIELDS, type CardField } from './staff-permissions'

export const INVALID_LINK = 'This link is not valid. Ask the account owner for a new one.'
export const NOT_ALLOWED = 'You cannot change that.'
export const NOTHING_TO_CHANGE = 'You have not changed anything yet.'
export const OUT_OF_DATE = 'This page is out of date. Please reload it and try again.'
/** The page adds which details changed and what they say now. */
export const CHANGED_ELSEWHERE = 'Not saved. These details were changed somewhere else after you opened this page.'
export const checkField = (field: CardField) => `Please check ${field.replace('_', ' ')}.`

const KNOWN: ReadonlySet<unknown> = new Set([
  INVALID_LINK, NOT_ALLOWED, NOTHING_TO_CHANGE, OUT_OF_DATE, ...[...BUSINESS_FIELDS, ...STAFF_FIELDS].map(checkField),
])
export const isManageRefusal = (error: unknown): error is string => KNOWN.has(error)
