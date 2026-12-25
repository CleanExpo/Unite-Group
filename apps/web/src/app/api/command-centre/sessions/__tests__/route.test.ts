import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/supabase/server', () => ({ getUser: vi.fn(), createClient: vi.fn() }))
vi.mock('@/lib/command-centre/tasks', () => ({ getTaskById: vi.fn() }))
vi.mock('@/lib/command-centre/sessions', () => ({
  listSessionsForTask: vi.fn(),
  startSession: vi.fn(),
  SESSION_SURFACES: ['local', 'vercel', 'codex'],
}))
vi.mock('@/lib/command-centre/runner-heartbeat', () => ({
  loadRunnerHeartbeat: vi.fn(),
}))

import { getUser, createClient } from '@/lib/supabase/server'
import { getTaskById } from '@/lib/command-centre/tasks'
import { listSessionsForTask, startSession } from '@/lib/command-centre/sessions'
import { loadRunnerHeartbeat } from '@/lib/command-centre/runner-heartbeat'
import { createMemoryDb } from '@/lib/command-centre/__tests__/cc-memory-db'
import { GET, POST } from '../route'

function postReq(body: object) {
  return new Request('https://app.test/api/command-centre/sessions', {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

describe('GET /api/command-centre/sessions', () => {
  beforeEach(() => vi.clearAllMocks())

  it('returns 401 when unauthenticated', async () => {
    vi.mocked(getUser).mockResolvedValue(null)
    const res = await GET(new Request('https://app.test/api/command-centre/sessions'))
    expect(res.status).toBe(401)
  })

  it('returns 400 when taskId is missing', async () => {
    vi.mocked(getUser).mockResolvedValue({ id: 'user-1' } as any)
    const res = await GET(new Request('https://app.test/api/command-centre/sessions'))
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toMatch(/taskId/)
  })

  it('returns sessions for the task', async () => {
    vi.mocked(getUser).mockResolvedValue({ id: 'user-1' } as any)
    vi.mocked(listSessionsForTask).mockResolvedValue([{ id: 'sess-1' }] as any)
    vi.mocked(createClient).mockResolvedValue({} as any)
    vi.mocked(loadRunnerHeartbeat).mockResolvedValue({
      state: 'connected',
      source: 'cc_agent_events',
      ageSeconds: 12,
      checkedAt: '2026-08-07T03:00:00.000Z',
    })

    const res = await GET(new Request('https://app.test/api/command-centre/sessions?taskId=task-1'))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.sessions).toHaveLength(1)
    expect(body.runnerHeartbeat).toMatchObject({ state: 'connected', ageSeconds: 12 })
    expect(listSessionsForTask).toHaveBeenCalledWith(expect.objectContaining({ taskId: 'task-1' }))
    expect(loadRunnerHeartbeat).toHaveBeenCalledWith(expect.anything(), 'user-1')
  })
})

describe('POST /api/command-centre/sessions', () => {
  beforeEach(() => vi.clearAllMocks())

  it('returns 401 when unauthenticated', async () => {
    vi.mocked(getUser).mockResolvedValue(null)
    const res = await POST(postReq({ taskId: 'task-1' }))
    expect(res.status).toBe(401)
  })

  it('returns 400 when taskId is missing', async () => {
    vi.mocked(getUser).mockResolvedValue({ id: 'user-1' } as any)
    const res = await POST(postReq({}))
    expect(res.status).toBe(400)
  })

  it('returns 404 when task not found', async () => {
    vi.mocked(getUser).mockResolvedValue({ id: 'user-1' } as any)
    vi.mocked(getTaskById).mockResolvedValue(null)

    const res = await POST(postReq({ taskId: 'task-1' }))
    expect(res.status).toBe(404)
  })

  it('returns 409 when task is not queued', async () => {
    vi.mocked(getUser).mockResolvedValue({ id: 'user-1' } as any)
    vi.mocked(getTaskById).mockResolvedValue({ id: 'task-1', status: 'proposed' } as any)

    const res = await POST(postReq({ taskId: 'task-1' }))
    expect(res.status).toBe(409)
    const body = await res.json()
    expect(body.error).toMatch(/proposed/)
  })

  describe('for a queued task', () => {
    const approvalId = '00000000-0000-4000-8000-000000000001'
    const queued = {
      id: 'task-1', status: 'queued', updated_at: 'read-1',
      metadata: {
        approvalDecision: {
          id: approvalId, decision: 'approve', approver: 'founder', note: null, boardVerdict: null,
          at: '2026-12-24T00:00:00.000Z', fromStatus: 'awaiting_approval', newStatus: 'queued',
        },
      },
    }
    let db: ReturnType<typeof createMemoryDb>
    const saveApproval = () =>
      db.seed('cc_approvals', { id: approvalId, founder_id: 'user-1', task_id: 'task-1', decision: 'approve', approver: 'founder' })
    const start = () => POST(postReq({ taskId: 'task-1', surface: 'local' }))

    beforeEach(() => {
      db = createMemoryDb()
      vi.mocked(getUser).mockResolvedValue({ id: 'user-1' } as never)
      vi.mocked(createClient).mockResolvedValue(db.client)
      vi.mocked(getTaskById).mockReset().mockResolvedValue(queued as never)
      vi.mocked(startSession).mockResolvedValue({ id: 'sess-1', status: 'running' } as never)
    })

    it('starts session and returns 201 when its approval is saved', async () => {
      saveApproval()
      const res = await start()
      expect(res.status).toBe(201)
      expect((await res.json()).session.id).toBe('sess-1')
    })

    it.each([
      ['its approval did not save', queued],
      ['it carries no decision', { ...queued, metadata: {} }],
    ])('returns 409 and starts nothing when %s', async (_name, task) => {
      vi.mocked(getTaskById).mockResolvedValue(task as never)
      const res = await start()
      expect(res.status).toBe(409)
      expect((await res.json()).error).toMatch(/no saved approval.*Approve it again/)
      expect(startSession).not.toHaveBeenCalled()
    })

    it.each([
      ['status', { ...queued, status: 'blocked' }],
      ['row', { ...queued, updated_at: 'read-2' }],
    ])('returns 409 and starts nothing when the %s changes during the check', async (_name, later) => {
      saveApproval()
      vi.mocked(getTaskById).mockReset().mockResolvedValueOnce(queued as never).mockResolvedValue(later as never)
      expect((await start()).status).toBe(409)
      expect(startSession).not.toHaveBeenCalled()
    })

    it('returns 500 and starts nothing when the approval cannot be read', async () => {
      const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
      saveApproval()
      db.failNext('cc_approvals', 'select')
      expect((await start()).status).toBe(500)
      expect(startSession).not.toHaveBeenCalled()
      logged.mockRestore()
    })

    it('leaves a delivery mission to its own approval, as before', async () => {
      vi.mocked(getTaskById).mockResolvedValue({ ...queued, external_ref: 'delivery:request-1', metadata: {} } as never)
      expect((await start()).status).toBe(201)
      expect(db.calls).toEqual([])
    })
  })
})
