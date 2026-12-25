// UNI-2436: marking a task synced must not undo an approval made at the same time.
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/server', () => ({ getUser: vi.fn(), createClient: vi.fn() }))

import { createClient, getUser } from '@/lib/supabase/server'
import { applyApproval } from '@/lib/command-centre/approvals'
import { claimNextQueuedTask } from '@/lib/command-centre/runner-claim'
import { createMemoryDb, type MemoryDb } from '@/lib/command-centre/__tests__/cc-memory-db'
import { POST } from '../route'

const FOUNDER = '00000000-0000-4000-8000-00000000000f'
const TASK = '00000000-0000-4000-8000-000000000001'
let db: MemoryDb

const sync = async () => {
  const res = await POST(new Request('https://app.test/api/command-centre/control-panel/kanban-sync', {
    method: 'POST', body: JSON.stringify({ taskIds: [TASK], syncedAt: '2026-12-25T00:00:00.000Z' }),
  }))
  return { status: res.status, body: await res.json() }
}
const metadata = () => db.rows('cc_tasks')[0].metadata as Record<string, unknown>

beforeEach(() => {
  db = createMemoryDb()
  db.seed('cc_tasks', {
    id: TASK, founder_id: FOUNDER, external_ref: null, title: 'Tidy the parts list', objective: 'Sort it',
    priority: 'P2', status: 'awaiting_approval', risk_level: 'low', metadata: { kept: true },
  })
  vi.mocked(getUser).mockResolvedValue({ id: FOUNDER } as never)
  vi.mocked(createClient).mockResolvedValue(db.client)
})

describe('kanban sync', () => {
  it('marks an unchanged task and keeps the rest of its metadata', async () => {
    expect((await sync()).body).toMatchObject({ ok: true, taskIds: [TASK] })
    expect(metadata()).toEqual({ kept: true, kanban_synced_at: '2026-12-25T00:00:00.000Z' })
  })

  it('leaves a task that was approved while it was syncing, and says it was not synced', async () => {
    const approved = db.pauseNext('cc_tasks', 'update', () => applyApproval(
      { founderId: FOUNDER, taskId: TASK, decision: 'approve', expectedStatus: 'awaiting_approval' }, db.client,
    ))
    const { status, body } = await sync()

    expect(approved.fired).toBe(true)
    expect(metadata()).toHaveProperty('approvalDecision')
    expect(status).toBe(200)
    expect(body.taskIds).toEqual([])
    expect((await claimNextQueuedTask(db.client, { founderId: FOUNDER, runnerId: 'runner-a' }))?.id).toBe(TASK)
  })

  it('returns 500 when the write fails', async () => {
    db.failNext('cc_tasks', 'update')
    expect(await sync()).toEqual({ status: 500, body: { error: 'cc_update_failed' } })
  })
})
