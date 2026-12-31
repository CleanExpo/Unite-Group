import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'

import { cardOrderState, loadCardOrders } from '@/lib/card/order-list'
import { getOwnedCard } from '@/lib/card/published'

function client(tables: Record<string, { data: unknown; error?: unknown }>) {
  const eqs: unknown[][] = []
  return {
    eqs,
    db: {
      from: vi.fn((t: string) => {
        const answer = async () => ({ error: null, ...tables[t] })
        const chain: Record<string, unknown> = { limit: answer, maybeSingle: answer }
        for (const m of ['select', 'order']) chain[m] = () => chain
        // the published state is read with .in() last; the orders list goes on to .order().limit()
        chain.in = () => (t === 'card_profiles' ? answer() : chain)
        chain.eq = (...a: unknown[]) => (eqs.push([t, ...a]), chain)
        return chain
      }),
    } as unknown as SupabaseClient,
  }
}

describe('cardOrderState', () => {
  it.each([
    [{ hasIntake: false, card: 'none', retried: true, canBuild: true }, 'awaiting_details'],
    [{ hasIntake: true, card: 'none', retried: true, canBuild: true }, 'building'],
    [{ hasIntake: true, card: 'none', retried: false, canBuild: true }, 'not_retried'],
    [{ hasIntake: true, card: 'none', retried: true, canBuild: false }, 'not_switched_on'],
    [{ hasIntake: true, card: 'draft', retried: false, canBuild: true }, 'draft_ready'],
    [{ hasIntake: true, card: 'published', retried: false, canBuild: true }, 'published'],
    [{ hasIntake: true, card: 'removed', retried: true, canBuild: true }, 'card_removed'],
  ] as const)('%j is %s', (order, state) => expect(cardOrderState(order)).toBe(state))
})

describe('loadCardOrders', () => {
  it('shows the intake name over the Stripe name, marks tests, and asks only for this founder', async () => {
    const { db, eqs } = client({
      card_orders: { data: [{ id: 'o', created_at: '2026-12-29T00:00:00Z', tier: 'ready', livemode: false, customer_name: 'CARD HOLDER', contact_id: 'c', card_slug: 's', card_order_intakes: { name: 'Sample Client', business: 'Co' } }] },
      card_profiles: { data: [{ card_slug: 's', published_at: null }] },
    })
    expect(await loadCardOrders(db, 'founder-1')).toEqual([
      { id: 'o', receivedAt: '2026-12-29T00:00:00Z', name: 'Sample Client', business: 'Co', tier: 'ready', test: true, state: 'draft_ready', clientMissing: false, contactId: 'c', slug: 's' },
    ])
    expect(eqs).toContainEqual(['card_orders', 'founder_id', 'founder-1'])
  })

  it('says a published card is published, a removed one is removed, and names a missing client separately', async () => {
    const order = (id: string, card_slug: string, contact_id: string | null) => ({ id, created_at: '2026-12-29T00:00:00Z', tier: 'ready', livemode: true, customer_name: null, contact_id, card_slug, card_order_intakes: { name: 'Sample Client', business: null } })
    const { db } = client({
      card_orders: { data: [order('1', 'live', 'c'), order('2', 'live-no-client', null), order('3', 'draft-no-client', null), order('4', 'gone', 'c')] },
      card_profiles: { data: [{ card_slug: 'live', published_at: '2026-12-29T01:00:00Z' }, { card_slug: 'live-no-client', published_at: '2026-12-29T01:00:00Z' }, { card_slug: 'draft-no-client', published_at: null }] },
    })
    expect((await loadCardOrders(db, 'f')).map((o) => [o.state, o.clientMissing])).toEqual([['published', false], ['published', true], ['draft_ready', true], ['card_removed', false]])
  })

  it('throws when the cards cannot be read, so a published card is never called a draft', async () => {
    const orders = { data: [{ id: 'o', created_at: '2026-12-29T00:00:00Z', tier: 'ready', livemode: true, customer_name: null, contact_id: 'c', card_slug: 's', card_order_intakes: null }] }
    await expect(loadCardOrders(client({ card_orders: orders, card_profiles: { data: null, error: { code: '57014' } } }).db, 'f')).rejects.toThrow('57014')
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
    expect(orders).toMatchObject([{ id: 'o', state: 'not_switched_on', contactId: null, slug: null }])
    expect(seen[1]).not.toContain('card_slug')
  })

  it('does not promise a retry for a test order the scheduled repair leaves alone', async () => {
    const order = (id: string, livemode: boolean, created_at: string) => ({ id, created_at, tier: 'ready', livemode, customer_name: null, contact_id: null, card_slug: null, card_order_intakes: { name: 'Sample Client', business: null } })
    const { db } = client({ card_orders: { data: [order('old-test', false, '2026-12-01T00:00:00Z'), order('new-test', false, '2026-12-28T00:00:00Z'), order('old-real', true, '2026-12-01T00:00:00Z')] } })
    const states = (await loadCardOrders(db, 'f', Date.parse('2026-12-29T00:00:00Z'))).map((o) => [o.id, o.state])
    expect(states).toEqual([['old-test', 'not_retried'], ['new-test', 'building'], ['old-real', 'building']])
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

  it('returns nothing for a card someone else owns, even a published one, to a founder who owns another card', async () => {
    const tables: Record<string, Record<string, unknown>[]> = {
      card_owners: [{ card_slug: 'sample-client', founder_id: 'founder-1' }, { card_slug: 'other-card', founder_id: 'founder-2' }],
      card_profiles: [{ ...profile, published_at: '2026-12-29T00:00:00Z' }, { ...profile, card_slug: 'other-card' }],
    }
    // obeys its filters, so a lookup that forgets the card or the founder finds a row it should not
    const from = (t: string) => {
      let rows = tables[t]
      const chain = {
        select: () => chain,
        eq: (column: string, value: unknown) => ((rows = rows.filter((r) => r[column] === value)), chain),
        maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
      }
      return chain
    }
    const db = { from } as unknown as SupabaseClient
    expect(await getOwnedCard('sample-client', db, 'founder-2')).toBeNull()
    expect((await getOwnedCard('sample-client', db, 'founder-1'))?.card.slug).toBe('sample-client')
    expect((await getOwnedCard('other-card', db, 'founder-2'))?.card.slug).toBe('other-card')
  })

  it('throws when ownership cannot be read', async () => {
    await expect(getOwnedCard('sample-client', client({ card_owners: { data: null, error: { message: 'down' } } }).db, 'f')).rejects.toThrow('down')
  })
})
