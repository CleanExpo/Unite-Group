import type { SupabaseClient } from '@supabase/supabase-js'

import { repairCovers } from '@/lib/cards/card-build'

// The founder's view of paid cards: who paid, whether their details arrived, and the CRM client and draft card made from them.
// Runs on the founder's own signed-in client, so row level security decides what comes back.

export type CardOrderState = 'awaiting_details' | 'building' | 'not_retried' | 'not_switched_on' | 'draft_ready' | 'published' | 'card_removed'

export interface CardOrderRow {
  id: string
  /** When the order reached us. Stripe's own payment time is not stored, and can be earlier. */
  receivedAt: string
  name: string
  business: string | null
  tier: string
  test: boolean
  state: CardOrderState
  /** A card was made and no client is linked. The contact was deleted since, or its email was already somebody's and Stripe did not confirm it; the order does not record which. */
  clientMissing: boolean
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
 * not_retried: a test order too old for the scheduled repair. not_switched_on: the database cannot build cards yet.
 * card_removed: the order names a card whose profile no longer exists.
 */
export function cardOrderState(o: { hasIntake: boolean; card: 'none' | 'draft' | 'published' | 'removed'; retried: boolean; canBuild: boolean }): CardOrderState {
  if (o.card !== 'none') return o.card === 'draft' ? 'draft_ready' : o.card === 'published' ? 'published' : 'card_removed'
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
  const orders = (data ?? []) as unknown as Raw[]
  const slugs = orders.flatMap((o) => (o.card_slug ? [o.card_slug] : []))
  const published = new Map<string, boolean>()
  if (slugs.length > 0) {
    const profiles = await client.from('card_profiles').select('card_slug, published_at').in('card_slug', slugs)
    if (profiles.error) throw new Error(`cards read failed: ${profiles.error.code}`)
    for (const p of profiles.data as { card_slug: string; published_at: string | null }[]) published.set(p.card_slug, p.published_at !== null)
  }
  return orders.map((o) => {
    const live = o.card_slug ? published.get(o.card_slug) : undefined
    const card = !o.card_slug ? 'none' : live === undefined ? 'removed' : live ? 'published' : 'draft'
    const intake = Array.isArray(o.card_order_intakes) ? o.card_order_intakes[0] : o.card_order_intakes
    return {
      id: o.id,
      receivedAt: o.created_at,
      name: intake?.name ?? o.customer_name ?? 'Name not given',
      business: intake?.business ?? null,
      tier: o.tier,
      test: !o.livemode,
      state: cardOrderState({ hasIntake: Boolean(intake), card, canBuild, retried: repairCovers({ livemode: o.livemode, createdAt: o.created_at }, now) }),
      clientMissing: Boolean(o.card_slug) && !o.contact_id,
      contactId: o.contact_id ?? null,
      slug: o.card_slug ?? null,
    }
  })
}
