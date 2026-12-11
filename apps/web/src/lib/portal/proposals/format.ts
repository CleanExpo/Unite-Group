import { formatAuDate } from '../projects/forecast'

// Dates are Australia/Brisbane, shown DD/MM/YYYY. Money is AUD, GST exclusive, as the database and the SOW state it.

export { formatAuDate }

/** Today's date in Brisbane as YYYY-MM-DD: the same day the database uses for expiry. */
export function brisbaneToday(now: Date = new Date()): string {
  // en-CA formats as YYYY-MM-DD.
  return now.toLocaleDateString('en-CA', { timeZone: 'Australia/Brisbane', year: 'numeric', month: '2-digit', day: '2-digit' })
}

/** A stored YYYY-MM-DD date as DD/MM/YYYY, without a timezone shift. */
export function formatPlainDate(ymd: string | null): string {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return 'not set'
  const [y, m, d] = ymd.split('-')
  return `${d}/${m}/${y}`
}

/** Open while today (Brisbane) is on or before valid_until, the same rule the accept function applies. */
export function isExpired(validUntil: string | null, today: string): boolean {
  return !validUntil || validUntil < today
}

const AUD = new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD', minimumFractionDigits: 0, maximumFractionDigits: 2 })

export function formatAud(amount: number | null): string {
  return amount === null ? 'to be confirmed' : `${AUD.format(amount)} + GST`
}

const DAY_MS = 24 * 60 * 60 * 1000

export interface StallInput {
  status: 'draft' | 'sent' | 'accepted' | 'withdrawn'
  sentAt: string | null
  firstViewedAt: string | null
  expired: boolean
  sowUrl: string | null
  firstInvoiceRef: string | null
}

/** The one line the founder list shows when a proposal has stopped moving, or null when it has not. */
export function stallNote(p: StallInput, now: Date = new Date()): string | null {
  if (p.status === 'sent' && p.expired) return 'Expired, not accepted'
  if (p.status === 'sent' && !p.firstViewedAt && p.sentAt) {
    const days = Math.floor((now.getTime() - new Date(p.sentAt).getTime()) / DAY_MS)
    if (days >= 2) return `Sent ${days} days ago, not opened`
  }
  if (p.status === 'accepted' && !p.sowUrl) return 'Accepted, SOW not recorded'
  if (p.status === 'accepted' && !p.firstInvoiceRef) return 'SOW recorded, first invoice not recorded'
  return null
}

/** Splits founder-entered text into its non-blank lines. Kept here so the portal source holds no escape characters. */
export function paragraphs(text: string): string[] {
  return text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
}
