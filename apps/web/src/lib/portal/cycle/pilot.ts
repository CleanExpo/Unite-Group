import { recordOutline } from '@/lib/portal/cycle/outline'
import { getUser } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getFounderUserId } from '@/lib/auth/founder-user-id'
import { hasPrivateAccess } from '@/lib/auth/private-access'
import { notFound } from 'next/navigation'
import { decide, requestId, tick, type Cycle, type Decision } from './cycle'

import { ClientCycleLedger } from '@/lib/portal/cycle/ledger'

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
const savedRevision = (row: Row) => row.revision + 1
async function save(owner: string, row: Row) {
  const { data, error } = await createServiceClient()
    .from('cycle_pilot')
    .update({ payload: row.payload, revision: savedRevision(row) })
    .eq('founder_id', owner)
    .eq('revision', row.revision)
    .select('revision')
    .single()
  if (error || !data) throw Error('Review changed. Refresh before deciding.')
}

/** The one way to read a form field: present exactly once, as non-empty text. */
function field(form: FormData, name: string) {
  const values = form.getAll(name)
  const [value] = values
  if (values.length !== 1 || typeof value !== 'string' || !value.trim())
    throw Error('Incomplete or repeated form field: ' + name)
  return value
}
function amountCents(raw: string) {
  if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(raw))
    throw Error('Enter dollars and cents')
  const [whole, cents = ''] = raw.split('.')
  return Number(whole) * 100 + Number(cents.padEnd(2, '0'))
}
function financialDecision(row: Row, form: FormData, owner: string) {
  const cycle = row.payload
  const goal = field(form, 'goal')
  const action = field(form, 'action')
  const pending = cycle.pendingCost
  const at = new Date().toISOString()
  const revision = row.revision
  const eventCount = cycle.events.length
  if (action === 'cost-preview') {
    if (pending) throw Error('Resolve the existing request first')
    const extra = amountCents(field(form, 'amount'))
    const { total, key } = ClientCycleLedger.costChange(cycle, goal, extra, 'extra', owner)
    if (!key) throw Error('Missing quote')
    cycle.pendingCost = {
      goal,
      extra,
      total,
      key,
      requestedRevision: savedRevision(row),
      requestedBy: owner,
      requestedAt: at,
      eventCount,
    }
    return
  }
  if (action === 'cost-forecast') {
    const remaining = amountCents(field(form, 'amount'))
    const { total, costs } = ClientCycleLedger.costChange(cycle, goal, remaining, 'forecast', owner)
    cycle.events.push({ method: 'updateCosts', args: [goal, owner, costs] })
    if (pending)
      (cycle.costLog ??= []).push({
        ...pending,
        decision: 'cancelled',
        recordedRevision: savedRevision(row),
        actor: owner,
        at,
        remaining: 0,
      })
    delete cycle.pendingCost
    ;(cycle.costLog ??= []).push({
      goal,
      total,
      extra: 0,
      eventCount,
      remaining,
      recordedRevision: savedRevision(row),
      actor: owner,
      at,
      decision: 'forecast',
    })
    return
  }
  if (!pending || pending.goal !== goal) throw Error('No matching request')
  if (field(form, 'request') !== requestId(pending)) throw Error('Stale commitment')
  if (action === 'cost-cancel') {
    ;(cycle.costLog ??= []).push({
      ...pending,
      decision: 'cancelled',
      recordedRevision: savedRevision(row),
      actor: owner,
      at,
      remaining: 0,
    })
  } else if (action === 'cost-confirm') {
    if (
      !pending.key ||
      pending.requestedBy !== owner ||
      pending.requestedRevision !== revision ||
      pending.eventCount !== eventCount
    )
      throw Error('Stale commitment')
    const { costs, total } = ClientCycleLedger.costChange(
      cycle,
      goal,
      pending.extra,
      'extra',
      owner,
      pending.key,
    )
    if (total !== pending.total) throw Error('Forecast changed')
    cycle.events.push({ method: 'updateCosts', args: [goal, owner, costs] })
    ;(cycle.costLog ??= []).push({
      ...pending,
      decision: 'approved',
      recordedRevision: savedRevision(row),
      actor: owner,
      at,
      remaining: costs.expectedToFinishCents,
    })
  } else throw Error('Unknown private action')
  delete cycle.pendingCost
}
export async function record(form: FormData) {
  const owner = await founder()
  const row = await load(owner)
  if (String(row.revision) !== field(form, 'revision')) throw Error('Review changed')
  const action = field(form, 'action')
  if (action.startsWith('outline-')) {
    recordOutline(row.payload, owner, form)
    await save(owner, row)
    return
  }
  if (action.startsWith('cost-')) {
    financialDecision(row, form, owner)
    await save(owner, row)
    return
  }
  decide(
    row.payload,
    owner,
    field(form, 'target'),
    field(form, 'hash'),
    action as Decision['action'],
  )
  tick(row.payload, Date.now(), Date.now)
  await save(owner, row)
}
