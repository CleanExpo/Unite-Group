import { describe, expect, it } from 'vitest'

import { brisbaneToday, formatAud, formatPlainDate, isExpired, stallNote, type StallInput } from '../format'

describe('dates in Brisbane, DD/MM/YYYY', () => {
  it('uses the Brisbane date, not the UTC date', () => {
    // 15:00 UTC on 31/12 is 01:00 on 01/01 in Brisbane (UTC+10, no daylight saving).
    expect(brisbaneToday(new Date('2026-12-31T15:00:00Z'))).toBe('2027-01-01')
    expect(brisbaneToday(new Date('2026-12-31T13:59:00Z'))).toBe('2026-12-31')
  })
  it('formats stored dates without shifting them', () => {
    expect(formatPlainDate('2027-03-05')).toBe('05/03/2027')
    expect(formatPlainDate(null)).toBe('not set')
    expect(formatPlainDate('05/03/2027')).toBe('not set')
  })
  it('is open through the valid-until day and expired the day after', () => {
    expect(isExpired('2027-01-01', '2027-01-01')).toBe(false)
    expect(isExpired('2027-01-01', '2027-01-02')).toBe(true)
    expect(isExpired(null, '2027-01-01')).toBe(true)
  })
})

describe('money', () => {
  it('shows AUD with GST exclusive', () => {
    expect(formatAud(18500)).toBe('$18,500 + GST')
    expect(formatAud(1234.5)).toBe('$1,234.5 + GST')
    expect(formatAud(null)).toBe('to be confirmed')
  })
})

describe('founder stall notes', () => {
  const base: StallInput = { status: 'sent', sentAt: '2027-01-01T00:00:00Z', firstViewedAt: null, expired: false, sowUrl: null, firstInvoiceRef: null }
  const now = new Date('2027-01-06T00:00:00Z')
  it('names each stall', () => {
    expect(stallNote(base, now)).toBe('Sent 5 days ago, not opened')
    expect(stallNote({ ...base, expired: true }, now)).toBe('Expired, not accepted')
    expect(stallNote({ ...base, status: 'accepted' }, now)).toBe('Accepted, SOW not recorded')
    expect(stallNote({ ...base, status: 'accepted', sowUrl: 'https://x.example' }, now)).toBe('SOW recorded, first invoice not recorded')
  })
  it('says nothing when it is moving', () => {
    expect(stallNote({ ...base, firstViewedAt: '2027-01-02T00:00:00Z' }, now)).toBeNull()
    expect(stallNote({ ...base, sentAt: '2027-01-05T12:00:00Z' }, now)).toBeNull()
    expect(stallNote({ ...base, status: 'accepted', sowUrl: 'https://x.example', firstInvoiceRef: 'INV-1' }, now)).toBeNull()
  })
})
