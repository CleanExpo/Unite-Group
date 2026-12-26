import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import PrivacyPolicyPage from '../page'

// The policy may only promise what the erasure delivers: the enquiry alert log and
// timeline rows (erase_lead_alert_data) plus the two manual steps it names.
describe('privacy policy erasure wording', () => {
  const html = renderToStaticMarkup(<PrivacyPolicyPage />).replace(/\s+/g, ' ')
  it('names each thing the erasure step removes', () => {
    for (const phrase of ['deletes every enquiry made from your email address', 'alert delivery log', 'activity timeline entries', 'removes any alert shown inside the Application for a new website request', 'alert mailbox']) {
      expect(html).toContain(phrase)
    }
  })
  it('gives the steps in the order that works: an alert is matched through its enquiry, so the enquiry goes last', () => {
    expect(html).toMatch(/removes any alert shown inside.*checks that no such alert is left.*then deletes every enquiry made from your email address/)
  })
  it('promises nothing the erasure function does not delete', () => {
    const sql = readFileSync('supabase/migrations/20261025000000_alert_erasure.sql', 'utf8')
    expect(sql).toContain('delete from public.alert_delivery_log')
    expect(sql).toContain('delete from public.agent_actions')
    // The in-app alert is deleted by the route itself; its behaviour is tested beside the route.
    expect(readFileSync('src/app/api/founder/leads/[id]/erase-alert-data/route.ts', 'utf8')).toContain('await eraseIntakeAlerts(')
  })
})
