import { NextResponse } from 'next/server'
import { sanitiseError } from '@/lib/error-reporting'
import { getUser, createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

/**
 * How many contacts the founder has in each status, over all of them: the list itself is only one page. The database counts them in one
 * statement, so a lead becoming a client is never in both figures, and leaves test payments out.
 */
export async function GET() {
  const user = await getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })

  const supabase = await createClient()
  const { data, error } = await supabase.rpc('contact_status_counts').single()
  if (error || !data) {
    return NextResponse.json({ error: sanitiseError(error, 'Failed to count contacts', { route: '/api/contacts/counts' }) }, { status: 500 })
  }
  return NextResponse.json({ lead: data.lead, prospect: data.prospect, client: data.client })
}
