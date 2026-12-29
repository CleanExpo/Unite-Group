// Turn a paid buyer's stored intake into a CRM client and a draft card (UNI-2996 G6).
//
// The database function card_intake_to_client does the work in one transaction and is safe to repeat, so this file only decides when
// to call it: straight after the intake is stored, again if the buyer sends the form twice, and from /api/cron/card-builds for any
// order still unbuilt. An order needs building when it has an intake and no card_slug; that is the only state kept.

import { leadAlertEmailTo, mailtrapFromEmail, sendEmail } from '@/lib/integrations/mailtrap'
import type { createServiceClient } from '@/lib/supabase/service'

type Admin = ReturnType<typeof createServiceClient>

export type CardBuild =
  | { status: 'built'; slug: string; contactId: string | null; created: boolean }
  | { status: 'failed' }
  /** No answer came back, so the database may or may not have finished. Never reported as a failure. */
  | { status: 'unconfirmed' }
  /** The founder-gated migration is not applied yet: intakes keep storing and are built once it is. */
  | { status: 'not_applied' }

/** The buyer is waiting on the intake response, so a slow database must not hold it. The call itself may still finish. */
export const BUILD_TIMEOUT_MS = 5_000
export const REPAIR_BATCH = 50
const DAY_MS = 24 * 60 * 60 * 1000
/** Test orders older than this are left alone, so old test runs never appear in the CRM when this ships. */
export const TEST_ORDER_REPAIR_DAYS = 7
/** An order this long past its intake has had at least two automatic tries. */
export const ALERT_AFTER_MS = 30 * 60 * 1000

const NOT_APPLIED = new Set(['42883', '42703', 'PGRST202', 'PGRST204'])

/** Never throws: the intake is already stored, so a failure here is logged and retried later, never shown to the buyer. */
export async function buildCardForOrder(admin: Admin, orderId: string): Promise<CardBuild> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('timed out')), BUILD_TIMEOUT_MS)
    })
    const { data, error } = await Promise.race([admin.rpc('card_intake_to_client', { p_order_id: orderId }), timeout])
    if (error) {
      if (NOT_APPLIED.has(error.code)) return { status: 'not_applied' }
      // The code only: a database message can carry the buyer's details.
      console.error(`[cards/build] order ${orderId} not built:`, error.code || 'no code')
      return { status: error.code ? 'failed' : 'unconfirmed' }
    }
    const row = (data as { contact_id: string | null; card_slug: string; created: boolean }[] | null)?.[0]
    if (!row?.card_slug) {
      console.error(`[cards/build] order ${orderId} not built: empty answer`)
      return { status: 'failed' }
    }
    return { status: 'built', slug: row.card_slug, contactId: row.contact_id, created: row.created }
  } catch (err) {
    console.error(`[cards/build] order ${orderId} not built:`, err instanceof Error ? err.message : 'unknown error')
    return { status: 'unconfirmed' }
  } finally {
    clearTimeout(timer)
  }
}

export interface RepairSummary {
  status: 'ok' | 'partial' | 'not_applied'
  waiting: number
  built: number
  failed: number
  /** no answer from the database, and the order does not show a card yet */
  unconfirmed: number
}

/** The short number the founder sees for an order, the same in the alert and on the Card orders page. */
export const orderNumber = (id: string) => id.slice(0, 8)

/** Will the scheduled repair pick this order up? The founder's list says so, so both use this one rule. */
export const repairCovers = (o: { livemode: boolean; createdAt: string }, now = Date.now()) =>
  o.livemode || Date.parse(o.createdAt) >= now - TEST_ORDER_REPAIR_DAYS * DAY_MS

/** Did the build finish even though its answer was lost? Only a card on the order counts. */
async function alreadyBuilt(admin: Admin, orderId: string): Promise<boolean> {
  try {
    const { data, error } = await admin.from('card_orders').select('card_slug').eq('id', orderId).maybeSingle()
    return !error && Boolean((data as { card_slug: string | null } | null)?.card_slug)
  } catch {
    return false
  }
}

type UnbuiltRow = { id: string; livemode: boolean; card_build_alerted_at: string | null; card_order_intakes: { created_at: string } | { created_at: string }[] }

/** Build every order whose intake is stored but whose card is not. Throws only when the list itself cannot be read. */
export async function repairUnbuiltCards(admin: Admin, now = Date.now()): Promise<RepairSummary> {
  const { data, error } = await admin
    .from('card_orders')
    .select('id, livemode, card_build_alerted_at, card_order_intakes!inner(created_at)')
    .is('card_slug', null)
    .in('tier', ['ready', 'custom'])
    .or(`livemode.eq.true,created_at.gte.${new Date(now - TEST_ORDER_REPAIR_DAYS * DAY_MS).toISOString()}`)
    // least recently tried first, so orders that keep failing cannot crowd out one that has never been tried
    .order('card_build_attempted_at', { ascending: true, nullsFirst: true })
    .order('created_at', { ascending: true })
    .limit(REPAIR_BATCH)
  if (error) {
    if (NOT_APPLIED.has(error.code)) return { status: 'not_applied', waiting: 0, built: 0, failed: 0, unconfirmed: 0 }
    throw new Error(`unbuilt card orders read failed: ${error.code || 'no code'}`)
  }
  const rows = (data ?? []) as unknown as UnbuiltRow[]
  const summary: RepairSummary = { status: 'ok', waiting: rows.length, built: 0, failed: 0, unconfirmed: 0 }
  for (const row of rows) {
    // Marked one at a time as each is started, so a run that is cut short leaves the orders it never reached at the front of the next
    // one. Not fatal: the builds matter more than the order.
    const { error: markError } = await admin.from('card_orders').update({ card_build_attempted_at: new Date().toISOString() }).eq('id', row.id)
    if (markError) console.error('[cards/build] could not record the attempt:', markError.code)
    const result = await buildCardForOrder(admin, row.id)
    if (result.status === 'built' || (await alreadyBuilt(admin, row.id))) {
      summary.built++
      continue
    }
    if (result.status === 'unconfirmed') summary.unconfirmed++
    else summary.failed++
    const intake = Array.isArray(row.card_order_intakes) ? row.card_order_intakes[0] : row.card_order_intakes
    if (!row.card_build_alerted_at && intake && now - Date.parse(intake.created_at) > ALERT_AFTER_MS) await alertOnce(admin, row)
  }
  if (summary.failed + summary.unconfirmed > 0) summary.status = 'partial'
  return summary
}

/**
 * One email per stuck order. The order is claimed first, in one statement that only an order with no card and no earlier alert can
 * pass, so of two runs at once only one sends. A send that fails, or a claim whose answer was lost, gives the claim back, and the next
 * run tries again. Giving back matches this run's own claim time, so it can never undo another run's.
 */
async function alertOnce(admin: Admin, order: UnbuiltRow): Promise<void> {
  const claimedAt = new Date().toISOString()
  try {
    const { data, error: claimError } = await admin
      .from('card_orders')
      .update({ card_build_alerted_at: claimedAt })
      .eq('id', order.id)
      .is('card_build_alerted_at', null)
      .is('card_slug', null)
      .select('id')
    if (claimError) throw new Error(`could not claim it: ${claimError.code || 'no code'}`)
    if ((data ?? []).length === 0) return
    const line = `Card order ${orderNumber(order.id)} is paid and the buyer's details are stored, but it had no card linked when it was last checked. The system keeps trying. See /founder/card-orders for where it is now.`
    const id = await sendEmail({
      to: { email: leadAlertEmailTo() },
      from: { email: mailtrapFromEmail(), name: 'Unite-Group orders' },
      subject: `${order.livemode ? '' : '[TEST] '}Card order needs you`,
      text: line,
      html: `<p>${line}</p>`,
      categories: ['card-build-alert'],
    })
    if (id !== null) return
  } catch (err) {
    console.error('[cards/build] alert failed:', err instanceof Error ? err.message : 'unknown error')
  }
  try {
    const { error } = await admin.from('card_orders').update({ card_build_alerted_at: null }).eq('id', order.id).eq('card_build_alerted_at', claimedAt)
    if (error) console.error('[cards/build] could not give the alert back:', error.code)
  } catch (err) {
    console.error('[cards/build] could not give the alert back:', err instanceof Error ? err.message : 'unknown error')
  }
}
