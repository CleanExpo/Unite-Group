import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import PrivacyPolicyPage from '../page'

// /get-a-website collects more than the audit form, and its /api/leads branch sends no email (UNI-3172).
describe('privacy policy: website questionnaire', () => {
  const text = renderToStaticMarkup(<PrivacyPolicyPage />).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
  const start = text.indexOf('When you ask for a new website at')
  const paragraph = text.slice(start, text.indexOf('through SendGrid.', start) + 'through SendGrid.'.length)

  it('names what the form asks for', () => {
    expect(start).toBeGreaterThan(-1)
    for (const phrase of ['/get-a-website', 'business name', 'email address', 'phone number', 'current website address', 'what you sell', 'photos and social media pages', 'budget and timing', 'would like a call', 'ideal customer', 'jobs you have done recently and their rough prices', 'visits from Google have dropped', 'bulk pages, AI articles or paid links']) {
      expect(paragraph, phrase).toContain(phrase)
    }
  })

  it('matches the collection notice: used to reply, stored, not emailed', () => {
    expect(paragraph).toContain('We use your answers to reply to your enquiry.')
    expect(paragraph).toContain('We do not send this enquiry through SendGrid.')
    expect(text).toContain('Except for new website requests, we also send your first name')
  })
})
