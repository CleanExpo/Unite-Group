import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getFounderUserId } from '@/lib/auth/founder-user-id'
import { noIndexPageMetadata } from '@/lib/page-metadata'


export const dynamic = 'force-dynamic'

/** Website questionnaire answers that are not repeated in the message. */
const SEARCH_ANSWERS = [
  ['ideal_customer', 'Ideal customer'],
  ['recent_jobs', 'Recent jobs'],
  ['google_traffic', 'Have visits from Google dropped this year?'],
  ['past_seo', 'Bulk pages, AI articles or paid links added before?'],
] as const

function searchAnswers(additionalData: unknown): [string, string | null][] {
  const intake = (additionalData as { intake?: unknown } | null)?.intake
  if (!intake || typeof intake !== 'object' || Array.isArray(intake)) return []
  return SEARCH_ANSWERS.map(([key, label]) => {
    const answer = (intake as Record<string, unknown>)[key]
    return [label, typeof answer === 'string' ? answer : null]
  })
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const metadata = noIndexPageMetadata({
  title: "Id | Unite Group",
  description: "Private founder workspace: Id.",
  canonical: null,
})
export default async function EnquiryPage({ params, searchParams }: {
  params: Promise<{ id: string }>
  searchParams?: Promise<{ erased?: string; alerts?: string; unmatched?: string }>
}) {
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) redirect('/auth/login')

  const { id } = await params
  const query = await searchParams
  const erased = Number.parseInt(query?.erased ?? '', 10)
  const alerts = Number.parseInt(query?.alerts ?? '', 10)
  const unmatched = Number.parseInt(query?.unmatched ?? '', 10)
  if (!UUID_RE.test(id) || user.id !== getFounderUserId()) notFound()

  const { data: lead, error } = await supabase.from('crm_leads')
    .select('id, first_name, last_name, company, email, phone, message, interests, captured_at, additional_data')
    .eq('founder_id', user.id).eq('id', id).maybeSingle()
  if (error) throw new Error('Could not load enquiry')
  if (!lead) notFound()

  const fields = [
    ['Name', [lead.first_name, lead.last_name].filter(Boolean).join(' ')],
    ['Business', lead.company],
    ['Email', lead.email],
    ['Phone', lead.phone],
    ['Ask', lead.interests],
    ['Message', lead.message],
    ...searchAnswers(lead.additional_data),
    ['Received', new Date(lead.captured_at).toLocaleString('en-AU', { timeZone: 'Australia/Brisbane' })],
  ]

  return (
    <main className="max-w-3xl px-8 py-6" style={{ color: 'var(--color-text-primary)' }}>
      <h1 className="text-xl font-semibold tracking-tight">Enquiry</h1>
      <dl className="mt-6 space-y-4">
        {fields.map(([label, value]) => (
          <div key={label} className="rounded-sm border px-4 py-3" style={{ borderColor: 'var(--color-border)' }}>
            <dt className="text-xs" style={{ color: 'var(--color-text-muted)' }}>{label}</dt>
            <dd className="mt-1 whitespace-pre-wrap break-words text-sm">{value || 'Not given'}</dd>
          </div>
        ))}
      </dl>
      {Number.isInteger(erased) && erased > 0 && (
        <p className="mt-6 text-sm" role="status">
          Alert and timeline records erased for {erased} {erased === 1 ? 'enquiry' : 'enquiries'}.
          {alerts > 0 && ` In-app alerts removed: ${alerts}. Run this again to confirm none are left.`}
          {alerts === 0 && ' No in-app alerts were found for this email address.'}
          {unmatched > 0 && ` In-app alerts with no matching enquiry: ${unmatched}. This tool cannot tell whose they are, so check them in your notifications.`}
        </p>
      )}
      <form method="post" action={`/api/founder/leads/${lead.id}/erase-alert-data`} className="mt-8">
        <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
          Removes the alert log, in-app alerts and activity timeline entries for every enquiry from this email address. It does not delete the enquiry
          itself or the alert email in the mailbox (search the mailbox for the enquiry reference).
        </p>
        <p className="mt-2 text-xs" style={{ color: 'var(--color-text-muted)' }}>
          For a deletion request: run this first, run it a second time and check that it finds no in-app alerts, then delete every
          enquiry from this email address and their alert emails. The result shows how many enquiries there are. Once an enquiry is deleted,
          its in-app alert can no longer be matched.
        </p>
        <button type="submit" className="mt-2 rounded-sm border px-3 py-1 text-sm" style={{ borderColor: 'var(--color-border)' }}>
          Erase alert and timeline records
        </button>
      </form>
    </main>
  )
}
