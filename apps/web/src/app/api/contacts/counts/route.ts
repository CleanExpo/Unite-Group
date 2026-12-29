import { NextResponse } from 'next/server'
import { NOT_A_TEST_CONTACT } from '@/lib/card/test-contact'
import { sanitiseError } from '@/lib/error-reporting'
import { getUser, createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

const STATUSES = ['lead', 'prospect', 'client'] as const

/** How many contacts the founder has in each status, over all of them: the list itself is only one page. Test payments are left out. */
export async function GET() {
  const user = await getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })

  const supabase = await createClient()
  const results = await Promise.all(
    STATUSES.map((status) =>
      supabase.from('contacts').select('id', { count: 'exact', head: true }).eq('founder_id', user.id).eq('status', status).or(NOT_A_TEST_CONTACT),
    ),
  )
  const failed = results.find((r) => r.error || r.count === null)
  if (failed) {
    return NextResponse.json({ error: sanitiseError(failed.error, 'Failed to count contacts', { route: '/api/contacts/counts' }) }, { status: 500 })
  }
  return NextResponse.json(Object.fromEntries(STATUSES.map((status, i) => [status, results[i].count])))
}
