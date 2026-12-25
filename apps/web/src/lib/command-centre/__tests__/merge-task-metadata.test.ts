// src/lib/command-centre/__tests__/merge-task-metadata.test.ts
import { describe, it, expect, vi } from 'vitest'
import { mergeTaskMetadata } from '../tasks'
import { createMemoryDb } from './cc-memory-db'

function clientReturning(existing: unknown, updated: unknown) {
  const single = vi.fn().mockResolvedValueOnce({ data: existing, error: null }) // getTaskById read
                       .mockResolvedValueOnce({ data: updated, error: null })  // update write
  const chain: Record<string, unknown> = {}
  chain.from = vi.fn(() => chain); chain.select = vi.fn(() => chain)
  chain.update = vi.fn(() => chain); chain.eq = vi.fn(() => chain); chain.single = single
  return { chain, single }
}

describe('mergeTaskMetadata', () => {
  it('refuses legacy metadata writes for delivery missions, including a damaged envelope', async () => {
    const existing = { id: 't1', founder_id: 'u1', external_ref: 'delivery:stable-id', metadata: {} }
    const { chain } = clientReturning(existing, existing)
    await expect(mergeTaskMetadata({ founderId: 'u1', taskId: 't1', patch: { delivery: null } }, chain as never)).rejects.toThrow(/delivery/i)
    expect(chain.update).not.toHaveBeenCalled()
  })
  it('shallow-merges patch into existing metadata and returns the row', async () => {
    const db = createMemoryDb()
    db.seed('cc_tasks', { id: 't1', founder_id: 'u1', external_ref: null, status: 'proposed', metadata: { a: 1 } })
    const res = await mergeTaskMetadata({ founderId: 'u1', taskId: 't1', patch: { b: 2 } }, db.client)
    expect(res?.metadata).toEqual({ a: 1, b: 2 })
    expect(db.rows('cc_tasks')[0].metadata).toEqual({ a: 1, b: 2 })
  })

  it('throws, rather than reporting a missing task, when other writes keep reaching it first', async () => {
    const db = createMemoryDb()
    db.seed('cc_tasks', { id: 't1', founder_id: 'u1', external_ref: null, status: 'proposed', metadata: {} })
    const merge = (patch: Record<string, unknown>) => mergeTaskMetadata({ founderId: 'u1', taskId: 't1', patch }, db.client)
    let interruptions = 0
    const arm = () => {
      db.pauseNext('cc_tasks', 'update', async () => {
        interruptions += 1
        await merge({ [`other${interruptions}`]: true })
        if (interruptions < 3) arm()
      })
    }
    arm()
    await expect(merge({ mine: true })).rejects.toThrow(/kept changing/)
    expect(interruptions).toBe(3)
    expect(db.rows('cc_tasks')[0].metadata).toEqual({ other1: true, other2: true, other3: true })
  })

  it('returns null when the task does not exist', async () => {
    const { chain } = clientReturning(null, null)
    const res = await mergeTaskMetadata({ founderId: 'u1', taskId: 'missing', patch: { b: 2 } }, chain as never)
    expect(res).toBeNull()
  })
})
