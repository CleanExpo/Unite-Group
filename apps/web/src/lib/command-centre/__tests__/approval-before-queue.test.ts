// UNI-2436 follow-up: a failed approval save must never leave a task a runner can start.
//
// [regression] tests fail by assertion on the source before the fix.
// [preserved] tests pass on both, and show what must not change.
// This file may import only what the old source also exports, so the same file
// can be run against both.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { applyApproval, recordApproval, type ApprovalDecision } from '../approvals'
import { claimNextQueuedTask, releaseClaimedTask } from '../runner-claim'
import { createTask, mergeTaskMetadata, updateTaskStatusGuarded, type TaskStatus } from '../tasks'
import { createMemoryDb, type MemoryDb } from './cc-memory-db'

const FOUNDER = '00000000-0000-4000-8000-00000000000f'
const OTHER_FOUNDER = '00000000-0000-4000-8000-0000000000ff'
const RUNNER = 'runner-a'
const taskId = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const TASK = taskId(1)

type Outcome<T> = { value: T; error?: undefined } | { value?: undefined; error: Error }
/** Turns a throw into a value, so a test can fail on an assertion rather than on the throw. */
const settle = <T>(work: Promise<T>): Promise<Outcome<T>> =>
  work.then((value) => ({ value }), (error: Error) => ({ error }))

let db: MemoryDb

function seedTask(values: Record<string, unknown> = {}) {
  return db.seed('cc_tasks', {
    id: TASK, founder_id: FOUNDER, external_ref: null, title: 'Tidy the parts list', objective: 'Sort it by name',
    priority: 'P2', status: 'awaiting_approval', risk_level: 'low', metadata: {}, ...values,
  })
}
const decide = (decision: ApprovalDecision, expectedStatus: TaskStatus, extra: Record<string, unknown> = {}) =>
  applyApproval({ founderId: FOUNDER, taskId: TASK, decision, approver: 'founder', expectedStatus, ...extra }, db.client)
const claim = (extra: Record<string, unknown> = {}) =>
  claimNextQueuedTask(db.client, { founderId: FOUNDER, runnerId: RUNNER, ...extra })
const task = (id = TASK) => db.rows('cc_tasks').find((row) => row.id === id) as Record<string, unknown> & { metadata: Record<string, unknown> }
const approvals = () => db.rows('cc_approvals')
const events = () => db.rows('cc_task_events').filter((row) => row.type === 'approved')
const storedDecision = (id = TASK) => task(id).metadata.approvalDecision as Record<string, unknown> | undefined

beforeEach(() => {
  db = createMemoryDb()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => vi.restoreAllMocks())

describe('a decision whose record fails to save', () => {
  it('[regression] leaves an approved task unclaimable until the approval is repeated and saved', async () => {
    seedTask()
    db.failNext('cc_approvals', 'insert')

    expect((await settle(decide('approve', 'awaiting_approval'))).error).toBeInstanceOf(Error)
    expect(approvals()).toHaveLength(0)
    expect(await claim()).toBeNull()

    const repeated = await settle(decide('approve', 'queued'))
    expect(repeated.value?.conflict).toBe(false)
    expect(approvals()).toHaveLength(1)
    expect(events()).toHaveLength(1)
    expect((await claim())?.id).toBe(TASK)
  })

  it('[regression] cannot be claimed by a runner polling in the gap between the two writes', async () => {
    seedTask()
    let claimedInGap: unknown = 'not tried'
    const gap = db.pauseNext('cc_approvals', 'insert', async () => { claimedInGap = await claim() })

    await decide('approve', 'awaiting_approval')

    expect(gap.fired).toBe(true)
    expect(claimedInGap).toBeNull()
    expect((await claim())?.id).toBe(TASK)
  })

  it.each([
    ['approve', 'queued'],
    ['reject', 'failed'],
    ['defer', 'blocked'],
  ] as const)('[regression] keeps a %s decision on the task so a repeat can finish saving it', async (decision, status) => {
    seedTask()
    db.failNext('cc_approvals', 'insert')
    expect((await settle(decide(decision, 'awaiting_approval', { note: 'first note' }))).error).toBeInstanceOf(Error)

    expect(task().status).toBe(status)
    expect(storedDecision()).toMatchObject({ decision, note: 'first note', newStatus: status, fromStatus: 'awaiting_approval' })

    const repeated = await decide(decision, status, { note: 'second note' })
    expect(repeated.approval).toMatchObject({ id: storedDecision()?.id, decision, note: 'first note' })
    expect(approvals()).toHaveLength(1)
    expect(events()).toHaveLength(1)
  })

  it('[regression] is saved once when the audit event failed instead', async () => {
    seedTask()
    db.failNext('cc_task_events', 'insert')
    expect((await settle(decide('approve', 'awaiting_approval'))).error).toBeInstanceOf(Error)
    expect(await claim()).toBeNull()

    await decide('approve', 'queued')
    expect(approvals()).toHaveLength(1)
    expect(events()).toHaveLength(1)
    expect((await claim())?.id).toBe(TASK)
  })

  it('[regression] is saved once when the save landed and only the reply was lost', async () => {
    seedTask()
    db.failNext('cc_approvals', 'insert', { afterWrite: true })
    expect((await settle(decide('approve', 'awaiting_approval'))).error).toBeInstanceOf(Error)

    const repeated = await decide('approve', 'queued')
    expect(repeated.conflict).toBe(false)
    expect(approvals()).toHaveLength(1)
    expect(events()).toHaveLength(1)
  })

  it('[regression] stays held when an older approval of the same task was saved', async () => {
    seedTask()
    await decide('approve', 'awaiting_approval')
    expect((await claim())?.id).toBe(TASK)
    await releaseClaimedTask(db.client, { founderId: FOUNDER, taskId: TASK, runnerId: RUNNER, outcome: 'done' })
    expect(task().status).toBe('awaiting_approval')

    const older = approvals()[0].id
    db.failNext('cc_approvals', 'insert', { matches: (row) => row.id !== older })
    expect((await settle(decide('approve', 'awaiting_approval'))).error).toBeInstanceOf(Error)
    expect(approvals()).toHaveLength(1)
    expect(await claim()).toBeNull()

    await decide('approve', 'queued')
    expect(approvals()).toHaveLength(2)
    expect((await claim())?.id).toBe(TASK)
  })

  it('[regression] is saved before a later, different decision replaces it', async () => {
    seedTask()
    db.failNext('cc_approvals', 'insert')
    await settle(decide('approve', 'awaiting_approval'))
    await updateTaskStatusGuarded(
      { founderId: FOUNDER, taskId: TASK, status: 'awaiting_approval', expectedStatus: 'queued' }, db.client,
    )

    await decide('reject', 'awaiting_approval')
    expect(approvals().map((row) => row.decision).sort()).toEqual(['approve', 'reject'])
    expect(events()).toHaveLength(2)
    expect(await claim()).toBeNull()
  })
})

describe('decisions that race', () => {
  it('[preserved] two approvals together leave one decision, one record and one event', async () => {
    seedTask()
    await Promise.all([decide('approve', 'awaiting_approval'), decide('approve', 'awaiting_approval')])
    expect(task().status).toBe('queued')
    expect(approvals()).toHaveLength(1)
    expect(events()).toHaveLength(1)
    expect((await claim())?.id).toBe(TASK)
  })

  it('[regression] two approvals together both return the one decision that was made', async () => {
    seedTask()
    const [first, second] = await Promise.all([
      decide('approve', 'awaiting_approval'), decide('approve', 'awaiting_approval'),
    ])
    expect(first.approval?.id).toEqual(expect.any(String))
    expect(second.approval?.id).toBe(first.approval?.id)
  })

  it('[preserved] approve against reject applies one and records nothing for the other', async () => {
    seedTask()
    const results = await Promise.all([decide('approve', 'awaiting_approval'), decide('reject', 'awaiting_approval')])
    expect(results.filter((result) => result.conflict)).toHaveLength(1)
    expect(approvals()).toHaveLength(1)
    expect(events()).toHaveLength(1)
  })

  it('[regression] a late reject neither saves nor releases an approval that was held', async () => {
    seedTask()
    db.failNext('cc_approvals', 'insert')
    await settle(decide('approve', 'awaiting_approval'))

    expect((await decide('reject', 'awaiting_approval')).conflict).toBe(true)
    // Also when it was made on the current status: queued to failed is not an approval move.
    expect((await decide('reject', 'queued')).conflict).toBe(true)
    expect(approvals()).toHaveLength(0)
    expect(task().status).toBe('queued')
    expect(await claim()).toBeNull()
  })

  it('[preserved] a decision that lost to a status change records nothing', async () => {
    seedTask()
    const moved = db.pauseNext('cc_tasks', 'update', () => updateTaskStatusGuarded(
      { founderId: FOUNDER, taskId: TASK, status: 'blocked', expectedStatus: 'awaiting_approval' }, db.client,
    ))
    expect((await decide('approve', 'awaiting_approval')).conflict).toBe(true)
    expect(moved.fired).toBe(true)
    expect(approvals()).toHaveLength(0)
    expect(events()).toHaveLength(0)
  })

  it('[preserved] a decision made on an older status is refused even where the move would be legal', async () => {
    seedTask({ status: 'proposed' })
    expect((await decide('approve', 'awaiting_approval')).conflict).toBe(true)
    expect(task().status).toBe('proposed')
    expect(approvals()).toHaveLength(0)
    expect(events()).toHaveLength(0)
  })

  it('[preserved] an approval survives a metadata edit made while it was being applied', async () => {
    seedTask({ metadata: { kept: true } })
    const edited = db.pauseNext('cc_tasks', 'update', () =>
      mergeTaskMetadata({ founderId: FOUNDER, taskId: TASK, patch: { board: { verdict: 'go' } } }, db.client))
    expect((await decide('approve', 'awaiting_approval')).conflict).toBe(false)
    expect(edited.fired).toBe(true)
    expect(task().metadata).toMatchObject({ kept: true, board: { verdict: 'go' } })
    expect((await claim())?.id).toBe(TASK)
  })

  it('[preserved] a metadata edit that read the task before the approval does not undo it', async () => {
    seedTask()
    const approved = db.pauseNext('cc_tasks', 'update', () => decide('approve', 'awaiting_approval'))
    await mergeTaskMetadata({ founderId: FOUNDER, taskId: TASK, patch: { board: { verdict: 'go' } } }, db.client)
    expect(approved.fired).toBe(true)
    expect(task().metadata).toMatchObject({ board: { verdict: 'go' } })
    expect((await claim())?.id).toBe(TASK)
  })

  it('[regression] two metadata edits together both survive', async () => {
    seedTask()
    const other = db.pauseNext('cc_tasks', 'update', () =>
      mergeTaskMetadata({ founderId: FOUNDER, taskId: TASK, patch: { first: 1 } }, db.client))
    await mergeTaskMetadata({ founderId: FOUNDER, taskId: TASK, patch: { second: 2 } }, db.client)
    expect(other.fired).toBe(true)
    expect(task().metadata).toMatchObject({ first: 1, second: 2 })
  })

  it('[regression] a claim does not take a task that was re-queued without a saved approval after it was checked', async () => {
    seedTask()
    await decide('approve', 'awaiting_approval')
    const older = approvals()[0].id
    const requeued = db.pauseNext('cc_tasks', 'update', async () => {
      await updateTaskStatusGuarded(
        { founderId: FOUNDER, taskId: TASK, status: 'awaiting_approval', expectedStatus: 'queued' }, db.client,
      )
      db.failNext('cc_approvals', 'insert', { matches: (row) => row.id !== older })
      await settle(decide('approve', 'awaiting_approval'))
    })
    expect(await claim()).toBeNull()
    expect(requeued.fired).toBe(true)
    expect(task().status).toBe('queued')
  })
})

describe('what a runner may claim', () => {
  it('[regression] a queued task with no decision is held, whatever approvals it had before, until approved again', async () => {
    seedTask({ status: 'queued' })
    await recordApproval({ founderId: FOUNDER, taskId: TASK, decision: 'approve' }, db.client)
    expect(await claim()).toBeNull()

    await decide('approve', 'queued')
    expect((await claim())?.id).toBe(TASK)
  })

  it('[regression] held tasks do not hide an approved task behind them', async () => {
    for (let n = 2; n <= 8; n += 1) seedTask({ id: taskId(n), status: 'queued', priority: 'P0' })
    seedTask()
    await decide('approve', 'awaiting_approval')
    expect((await claim())?.id).toBe(TASK)
  })

  it('[regression] an unreadable approval record is an error, not an empty queue', async () => {
    seedTask()
    await decide('approve', 'awaiting_approval')
    db.failNext('cc_approvals', 'select')
    expect((await settle(claim())).error).toBeInstanceOf(Error)
    expect(task().status).toBe('queued')
    expect((await claim())?.id).toBe(TASK)
  })

  const DECISION_ID = '00000000-0000-4000-8000-00000000abcd'
  const decided = {
    id: DECISION_ID, decision: 'approve', approver: 'founder', note: null, boardVerdict: null,
    at: '2026-12-24T00:00:00.000Z', fromStatus: 'awaiting_approval', newStatus: 'queued',
  }
  const record = { id: DECISION_ID, founder_id: FOUNDER, task_id: TASK, decision: 'approve', approver: 'founder', note: null }

  it('[preserved] a task whose decision and record agree is claimed', async () => {
    seedTask({ status: 'queued', metadata: { approvalDecision: decided } })
    db.seed('cc_approvals', record)
    expect((await claim())?.id).toBe(TASK)
  })

  it.each([
    ['founder', { founder_id: OTHER_FOUNDER }],
    ['task', { task_id: taskId(2) }],
    ['decision', { decision: 'reject' }],
    ['approver', { approver: 'someone-else' }],
  ])('[regression] a record with the right id and the wrong %s does not release the task', async (_field, wrong) => {
    seedTask({ status: 'queued', metadata: { approvalDecision: decided } })
    db.seed('cc_approvals', { ...record, ...wrong })
    expect(await claim()).toBeNull()
  })

  it.each([
    ['no id', { id: undefined }],
    ['another decision', { decision: 'reject' }],
    ['another status', { newStatus: 'blocked' }],
    ['another approver', { approver: 'someone-else' }],
  ])('[regression] a stored decision with %s does not release the task', async (_field, wrong) => {
    seedTask({ status: 'queued', metadata: { approvalDecision: { ...decided, ...wrong } } })
    db.seed('cc_approvals', record)
    expect(await claim()).toBeNull()
  })

  it('[regression] an approval that was not the founder\'s does not release the task, even when both copies agree', async () => {
    seedTask({ status: 'queued', metadata: { approvalDecision: { ...decided, approver: 'someone-else' } } })
    db.seed('cc_approvals', { ...record, approver: 'someone-else' })
    expect(await claim()).toBeNull()
  })

  it('[preserved] a task the runner puts back is claimable again on the same approval', async () => {
    seedTask()
    await decide('approve', 'awaiting_approval')
    await claim()
    await releaseClaimedTask(db.client, { founderId: FOUNDER, taskId: TASK, runnerId: RUNNER, outcome: 'requeue' })
    expect((await claim())?.id).toBe(TASK)
    expect(approvals()).toHaveLength(1)
  })
})

describe('what a decision may be applied to', () => {
  it.each(['done', 'running', 'failed', 'blocked'] as const)('[regression] a %s task cannot be approved into the queue', async (status) => {
    seedTask({ status })
    expect((await decide('approve', status)).conflict).toBe(true)
    expect(task().status).toBe(status)
    expect(approvals()).toHaveLength(0)
  })

  it('[regression] a delivery mission is refused', async () => {
    seedTask({ external_ref: 'delivery:request-1' })
    expect((await decide('approve', 'awaiting_approval')).conflict).toBe(true)
    expect(task().status).toBe('awaiting_approval')
    expect(approvals()).toHaveLength(0)
  })

  it('[regression] a task that cannot be read is an error, not a conflict', async () => {
    seedTask()
    db.failNext('cc_tasks', 'select')
    const outcome = await settle(applyApproval({ founderId: FOUNDER, taskId: TASK, decision: 'approve' }, db.client))
    expect(outcome.error).toBeInstanceOf(Error)
  })

  it("[preserved] another founder's task is a conflict and is left alone", async () => {
    seedTask({ founder_id: OTHER_FOUNDER })
    expect((await decide('approve', 'awaiting_approval')).conflict).toBe(true)
    expect(task().status).toBe('awaiting_approval')
    expect(approvals()).toHaveLength(0)
  })

  it('[preserved] an edit records its note and moves nothing', async () => {
    seedTask()
    const result = await decide('edit', 'awaiting_approval', { note: 'Shorter title please' })
    expect(result).toMatchObject({ conflict: false, task: null, approval: { decision: 'edit', note: 'Shorter title please' } })
    expect(task().status).toBe('awaiting_approval')
    expect(events()).toHaveLength(1)
  })
})

describe('the stored decision is reserved', () => {
  it('[regression] metadata edits and new tasks cannot write one', async () => {
    seedTask()
    const patch = { approvalDecision: { decision: 'approve' } }
    expect((await settle(mergeTaskMetadata({ founderId: FOUNDER, taskId: TASK, patch }, db.client))).error).toBeInstanceOf(Error)
    expect((await settle(createTask({ founderId: FOUNDER, title: 'New', metadata: patch }, db.client))).error).toBeInstanceOf(Error)
    expect(storedDecision()).toBeUndefined()
    expect(db.rows('cc_tasks')).toHaveLength(1)
  })
})
