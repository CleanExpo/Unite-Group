import { describe, it, expect, vi } from 'vitest'
import {
  decisionToStatus,
  recordApproval,
  listApprovalsForTask,
  applyApproval,
  CC_APPROVALS_TABLE,
  type ApprovalDecision,
} from '@/lib/command-centre/approvals'
import type { SupabaseLike } from '@/lib/command-centre/tasks'
import { createMemoryDb } from './cc-memory-db'

// Recording mock supporting insert/select/update chains, with per-table results.
function makeMock(resultsByTable: Record<string, { data: unknown; error: { message: string } | null }>) {
  const calls: Array<{
    table: string
    op: 'insert' | 'select' | 'update'
    inserted?: unknown
    eqs: Array<[string, unknown]>
    order?: [string, { ascending: boolean }]
    limit?: number
  }> = []

  const resFor = (table: string) => resultsByTable[table] ?? { data: {}, error: null }

  const client = {
    from(table: string) {
      const record: (typeof calls)[number] = { table, op: 'select', eqs: [] }
      calls.push(record)
      const result = resFor(table)

      const single = () => Promise.resolve(result)
      const limit = (n: number) => {
        record.limit = n
        return Promise.resolve(result)
      }
      const order = (column: string, opts: { ascending: boolean }) => {
        record.order = [column, opts]
        return { limit }
      }
      const eqChain = {
        eq(column: string, value: unknown) {
          record.eqs.push([column, value])
          return eqChain
        },
        order,
        limit,
        single,
      }

      return {
        insert(values: unknown) {
          record.op = 'insert'
          record.inserted = values
          return { select: () => ({ single }) }
        },
        update(values: unknown) {
          record.op = 'update'
          record.inserted = values
          // Chain any number of .eq() then a terminal .select() that resolves to
          // an ARRAY — mirrors updateTaskStatusGuarded (WHERE founder_id AND id
          // AND status, .select('*') returning rows). The guard reads rows[0].
          const updateChain = {
            eq(column: string, value: unknown) {
              record.eqs.push([column, value])
              return updateChain
            },
            select: () => {
              const rows = Array.isArray(result.data)
                ? result.data
                : result.data == null
                  ? []
                  : [result.data]
              return Promise.resolve({ data: rows, error: result.error })
            },
          }
          return updateChain
        },
        select() {
          return {
            eq(column: string, value: unknown) {
              record.eqs.push([column, value])
              return eqChain
            },
          }
        },
      }
    },
  }

  return { client: client as unknown as SupabaseLike, calls }
}

describe('decisionToStatus', () => {
  it('maps each decision to the right task status', () => {
    expect(decisionToStatus('approve')).toBe('queued')
    expect(decisionToStatus('reject')).toBe('failed')
    expect(decisionToStatus('defer')).toBe('blocked')
    expect(decisionToStatus('edit')).toBeNull()
  })
})

describe('recordApproval', () => {
  it('inserts a founder-scoped row into cc_approvals with defaults', async () => {
    const approvalRow = { id: 'a1', founder_id: 'f1', task_id: 't1', decision: 'approve', approver: 'founder', note: null, at: 'now' }
    const { client, calls } = makeMock({ [CC_APPROVALS_TABLE]: { data: approvalRow, error: null } })

    const result = await recordApproval({ founderId: 'f1', taskId: 't1', decision: 'approve' }, client)

    expect(result).toEqual(approvalRow)
    expect(calls[0].table).toBe('cc_approvals')
    expect(calls[0].op).toBe('insert')
    expect(calls[0].inserted).toMatchObject({ founder_id: 'f1', task_id: 't1', decision: 'approve', approver: 'founder', note: null })
  })

  it('throws a named error when the insert fails', async () => {
    const { client } = makeMock({ [CC_APPROVALS_TABLE]: { data: null, error: { message: 'boom' } } })
    await expect(recordApproval({ founderId: 'f1', taskId: 't1', decision: 'reject' }, client)).rejects.toThrow(/recordApproval failed: boom/)
  })
})

describe('listApprovalsForTask', () => {
  it('queries cc_approvals scoped by founder + task, newest first', async () => {
    const rows = [{ id: 'a2' }, { id: 'a1' }]
    const { client, calls } = makeMock({ [CC_APPROVALS_TABLE]: { data: rows, error: null } })

    const result = await listApprovalsForTask({ founderId: 'f1', taskId: 't1' }, client)

    expect(result).toEqual(rows)
    expect(calls[0].eqs).toEqual([['founder_id', 'f1'], ['task_id', 't1']])
    expect(calls[0].order).toEqual(['at', { ascending: false }])
    expect(calls[0].limit).toBe(50)
  })
})

describe('applyApproval', () => {
  function setUp(values: Record<string, unknown> = {}) {
    const db = createMemoryDb()
    db.seed('cc_tasks', { id: 't1', founder_id: 'f1', status: 'awaiting_approval', external_ref: null, metadata: { kept: 1 }, ...values })
    return db
  }

  it('approve → records approval, transitions task to queued, appends event', async () => {
    const db = setUp()

    const { approval, task, conflict } = await applyApproval({ founderId: 'f1', taskId: 't1', decision: 'approve' }, db.client)

    expect(conflict).toBe(false)
    expect(approval).toEqual(db.rows('cc_approvals')[0])
    expect(approval).toMatchObject({ founder_id: 'f1', task_id: 't1', decision: 'approve', approver: 'founder', note: null })
    // the status and the decision land in the same write, beside what was there
    expect(task).toEqual(db.rows('cc_tasks')[0])
    expect(task).toMatchObject({
      status: 'queued',
      metadata: {
        kept: 1,
        approvalDecision: { id: approval?.id, decision: 'approve', fromStatus: 'awaiting_approval', newStatus: 'queued' },
      },
    })
    expect(db.calls.filter((call) => call.table === 'cc_tasks' && call.op === 'update')).toHaveLength(1)
    // an immutable 'approved' event was appended, and the approval row is last
    expect(db.rows('cc_task_events')).toMatchObject([{ type: 'approved', founder_id: 'f1', task_id: 't1', actor: 'founder' }])
    expect(db.calls.at(-1)).toEqual({ table: 'cc_approvals', op: 'insert' })
  })

  it('edit → records approval + event but does NOT transition the task', async () => {
    const db = setUp()

    const { task } = await applyApproval({ founderId: 'f1', taskId: 't1', decision: 'edit' as ApprovalDecision }, db.client)

    expect(task).toBeNull()
    expect(db.calls.some((call) => call.table === 'cc_tasks')).toBe(false)
    expect(db.rows('cc_task_events')).toHaveLength(1)
  })

  // UNI-2378 E2E finding 3 — the decision event carries the persisted Senior
  // Board verdict it was made against (null when no board review ran).
  it.each([['HOLD'], [null]])('records the board verdict %s in the audit event payload', async (boardVerdict) => {
    const db = setUp()

    await applyApproval({ founderId: 'f1', taskId: 't1', decision: 'approve', boardVerdict }, db.client)

    expect(db.rows('cc_task_events')[0].payload).toMatchObject({
      decision: 'approve', new_status: 'queued', board_verdict: boardVerdict,
    })
  })

  // UNI-2436 — the write only lands while the task is exactly as it was read, so
  // no approval or event is recorded for a transition that did not happen.
  it('surfaces a conflict and records nothing when the task no longer holds expectedStatus (UNI-2436 TOCTOU)', async () => {
    const db = setUp({ status: 'blocked' })

    const result = await applyApproval(
      { founderId: 'f1', taskId: 't1', decision: 'approve', expectedStatus: 'awaiting_approval' }, db.client,
    )

    expect(result).toEqual({ approval: null, task: null, conflict: true })
    expect(db.calls).toEqual([{ table: 'cc_tasks', op: 'select' }])
  })

  it('gives up as a conflict, recording nothing, when other writes keep reaching the task first', async () => {
    const db = setUp()
    const client = db.client as unknown as { from(table: string): { update(values: unknown): { eq(c: string, v: string): PromiseLike<unknown> } } }
    const touch = async () => { await client.from('cc_tasks').update({ title: 'touched' }).eq('id', 't1') }
    // Each interfering write is itself an update, so the pauses are set one at a time.
    const pauses = [0, 1, 2].map(() => ({ fired: false }))
    const arm = (n: number) => {
      if (n === pauses.length) return
      pauses[n] = db.pauseNext('cc_tasks', 'update', async () => { await touch(); arm(n + 1) })
    }
    arm(0)

    const result = await applyApproval({ founderId: 'f1', taskId: 't1', decision: 'approve' }, db.client)

    expect(pauses.every((pause) => pause.fired)).toBe(true)
    expect(result.conflict).toBe(true)
    expect(db.rows('cc_approvals')).toHaveLength(0)
    expect(db.rows('cc_task_events')).toHaveLength(0)
  })

  it('says which record failed, and whether the decision itself took effect', async () => {
    const db = setUp()
    db.failNext('cc_task_events', 'insert')
    const approve = () => applyApproval({ founderId: 'f1', taskId: 't1', decision: 'approve' }, db.client)
    await expect(approve()).rejects.toMatchObject({ name: 'ApprovalSaveError', copy: 'event', decisionApplied: true, taskId: 't1' })

    db.failNext('cc_approvals', 'insert')
    await expect(approve()).rejects.toMatchObject({ name: 'ApprovalSaveError', copy: 'approval', decisionApplied: true })
    await expect(approve()).resolves.toMatchObject({ conflict: false })
  })

  it('does not apply a new decision while the earlier one still cannot be saved', async () => {
    const db = setUp()
    db.failNext('cc_approvals', 'insert')
    await expect(applyApproval({ founderId: 'f1', taskId: 't1', decision: 'approve' }, db.client)).rejects.toThrow()
    const client = db.client as unknown as { from(table: string): { update(values: unknown): { eq(c: string, v: string): PromiseLike<unknown> } } }
    await client.from('cc_tasks').update({ status: 'awaiting_approval' }).eq('id', 't1')

    db.failNext('cc_approvals', 'insert')
    await expect(applyApproval({ founderId: 'f1', taskId: 't1', decision: 'reject' }, db.client))
      .rejects.toMatchObject({ name: 'ApprovalSaveError', decisionApplied: false })
    expect(db.rows('cc_tasks')[0].status).toBe('awaiting_approval')
  })

  it.each([
    ['unreadable', { decision: 'approve' }, null],
    ['contradicted by the record that holds its id', undefined, { decision: 'reject' }],
  ])('replaces a stored decision that is %s', async (_name, stored, record) => {
    const id = '00000000-0000-4000-8000-00000000abcd'
    const db = setUp({
      status: 'queued',
      metadata: {
        approvalDecision: stored ?? {
          id, decision: 'approve', approver: 'founder', note: null, boardVerdict: null,
          at: '2026-12-24T00:00:00.000Z', fromStatus: 'awaiting_approval', newStatus: 'queued',
        },
      },
    })
    if (record) db.seed('cc_approvals', { id, founder_id: 'f1', task_id: 't1', approver: 'founder', note: null, ...record })
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})

    const { approval, conflict } = await applyApproval({ founderId: 'f1', taskId: 't1', decision: 'approve' }, db.client)

    expect(conflict).toBe(false)
    expect(approval?.id).not.toBe(id)
    expect(db.rows('cc_tasks')[0].metadata).toMatchObject({ approvalDecision: { id: approval?.id } })
    expect(logged).toHaveBeenCalledOnce()
    logged.mockRestore()
  })
})

describe('CC_APPROVALS_TABLE', () => {
  it('is the canonical table name', () => {
    expect(CC_APPROVALS_TABLE).toBe('cc_approvals')
  })
})
