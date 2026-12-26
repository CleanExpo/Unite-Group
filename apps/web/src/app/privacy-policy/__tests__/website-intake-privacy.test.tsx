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
    for (const phrase of ['/get-a-website', 'business name', 'email address', 'phone number', 'current website address', 'what you sell', 'your photos, any link to them, your social media pages', 'budget and timing', 'would like a call', 'ideal customer', 'jobs you have done recently and their rough prices', 'visits from Google have dropped', 'bulk pages, AI articles or paid links']) {
      expect(paragraph, phrase).toContain(phrase)
    }
  })

  it('names what /api/leads saves beyond the typed answers', () => {
    expect(text).toContain('With every enquiry we also save how you reached us, which consent boxes you ticked, and the IP address and browser details sent with the form.')
  })

  it('matches the collection notice: used to reply, stored, not emailed', () => {
    expect(paragraph).toContain('We use this information to look at your business and your current website, prepare a plan and quote, and reply to your enquiry.')
    expect(paragraph).toContain('show an alert inside the Application with your business name, or your first name if you gave no business name')
    expect(paragraph).toContain('We do not send this enquiry through SendGrid.')
    expect(text).toContain('Except for new website requests, we also send your first name')
  })
})
