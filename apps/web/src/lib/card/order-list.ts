import type { SupabaseClient } from '@supabase/supabase-js'

import { repairCovers } from '@/lib/cards/card-build'

// The founder's view of paid cards: who paid, whether their details arrived, and the CRM client and draft card made from them.
// Runs on the founder's own signed-in client, so row level security decides what comes back.

export type CardOrderState = 'awaiting_details' | 'building' | 'not_retried' | 'not_switched_on' | 'no_client' | 'draft_ready'

export interface CardOrderRow {
  id: string
  paidAt: string
  name: string
  business: string | null
  tier: string
  test: boolean
  state: CardOrderState
  contactId: string | null
  slug: string | null
}

interface Raw {
  id: string
  created_at: string
  tier: string
  livemode: boolean
  customer_name: string | null
  contact_id?: string | null
  card_slug?: string | null
  card_order_intakes: { name: string; business: string | null } | { name: string; business: string | null }[] | null
}

/**
 * no_client: a draft exists with no client linked. Either the contact was deleted since, or the form's email already belonged to one and
 * Stripe did not confirm it; the order does not record which. not_retried: a test order too old for the scheduled repair.
 * not_switched_on: the database cannot build cards yet.
 */
export function cardOrderState(o: { hasIntake: boolean; slug: string | null; contactId: string | null; retried: boolean; canBuild: boolean }): CardOrderState {
  if (o.slug) return o.contactId ? 'draft_ready' : 'no_client'
  if (!o.hasIntake) return 'awaiting_details'
  if (!o.canBuild) return 'not_switched_on'
  return o.retried ? 'building' : 'not_retried'
}

const BASE = 'id, created_at, tier, livemode, customer_name, card_order_intakes(name, business)'

/** A failed read throws, so it can never look like "no orders". */
export async function loadCardOrders(client: SupabaseClient, founderId: string, now = Date.now()): Promise<CardOrderRow[]> {
  const read = (columns: string) =>
    client
      .from('card_orders')
      .select(columns)
      .eq('founder_id', founderId)
      .in('tier', ['ready', 'custom'])
      .order('created_at', { ascending: false })
      .limit(200)
  let { data, error } = await read(`${BASE}, contact_id, card_slug`)
  // The app can go out before its founder-gated migration: until the two columns exist, show the orders without a card.
  const canBuild = error?.code !== '42703'
  if (!canBuild) ({ data, error } = await read(BASE))
  if (error) throw new Error(`card orders read failed: ${error.code}`)
  return ((data ?? []) as unknown as Raw[]).map((o) => {
    const intake = Array.isArray(o.card_order_intakes) ? o.card_order_intakes[0] : o.card_order_intakes
    return {
      id: o.id,
      paidAt: o.created_at,
      name: intake?.name ?? o.customer_name ?? 'Name not given',
      business: intake?.business ?? null,
      tier: o.tier,
      test: !o.livemode,
      state: cardOrderState({ hasIntake: Boolean(intake), slug: o.card_slug ?? null, contactId: o.contact_id ?? null, canBuild, retried: repairCovers({ livemode: o.livemode, createdAt: o.created_at }, now) }),
      contactId: o.contact_id ?? null,
      slug: o.card_slug ?? null,
    }
  })
}
