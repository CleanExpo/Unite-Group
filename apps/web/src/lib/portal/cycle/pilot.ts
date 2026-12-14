import { recordOutline } from '@/lib/portal/cycle/outline'
import { getUser } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getFounderUserId } from '@/lib/auth/founder-user-id'
import { hasPrivateAccess } from '@/lib/auth/private-access'
import { notFound } from 'next/navigation'
import { decide, tick, type Cycle, type Decision } from './cycle'

export function pilotOwner() {
  const owner = getFounderUserId()
  const db = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  // Pin the pilot to an independently provisioned, isolated test project.
  if (
    !owner ||
    process.env.VERCEL_ENV !== 'preview' ||
    process.env.VERCEL_GIT_COMMIT_REF !== 'feat/uni-4015-monthly-evidence' ||
    !db ||
    db !== 'https://jhqjxomxlvvmjslgzqhd.supabase.co'
  )
    return null
  return owner
}
export async function founder() {
  const owner = pilotOwner()
  if (!owner) notFound()
  const user = await getUser()
  if (!user || user.id !== owner || !hasPrivateAccess(user)) notFound()
  return owner
}
type Row = { revision: number; payload: Cycle; alerts_enabled: boolean }
export async function load(owner: string): Promise<Row> {
  if (owner !== pilotOwner()) throw Error('Pilot disabled')
  const db = createServiceClient()
  const { data, error } = await db
    .from('cycle_pilot')
    .select('revision,payload,alerts_enabled')
    .eq('founder_id', owner)
    .single()
  if (error || !data) throw Error('Private pilot not provisioned')
  return data as unknown as Row
}
async function save(owner: string, row: Row) {
  const { data, error } = await createServiceClient()
    .from('cycle_pilot')
    .update({ payload: row.payload, revision: row.revision + 1 })
    .eq('founder_id', owner)
    .eq('revision', row.revision)
    .select('revision')
    .single()
  if (error || !data) throw Error('Review changed. Refresh before deciding.')
}
export async function record(form: FormData) {
  const owner = await founder()
  const row = await load(owner)
  if (String(row.revision) !== form.get('revision')) throw Error('Review changed')
  if (String(form.get('action')).startsWith('outline-')) {
    recordOutline(row.payload, owner, form)
    await save(owner, row)
    return
  }
  decide(
    row.payload,
    owner,
    String(form.get('target')),
    String(form.get('hash')),
    String(form.get('action')) as Decision['action'],
  )
  tick(row.payload, Date.now(), Date.now)
  await save(owner, row)
}
