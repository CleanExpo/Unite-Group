import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'

import { cardOrderState, loadCardOrders } from '../order-list'
import { getOwnedCard } from '../published'

function client(tables: Record<string, { data: unknown; error?: unknown }>) {
  const eqs: unknown[][] = []
  return {
    eqs,
    db: {
      from: vi.fn((t: string) => {
        const answer = async () => ({ error: null, ...tables[t] })
        const chain: Record<string, unknown> = { limit: answer, maybeSingle: answer }
        for (const m of ['select', 'in', 'order']) chain[m] = () => chain
        chain.eq = (...a: unknown[]) => (eqs.push([t, ...a]), chain)
        return chain
      }),
    } as unknown as SupabaseClient,
  }
}

describe('cardOrderState', () => {
  it.each([
    [{ hasIntake: false, slug: null, contactId: null }, 'awaiting_details'],
    [{ hasIntake: true, slug: null, contactId: null }, 'building'],
    [{ hasIntake: true, slug: 'a', contactId: null }, 'check_email'],
    [{ hasIntake: true, slug: 'a', contactId: 'c' }, 'draft_ready'],
  ])('%j is %s', (order, state) => expect(cardOrderState(order)).toBe(state))
})

describe('loadCardOrders', () => {
  it('shows the intake name over the Stripe name, marks tests, and asks only for this founder', async () => {
    const { db, eqs } = client({
      card_orders: { data: [{ id: 'o', created_at: '2026-12-29T00:00:00Z', tier: 'ready', livemode: false, customer_name: 'CARD HOLDER', contact_id: 'c', card_slug: 's', card_order_intakes: { name: 'Sample Client', business: 'Co' } }] },
    })
    expect(await loadCardOrders(db, 'founder-1')).toEqual([
      { id: 'o', paidAt: '2026-12-29T00:00:00Z', name: 'Sample Client', business: 'Co', tier: 'ready', test: true, state: 'draft_ready', contactId: 'c', slug: 's' },
    ])
    expect(eqs).toContainEqual(['card_orders', 'founder_id', 'founder-1'])
  })

  it('still lists the orders before the migration adds the two columns', async () => {
    const seen: string[] = []
    const chain: Record<string, unknown> = {
      select: (columns: string) => (seen.push(columns), chain),
      limit: async () => seen.length === 1
        ? { data: null, error: { code: '42703' } }
        : { data: [{ id: 'o', created_at: '2026-12-29T00:00:00Z', tier: 'ready', livemode: true, customer_name: 'CARD HOLDER', card_order_intakes: { name: 'Sample Client', business: null } }], error: null },
    }
    for (const m of ['eq', 'in', 'order']) chain[m] = () => chain
    const orders = await loadCardOrders({ from: () => chain } as unknown as SupabaseClient, 'founder-1')
    expect(orders).toMatchObject([{ id: 'o', state: 'building', contactId: null, slug: null }])
    expect(seen[1]).not.toContain('card_slug')
  })

  it('throws when the read fails, so it never looks like no orders', async () => {
    await expect(loadCardOrders(client({ card_orders: { data: null, error: { code: '42501' } } }).db, 'f')).rejects.toThrow('42501')
  })
})

describe('getOwnedCard', () => {
  const profile = { card_slug: 'sample-client', display_name: 'Sample Client', role_title: null, business_name: null, email: null, phone: null, service_area: null, published_at: null }

  it('returns a draft to its owner', async () => {
    const { db, eqs } = client({ card_owners: { data: { card_slug: 'sample-client' } }, card_profiles: { data: profile } })
    const owned = await getOwnedCard('sample-client', db, 'founder-1')
    expect(owned?.published).toBe(false)
    expect(owned?.card.displayName).toBe('Sample Client')
    expect(eqs).toContainEqual(['card_owners', 'founder_id', 'founder-1'])
  })

  it('returns nothing for a card someone else owns, even a published one', async () => {
    const { db } = client({ card_owners: { data: null }, card_profiles: { data: { ...profile, published_at: '2026-12-29T00:00:00Z' } } })
    expect(await getOwnedCard('sample-client', db, 'founder-2')).toBeNull()
  })

  it('throws when ownership cannot be read', async () => {
    await expect(getOwnedCard('sample-client', client({ card_owners: { data: null, error: { message: 'down' } } }).db, 'f')).rejects.toThrow('down')
  })
})
