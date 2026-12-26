// src/lib/notifications/erase-intake-alerts.ts
// Deletes the in-app alerts (founder_notifications) that a website request leaves behind. Each one holds the
// business name, or the first name when no business was given, and the id of its enquiry, but no email address.
// So this reads every website request alert, looks up the email of the enquiry each one names, and compares it
// exactly here. It never uses ilike, where PostgREST treats '*' as a wildcard, and it pages past the API row cap.
// Throws on any database error, so the caller cannot report an erasure that did not happen.

import type { createServiceClient } from '@/lib/supabase/service'

const PAGE_SIZE = 500
/** Ids per request: they travel in the URL. */
const ID_CHUNK = 100
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const chunks = <T>(items: T[]): T[][] =>
  Array.from({ length: Math.ceil(items.length / ID_CHUNK) }, (_, i) => items.slice(i * ID_CHUNK, (i + 1) * ID_CHUNK))

export async function eraseIntakeAlerts(
  client: ReturnType<typeof createServiceClient>,
  founderId: string,
  email: string,
): Promise<void> {
  const alertsByLead = new Map<string, string[]>()
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await client.from('founder_notifications')
      .select('id, payload').eq('founder_id', founderId).eq('type', 'new_website_intake')
      .order('id').range(offset, offset + PAGE_SIZE - 1)
    if (error) throw error
    for (const alert of data ?? []) {
      const leadId = (alert.payload as { leadId?: unknown } | null)?.leadId
      if (typeof leadId !== 'string' || !UUID_RE.test(leadId)) continue
      alertsByLead.set(leadId, [...(alertsByLead.get(leadId) ?? []), alert.id])
    }
    if (!data || data.length < PAGE_SIZE) break
  }

  const alertIds: string[] = []
  for (const leadIds of chunks([...alertsByLead.keys()])) {
    const { data, error } = await client.from('crm_leads')
      .select('id, email').eq('founder_id', founderId).in('id', leadIds)
    if (error) throw error
    for (const lead of data ?? []) {
      if (lead.email?.toLowerCase() === email.toLowerCase()) alertIds.push(...(alertsByLead.get(lead.id) ?? []))
    }
  }

  for (const ids of chunks(alertIds)) {
    const { error } = await client.from('founder_notifications').delete().eq('founder_id', founderId).in('id', ids)
    if (error) throw error
  }
}
