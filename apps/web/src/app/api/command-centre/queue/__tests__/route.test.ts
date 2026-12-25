import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/supabase/server', () => ({ getUser: vi.fn(), createClient: vi.fn() }))
vi.mock('@/lib/command-centre/tasks', () => ({ listTasks: vi.fn() }))

import { createClient, getUser } from '@/lib/supabase/server'
import { listTasks } from '@/lib/command-centre/tasks'
import { createMemoryDb } from '@/lib/command-centre/__tests__/cc-memory-db'
import { GET } from '../route'

describe('GET /api/command-centre/queue', () => {
  beforeEach(() => vi.clearAllMocks())

  it('returns 401 when unauthenticated', async () => {
    vi.mocked(getUser).mockResolvedValue(null)
    const res = await GET(new Request('https://app.test/api/command-centre/queue'))
    expect(res.status).toBe(401)
  })

  it('returns tasks list', async () => {
    vi.mocked(getUser).mockResolvedValue({ id: 'user-1' } as any)
    vi.mocked(listTasks).mockResolvedValue([{ id: 'task-1', status: 'queued' }] as any)

    const res = await GET(new Request('https://app.test/api/command-centre/queue'))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.tasks).toHaveLength(1)
    expect(listTasks).toHaveBeenCalledWith(expect.objectContaining({ founderId: 'user-1' }))
  })

  describe('approval state', () => {
    const decision = (id: string, made: string, newStatus: string) => ({
      approvalDecision: {
        id, decision: made, approver: 'founder', note: null, boardVerdict: null,
        at: '2026-12-24T00:00:00.000Z', fromStatus: 'awaiting_approval', newStatus,
      },
    })
    const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
    const tasks = [
      { id: 'saved', status: 'queued', metadata: decision(id(1), 'approve', 'queued') },
      { id: 'unsaved', status: 'queued', metadata: decision(id(2), 'approve', 'queued') },
      { id: 'never', status: 'queued', metadata: {} },
      { id: 'rejected', status: 'failed', metadata: decision(id(3), 'reject', 'failed') },
      { id: 'run-failed', status: 'failed', metadata: decision(id(1), 'approve', 'queued') },
      { id: 'waiting', status: 'awaiting_approval', metadata: {} },
      { id: 'mission', status: 'queued', external_ref: 'delivery:request-1', metadata: {} },
    ]
    let db: ReturnType<typeof createMemoryDb>
    const states = async () => {
      const res = await GET(new Request('https://app.test/api/command-centre/queue'))
      expect(res.status).toBe(200)
      const body = await res.json()
      return Object.fromEntries(body.tasks.map((task: { id: string; approvalState?: unknown }) => [task.id, task.approvalState]))
    }
    beforeEach(() => {
      db = createMemoryDb()
      db.seed('cc_approvals', { id: id(1), founder_id: 'user-1', task_id: 'saved', decision: 'approve', approver: 'founder' })
      vi.mocked(getUser).mockResolvedValue({ id: 'user-1' } as never)
      vi.mocked(listTasks).mockResolvedValue(tasks as never)
      vi.mocked(createClient).mockResolvedValue(db.client)
    })

    it('marks each ordinary task saved or held, in one lookup', async () => {
      expect(await states()).toEqual({
        saved: { state: 'saved', decision: 'approve' },
        unsaved: { state: 'held', decision: 'approve' },
        never: { state: 'held', decision: 'approve' },
        rejected: { state: 'held', decision: 'reject' },
      })
      expect(db.calls).toEqual([{ table: 'cc_approvals', op: 'select' }])
    })

    it('still lists the tasks, as unknown and never saved, when the check fails', async () => {
      const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
      db.failNext('cc_approvals', 'select')
      expect(await states()).toEqual({
        saved: { state: 'unknown', decision: 'approve' },
        unsaved: { state: 'unknown', decision: 'approve' },
        never: { state: 'unknown', decision: 'approve' },
        rejected: { state: 'unknown', decision: 'reject' },
      })
      expect(logged).toHaveBeenCalledOnce()
      logged.mockRestore()
    })
  })

  it('passes status filter when valid', async () => {
    vi.mocked(getUser).mockResolvedValue({ id: 'user-1' } as any)
    vi.mocked(listTasks).mockResolvedValue([] as any)

    await GET(new Request('https://app.test/api/command-centre/queue?status=proposed'))
    expect(listTasks).toHaveBeenCalledWith(expect.objectContaining({ status: 'proposed' }))
  })

  it('ignores invalid status filter', async () => {
    vi.mocked(getUser).mockResolvedValue({ id: 'user-1' } as any)
    vi.mocked(listTasks).mockResolvedValue([] as any)

    await GET(new Request('https://app.test/api/command-centre/queue?status=garbage'))
    expect(listTasks).toHaveBeenCalledWith(expect.objectContaining({ status: undefined }))
  })

  it('returns 500 on list error', async () => {
    vi.mocked(getUser).mockResolvedValue({ id: 'user-1' } as any)
    vi.mocked(listTasks).mockRejectedValue(new Error('DB down'))

    const res = await GET(new Request('https://app.test/api/command-centre/queue'))
    expect(res.status).toBe(500)
  })
})
