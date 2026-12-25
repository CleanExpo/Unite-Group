import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/supabase/server', () => ({ getUser: vi.fn() }))
vi.mock('@/lib/command-centre/tasks', () => ({ getTaskById: vi.fn() }))
vi.mock('@/lib/command-centre/approvals', () => ({
  applyApproval: vi.fn().mockResolvedValue({ taskId: 'task-1', decision: 'approve' }),
  // Real decision→status mapping (pure); the route uses it to gate the approval.
  decisionToStatus: (d: string) =>
    d === 'approve' ? 'queued' : d === 'reject' ? 'failed' : d === 'defer' ? 'blocked' : null,
}))

import { getUser } from '@/lib/supabase/server'
import { getTaskById } from '@/lib/command-centre/tasks'
import { applyApproval } from '@/lib/command-centre/approvals'
import { ApprovalSaveError } from '@/lib/command-centre/approval-decision'
import { POST } from '../route'

const params = { params: Promise.resolve({ id: 'task-1' }) }

function req(body: object) {
  return new Request('https://app.test/api/command-centre/queue/task-1/approve', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  })
}

describe('POST /api/command-centre/queue/[id]/approve', () => {
  beforeEach(() => vi.clearAllMocks())

  it('returns 401 when unauthorized', async () => {
    vi.mocked(getUser).mockResolvedValue(null)
    const res = await POST(req({ decision: 'approve' }), params)
    expect(res.status).toBe(401)
  })

  it('returns 400 when decision is invalid', async () => {
    vi.mocked(getUser).mockResolvedValue({ id: 'user-1' } as any)
    const res = await POST(req({ decision: 'invalid' }), params)
    expect(res.status).toBe(400)
  })

  it('returns 404 when task not found', async () => {
    vi.mocked(getUser).mockResolvedValue({ id: 'user-1' } as any)
    vi.mocked(getTaskById).mockResolvedValue(null)
    const res = await POST(req({ decision: 'approve' }), params)
    expect(res.status).toBe(404)
  })

  it('returns 201 on success', async () => {
    vi.mocked(getUser).mockResolvedValue({ id: 'user-1' } as any)
    vi.mocked(getTaskById).mockResolvedValue({ id: 'task-1', status: 'awaiting_approval' } as any)
    const res = await POST(req({ decision: 'approve' }), params)
    expect(res.status).toBe(201)
    const body = await res.json()
    expect(body.decision).toBe('approve')
  })

  it.each([
    ['approve', true, /will not start until you approve it again/],
    ['reject', true, /repeat the same decision/i],
    ['reject', false, /was not applied/],
  ])('tells the founder what happened when a record does not save: %s, applied %s', async (decision, applied, message) => {
    vi.mocked(getUser).mockResolvedValue({ id: 'user-1' } as never)
    vi.mocked(getTaskById).mockResolvedValue({ id: 'task-1', status: 'awaiting_approval' } as never)
    vi.mocked(applyApproval).mockRejectedValueOnce(
      new ApprovalSaveError('task-1', 'decision-1', 'approval', applied, new Error('private database detail')),
    )
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await POST(req({ decision }), params)
    const body = await res.json()
    expect(res.status).toBe(500)
    expect(body.code).toBe('decision_not_saved')
    expect(body.error).toMatch(message)
    expect(JSON.stringify(body)).not.toContain('private database detail')
    expect(logged).toHaveBeenCalledWith(
      expect.anything(), expect.anything(), { taskId: 'task-1', decisionId: 'decision-1', copy: 'approval' },
    )
    logged.mockRestore()
  })

  it.each(['approve', 'reject', 'edit', 'defer'])(
    'refuses generic %s for delivery missions without writing another consent receipt',
    async (decision) => {
      vi.mocked(getUser).mockResolvedValue({ id: 'user-1' } as never)
      vi.mocked(getTaskById).mockResolvedValue({
        id: 'task-1', status: 'awaiting_approval', external_ref: 'delivery:request-1',
        metadata: { delivery: { kind: 'software_delivery', build: { status: 'awaiting_review' } } },
      } as never)
      const res = await POST(req({ decision }), params)
      expect(res.status).toBe(409)
      expect((await res.json()).error).toMatch(/mission decision/i)
      expect(applyApproval).not.toHaveBeenCalled()
    },
  )

  it('keeps the delivery guard when the saved metadata is damaged or removed', async () => {
    vi.mocked(getUser).mockResolvedValue({ id: 'user-1' } as never)
    vi.mocked(getTaskById).mockResolvedValue({
      id: 'task-1', status: 'queued', external_ref: 'delivery:request-1', metadata: {},
    } as never)
    const res = await POST(req({ decision: 'edit', note: 'Do not revoke consent by another route' }), params)
    expect(res.status).toBe(409)
    expect(applyApproval).not.toHaveBeenCalled()
  })

  it('approves a proposed task (matrix-legal proposed → queued)', async () => {
    vi.mocked(getUser).mockResolvedValue({ id: 'user-1' } as any)
    vi.mocked(getTaskById).mockResolvedValue({ id: 'task-1', status: 'proposed' } as any)
    const res = await POST(req({ decision: 'approve' }), params)
    expect(res.status).toBe(201)
    expect(applyApproval).toHaveBeenCalled()
  })

  it('lets a queued task be approved again, which is how a held approval is saved', async () => {
    vi.mocked(getUser).mockResolvedValue({ id: 'user-1' } as never)
    vi.mocked(getTaskById).mockResolvedValue({ id: 'task-1', status: 'queued' } as never)
    const res = await POST(req({ decision: 'approve' }), params)
    expect(res.status).toBe(201)
    expect(applyApproval).toHaveBeenCalledWith(
      expect.objectContaining({ taskId: 'task-1', decision: 'approve', expectedStatus: 'queued' }),
    )
  })

  it.each(['done', 'failed', 'running', 'blocked'])(
    'REJECTS approving a %s task back to queued (UNI-2417 resurrection guard)',
    async (status) => {
      vi.mocked(getUser).mockResolvedValue({ id: 'user-1' } as any)
      vi.mocked(getTaskById).mockResolvedValue({ id: 'task-1', status } as any)
      const res = await POST(req({ decision: 'approve' }), params)
      expect(res.status).toBe(409)
      const body = await res.json()
      expect(body.from).toBe(status)
      expect(body.to).toBe('queued')
      // The illegal promotion must never reach the write path.
      expect(applyApproval).not.toHaveBeenCalled()
    },
  )

  it('allows an edit decision on any status (no status change)', async () => {
    vi.mocked(getUser).mockResolvedValue({ id: 'user-1' } as any)
    vi.mocked(getTaskById).mockResolvedValue({ id: 'task-1', status: 'done' } as any)
    const res = await POST(req({ decision: 'edit' }), params)
    expect(res.status).toBe(201)
    expect(applyApproval).toHaveBeenCalled()
  })

  it('returns 409 when the task status changed under a concurrent write (UNI-2436 TOCTOU)', async () => {
    vi.mocked(getUser).mockResolvedValue({ id: 'user-1' } as any)
    vi.mocked(getTaskById).mockResolvedValue({ id: 'task-1', status: 'awaiting_approval' } as any)
    // The guarded write lost the race: applyApproval reports a conflict.
    vi.mocked(applyApproval).mockResolvedValueOnce({ conflict: true, approval: {}, task: null } as any)
    const res = await POST(req({ decision: 'approve' }), params)
    expect(res.status).toBe(409)
    const body = await res.json()
    expect(body.from).toBe('awaiting_approval')
    expect(body.to).toBe('queued')
  })
})
