// The double is only worth relying on if it behaves as its header says.
import { describe, it, expect } from 'vitest'
import { createMemoryDb } from './cc-memory-db'

const open = () => { const db = createMemoryDb(); return { db, client: db.client as any } }

describe('cc-memory-db', () => {
  it('changes updated_at on every task update and applies every filter', async () => {
    const { db, client } = open()
    const before = db.seed('cc_tasks', { id: 't1', founder_id: 'f1', status: 'queued', metadata: { a: { b: '1' } } })
    db.seed('cc_tasks', { id: 't2', founder_id: 'f1', status: 'queued', metadata: {} })

    const stale = await client.from('cc_tasks').update({ status: 'done' }).eq('id', 't1').eq('updated_at', 'old').select('*')
    expect(stale.data).toEqual([])
    const fresh = await client.from('cc_tasks').update({ status: 'done' })
      .eq('id', 't1').eq('updated_at', before.updated_at).eq('metadata->a->>b', '1').select('*')
    expect(fresh.data).toHaveLength(1)
    expect(fresh.data[0].updated_at).not.toBe(before.updated_at)
    expect(db.rows('cc_tasks').map((row) => row.status)).toEqual(['done', 'queued'])
  })

  it('orders, limits and matches lists', async () => {
    const { db, client } = open()
    for (const [id, priority] of [['a', 'P2'], ['b', 'P0'], ['c', 'P1']]) db.seed('cc_tasks', { id, priority })
    const { data } = await client.from('cc_tasks').select('*').in('id', ['a', 'b', 'c']).order('priority', { ascending: true }).limit(2)
    expect(data.map((row: { id: string }) => row.id)).toEqual(['b', 'c'])
  })

  it('answers a repeated key with 23505, a missing row with PGRST116, and times with +00:00', async () => {
    const { db, client } = open()
    const row = { id: 'a1', founder_id: 'f1', at: '2026-12-25T01:00:00.000Z' }
    const first = await client.from('cc_approvals').insert(row).select('*').single()
    expect(first.data.at).toBe('2026-12-25T01:00:00.000+00:00')
    expect((await client.from('cc_approvals').insert(row).select('*').single()).error.code).toBe('23505')
    expect(db.rows('cc_approvals')).toHaveLength(1)
    expect((await client.from('cc_approvals').select('*').eq('id', 'none').single()).error.code).toBe('PGRST116')
  })

  it('hands out copies', async () => {
    const { db, client } = open()
    db.seed('cc_tasks', { id: 't1', metadata: { a: 1 } })
    const { data } = await client.from('cc_tasks').select('*').eq('id', 't1').single()
    data.metadata.a = 2
    expect(db.rows('cc_tasks')[0].metadata).toEqual({ a: 1 })
  })

  it('throws on what the real tables would not allow or have', () => {
    const { client } = open()
    expect(() => client.from('nope')).toThrow(/unknown table/)
    expect(() => client.from('cc_approvals').update({ note: 'x' })).toThrow(/cannot be updated/)
    expect(() => client.from('cc_tasks').select('*').eq('workspace_id', 'x')).toThrow(/unknown column/)
  })

  it('fails the named call, before or after the write, once', async () => {
    const { db, client } = open()
    db.failNext('cc_approvals', 'insert')
    expect((await client.from('cc_approvals').insert({ id: 'a1' }).select('*').single()).error).toBeTruthy()
    expect(db.rows('cc_approvals')).toHaveLength(0)
    db.failNext('cc_approvals', 'insert', { afterWrite: true, matches: (values) => values.id === 'a2' })
    expect((await client.from('cc_approvals').insert({ id: 'a1' }).select('*').single()).error).toBeNull()
    expect((await client.from('cc_approvals').insert({ id: 'a2' }).select('*').single()).error).toBeTruthy()
    expect(db.rows('cc_approvals')).toHaveLength(2)
  })
})
