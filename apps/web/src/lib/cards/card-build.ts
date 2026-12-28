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
      return { status: 'failed' }
    }
    const row = (data as { contact_id: string | null; card_slug: string; created: boolean }[] | null)?.[0]
    if (!row?.card_slug) {
      console.error(`[cards/build] order ${orderId} not built: empty answer`)
      return { status: 'failed' }
    }
    return { status: 'built', slug: row.card_slug, contactId: row.contact_id, created: row.created }
  } catch (err) {
    console.error(`[cards/build] order ${orderId} not built:`, err instanceof Error ? err.message : 'unknown error')
    return { status: 'failed' }
  } finally {
    clearTimeout(timer)
  }
}

export interface RepairSummary {
  status: 'ok' | 'partial' | 'not_applied'
  waiting: number
  built: number
  failed: number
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
    if (NOT_APPLIED.has(error.code)) return { status: 'not_applied', waiting: 0, built: 0, failed: 0 }
    throw new Error(`unbuilt card orders read failed: ${error.code || 'no code'}`)
  }
  const rows = (data ?? []) as unknown as UnbuiltRow[]
  const summary: RepairSummary = { status: 'ok', waiting: rows.length, built: 0, failed: 0 }
  if (rows.length > 0) {
    // Marked before the work, so a run that is cut short still moves on next time. Not fatal: the builds matter more than the order.
    const { error: markError } = await admin.from('card_orders').update({ card_build_attempted_at: new Date(now).toISOString() }).in('id', rows.map((r) => r.id))
    if (markError) console.error('[cards/build] could not record the attempt:', markError.code)
  }
  for (const row of rows) {
    const result = await buildCardForOrder(admin, row.id)
    if (result.status === 'built') {
      summary.built++
      continue
    }
    summary.failed++
    const intake = Array.isArray(row.card_order_intakes) ? row.card_order_intakes[0] : row.card_order_intakes
    if (!row.card_build_alerted_at && intake && now - Date.parse(intake.created_at) > ALERT_AFTER_MS) await alertOnce(admin, row)
  }
  if (summary.failed > 0) summary.status = 'partial'
  return summary
}

/** One email per stuck order. The mark is written after the send, so a failed send is tried again on the next run. */
async function alertOnce(admin: Admin, order: UnbuiltRow): Promise<void> {
  try {
    const line = `Order ${order.id} is paid and the buyer's details are stored, but the CRM client and draft card could not be made. It is being retried every 15 minutes. See /founder/card-orders.`
    const id = await sendEmail({
      to: { email: leadAlertEmailTo() },
      from: { email: mailtrapFromEmail(), name: 'Unite-Group orders' },
      subject: `${order.livemode ? '' : '[TEST] '}Card order needs you`,
      text: line,
      html: `<p>${line}</p>`,
      categories: ['card-build-alert'],
    })
    if (id === null) return
    const { error } = await admin.from('card_orders').update({ card_build_alerted_at: new Date().toISOString() }).eq('id', order.id)
    if (error) console.error('[cards/build] could not mark the alert as sent:', error.code)
  } catch (err) {
    console.error('[cards/build] alert failed:', err instanceof Error ? err.message : 'unknown error')
  }
}
