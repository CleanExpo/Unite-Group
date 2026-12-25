import { describe, it, expect, vi, afterEach } from 'vitest'
import {
  claimNextQueuedTask,
  releaseClaimedTask,
  buildRunnerStatusEvent,
  buildRunnerHeartbeat,
  RUNNER_AGENT_NAME,
  MAX_REQUEUE_ATTEMPTS,
  type RunnerClaimClientLike,
} from '../runner-claim'
import { CC_TASK_EVENTS_TABLE } from '../tasks'

/** A queued task and the cc_approvals row that makes it claimable. */
function approved(id: string, n: number) {
  const approvalId = `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
  return {
    id,
    status: 'queued',
    updated_at: `read-${id}`,
    metadata: {
      approvalDecision: {
        id: approvalId, decision: 'approve', approver: 'founder', note: null, boardVerdict: null,
        at: '2026-12-24T00:00:00.000Z', fromStatus: 'awaiting_approval', newStatus: 'queued',
      },
    },
    record: { id: approvalId, founder_id: 'f1', task_id: id, decision: 'approve', approver: 'founder' },
  }
}

// A programmable mock that records every update's values + filters and returns
// scripted results: first the candidate select, then one result per update.
// A candidate's `record`, when it has one, is its saved approval row.
function mockClient(candidates: Array<{ id: string; record?: unknown }>, updateResults: unknown[][]) {
  const updates: Array<{ values: Record<string, unknown>; filters: Array<[string, unknown]> }> = []
  let updateCall = 0

  const client: RunnerClaimClientLike = {
    from: () => ({
      select: () => {
        let readingRunning = false
        const chain = {
          eq: (column: string, value: unknown) => {
            if (column === 'status' && value === 'running') readingRunning = true
            return chain
          },
          in: () => Promise.resolve({ data: candidates.flatMap((row) => row.record ?? []), error: null }),
          order: () => chain,
          limit: () => Promise.resolve({
            data: readingRunning ? [{ id: 't1', status: 'running', metadata: {}, claimed_by: 'runner-a' }] : candidates,
            error: null,
          }),
        }
        return chain
      },
      update: (values: Record<string, unknown>) => {
        const filters: Array<[string, unknown]> = []
        const chain = {
          eq: (column: string, value: unknown) => {
            filters.push([column, value])
            return chain
          },
          select: () => {
            updates.push({ values, filters })
            const result = updateResults[updateCall] ?? []
            updateCall += 1
            return Promise.resolve({ data: result, error: null })
          },
        }
        return chain
      },
    }),
  }

  return { client, updates }
}

describe('claimNextQueuedTask', () => {
  afterEach(() => vi.restoreAllMocks())

  it('claims the first candidate with a status-guarded conditional update', async () => {
    const row = { id: 't1', status: 'running', claimed_by: 'runner-a' }
    const { client, updates } = mockClient([approved('t1', 1)], [[row]])

    const claimed = await claimNextQueuedTask(client, { founderId: 'f1', runnerId: 'runner-a' })

    expect(claimed).toEqual(row)
    expect(updates).toHaveLength(1)
    expect(updates[0].values.status).toBe('running')
    expect(updates[0].values.claimed_by).toBe('runner-a')
    expect(updates[0].values.claimed_at).toEqual(expect.any(String))
    // the atomic guard: the update filters on status='queued'
    expect(updates[0].filters).toContainEqual(['status', 'queued'])
    expect(updates[0].filters).toContainEqual(['founder_id', 'f1'])
    // and on the exact row whose approval was checked
    expect(updates[0].filters).toContainEqual(['updated_at', 'read-t1'])
  })

  it('falls through to the next candidate when a race is lost (zero rows)', async () => {
    const row = { id: 't2', status: 'running', claimed_by: 'runner-a' }
    const { client, updates } = mockClient([approved('t1', 1), approved('t2', 2)], [[], [row]])

    const claimed = await claimNextQueuedTask(client, { founderId: 'f1', runnerId: 'runner-a' })

    expect(claimed).toEqual(row)
    expect(updates).toHaveLength(2)
  })

  it('returns null when the queue is empty', async () => {
    const { client, updates } = mockClient([], [])
    const claimed = await claimNextQueuedTask(client, { founderId: 'f1', runnerId: 'runner-a' })
    expect(claimed).toBeNull()
    expect(updates).toHaveLength(0)
  })

  it('returns null when every candidate is lost to races', async () => {
    const { client, updates } = mockClient([approved('t1', 1), approved('t2', 2)], [[], []])
    const claimed = await claimNextQueuedTask(client, { founderId: 'f1', runnerId: 'runner-a' })
    expect(claimed).toBeNull()
    expect(updates).toHaveLength(2)
  })

  it('stops after candidateLimit attempts, not counting held tasks', async () => {
    const queue = [{ id: 'held' }, approved('t1', 1), approved('t2', 2), approved('t3', 3)]
    const { client, updates } = mockClient(
      queue.map((row) => ({ status: 'queued', metadata: {}, ...row })), [[], [], []],
    )
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    await claimNextQueuedTask(client, { founderId: 'f1', runnerId: 'runner-a', candidateLimit: 2 })
    expect(updates.map((update) => update.filters.find(([column]) => column === 'id')?.[1])).toEqual(['t1', 't2'])
  })

  it('reports held tasks on every poll and warns only when the held set changes', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const onHeld = vi.fn()
    const poll = (ids: string[]) =>
      claimNextQueuedTask(
        mockClient(ids.map((id) => ({ id, status: 'queued', metadata: {} })), []).client,
        { founderId: 'f1', runnerId: 'runner-a', onHeld },
      )
    await poll(['h1'])
    await poll(['h1'])
    await poll(['h1', 'h2'])
    await poll([])
    expect(onHeld.mock.calls.map(([held]) => held.length)).toEqual([1, 1, 2, 0])
    expect(onHeld.mock.calls[0][0]).toEqual([{ id: 'h1', reason: 'no_decision' }])
    expect(warn.mock.calls.map(([event, detail]) => [event, detail.count])).toEqual([['approval_held', 1], ['approval_held', 2]])
  })

  it('throws on a candidate-query error', async () => {
    const client: RunnerClaimClientLike = {
      from: () => ({
        select: () => {
          const chain = {
            eq: () => chain,
            order: () => chain,
            limit: () => Promise.resolve({ data: null, error: { message: 'boom' } }),
          }
          return chain
        },
        update: vi.fn() as never,
      }),
    }
    await expect(
      claimNextQueuedTask(client, { founderId: 'f1', runnerId: 'runner-a' }),
    ).rejects.toThrow(/candidates failed/)
  })
})

describe('releaseClaimedTask', () => {
  // CONTRACT CHANGE (UNI-2779): this test used to expect status 'done' for a
  // runner-reported PR URL. PR_OPEN is never DONE: a draft PR is a review
  // handoff, so the task goes to awaiting_approval with its claim cleared — the
  // same semantics the delivery branch already uses.
  it('releases a PR handoff to awaiting_approval with the claimant guard and stores the PR ref', async () => {
    const row = { id: 't1', status: 'awaiting_approval' }
    const { client, updates } = mockClient([], [[row]])

    const released = await releaseClaimedTask(client, {
      founderId: 'f1',
      taskId: 't1',
      runnerId: 'runner-a',
      outcome: 'done',
      prRef: 'https://github.com/CleanExpo/Unite-Group/pull/900',
    })

    expect(released.task).toEqual(row)
    expect(released.effectiveOutcome).toBe('done')
    expect(updates[0].values.status).toBe('awaiting_approval')
    expect(updates[0].values.claimed_by).toBeNull()
    expect(updates[0].values.claimed_at).toBeNull()
    expect(updates[0].values.preview_url).toContain('/pull/900')
    // only the claimant can release, and only from running
    expect(updates[0].filters).toContainEqual(['claimed_by', 'runner-a'])
    expect(updates[0].filters).toContainEqual(['status', 'running'])
  })

  it('requeue clears the claim columns so the task is claimable again', async () => {
    const row = { id: 't1', status: 'queued' }
    const { client, updates } = mockClient([], [[row]])

    await releaseClaimedTask(client, {
      founderId: 'f1',
      taskId: 't1',
      runnerId: 'runner-a',
      outcome: 'requeue',
    })

    expect(updates[0].values.status).toBe('queued')
    expect(updates[0].values.claimed_by).toBeNull()
    expect(updates[0].values.claimed_at).toBeNull()
  })

  it('returns a null task when no matching running row is claimed by this runner', async () => {
    const { client } = mockClient([], [[]])
    const released = await releaseClaimedTask(client, {
      founderId: 'f1',
      taskId: 't1',
      runnerId: 'runner-b',
      outcome: 'failed',
    })
    expect(released.task).toBeNull()
    expect(released.effectiveOutcome).toBe('failed')
  })
})

// UNI-2396 — the requeue attempt cap, counted from the cc_task_events audit
// trail (no new DDL). A table-aware mock: the events-table select answers the
// requeue count, cc_tasks updates behave like mockClient, and inserts (the
// max-attempts event) are recorded.
function capMockClient(opts: {
  countData?: unknown
  countError?: { message: string } | null
  /** Errors only on the FIRST read, then succeeds — exercises the bounded retry. */
  countErrorOnce?: { message: string } | null
  countRows?: unknown
  updateResults?: unknown[][]
}) {
  const updates: Array<{ values: Record<string, unknown>; filters: Array<[string, unknown]> }> = []
  const inserts: Array<{ table: string; row: Record<string, unknown> }> = []
  const countFilters: Array<[string, unknown]> = []
  let updateCall = 0
  let countCall = 0

  const client = {
    from: (table: string) => ({
      select: () => {
        const chain = {
          eq: (column: string, value: unknown) => {
            if (table === CC_TASK_EVENTS_TABLE) countFilters.push([column, value])
            return chain
          },
          order: () => chain,
          limit: () => {
            if (table !== CC_TASK_EVENTS_TABLE) return Promise.resolve({ data: [{ id: 't1', status: 'running', metadata: {}, claimed_by: 'runner-a' }], error: null })
            countCall += 1
            if (opts.countErrorOnce && countCall === 1) {
              return Promise.resolve({ data: null, error: opts.countErrorOnce })
            }
            const rows = opts.countRows ?? opts.countData ?? []
            return Promise.resolve({ data: rows, error: opts.countError ?? null })
          },
        }
        return chain
      },
      update: (values: Record<string, unknown>) => {
        const filters: Array<[string, unknown]> = []
        const chain = {
          eq: (column: string, value: unknown) => {
            filters.push([column, value])
            return chain
          },
          select: () => {
            updates.push({ values, filters })
            const result = (opts.updateResults ?? [])[updateCall] ?? []
            updateCall += 1
            return Promise.resolve({ data: result, error: null })
          },
        }
        return chain
      },
      insert: (row: Record<string, unknown>) => ({
        select: () => ({
          single: () => {
            inserts.push({ table, row })
            return Promise.resolve({ data: { id: 'evt-1', ...row }, error: null })
          },
        }),
      }),
    }),
  }

  return { client: client as unknown as RunnerClaimClientLike, updates, inserts, countFilters }
}

describe('releaseClaimedTask requeue cap (UNI-2396)', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('requeues normally below the cap and counts only prior requeue events', async () => {
    const row = { id: 't1', status: 'queued' }
    const { client, updates, inserts, countFilters } = capMockClient({
      countData: [{ id: 'e1' }, { id: 'e2' }],
      updateResults: [[row]],
    })

    const released = await releaseClaimedTask(client, {
      founderId: 'f1',
      taskId: 't1',
      runnerId: 'runner-a',
      outcome: 'requeue',
    })

    expect(released.task).toEqual(row)
    expect(released.effectiveOutcome).toBe('requeue')
    expect(updates[0].values.status).toBe('queued')
    expect(updates[0].values.claimed_by).toBeNull()
    expect(updates[0].values.claimed_at).toBeNull()
    expect(inserts).toHaveLength(0)
    // the count is scoped to this task's requeue releases, not all events
    expect(countFilters).toContainEqual(['task_id', 't1'])
    expect(countFilters).toContainEqual(['type', 'status_changed'])
    expect(countFilters).toContainEqual(['payload->>outcome', 'requeue'])
  })

  it('releases as failed with a max-attempts event once the cap is reached', async () => {
    const row = { id: 't1', status: 'failed' }
    const priorRequeues = Array.from({ length: MAX_REQUEUE_ATTEMPTS }, (_, i) => ({ id: `e${i}` }))
    const { client, updates, inserts } = capMockClient({
      countData: priorRequeues,
      updateResults: [[row]],
    })

    const released = await releaseClaimedTask(client, {
      founderId: 'f1',
      taskId: 't1',
      runnerId: 'runner-a',
      outcome: 'requeue',
    })

    expect(released.task).toEqual(row)
    // UNI-2398 — callers audit the effective outcome, not the raw request
    expect(released.effectiveOutcome).toBe('failed')
    expect(updates[0].values.status).toBe('failed')
    // a failed release keeps the claim columns — nothing is made claimable
    expect(updates[0].values).not.toHaveProperty('claimed_by')
    expect(updates[0].values).not.toHaveProperty('claimed_at')
    // the audit trail records why the requeue became a failure
    expect(inserts).toHaveLength(1)
    expect(inserts[0].table).toBe(CC_TASK_EVENTS_TABLE)
    expect(inserts[0].row.type).toBe('failed')
    expect(inserts[0].row.actor).toBe('runner-a')
    expect(inserts[0].row.payload).toMatchObject({
      outcome: 'failed',
      code: 'max_requeue_attempts_exhausted',
      prior_requeues: MAX_REQUEUE_ATTEMPTS,
    })
  })

  it('CONTRACT CHANGE: an unreadable requeue count now fails closed, not open', async () => {
    // This test previously asserted the opposite — that an errored count
    // "degrades honestly to a plain requeue". An independent review showed that
    // is a fail-OPEN: the cap IS the loop bound, so a persistently unreadable
    // count let a repeatedly crashing mission requeue forever. It also
    // disagreed with the null-body branch, which treated the same ambiguity as
    // "cap exhausted".
    //
    // Both now take one path: retry the read a bounded number of times, and
    // only if it is STILL unreadable treat the cap as exhausted. A transient
    // blip no longer destroys work; a persistent failure no longer loops.
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const row = { id: 't1', status: 'failed' }
    const { client, updates } = capMockClient({
      countError: { message: 'boom' },
      updateResults: [[row]],
    })

    const released = await releaseClaimedTask(client, {
      founderId: 'f1',
      taskId: 't1',
      runnerId: 'runner-a',
      outcome: 'requeue',
    })

    expect(released.effectiveOutcome).toBe('failed')
    expect(updates[0].values.status).toBe('failed')
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining('unreadable after'),
    )
  })

  it('retries a flaky count before giving up, so one blip does not fail the task', async () => {
    // The reason the bounded retry exists: a single failed read must not be
    // enough to terminate a task that has never been requeued.
    const row = { id: 't1', status: 'queued' }
    const { client, updates } = capMockClient({
      countErrorOnce: { message: 'transient' },
      countRows: [],
      updateResults: [[row]],
    })

    const released = await releaseClaimedTask(client, {
      founderId: 'f1',
      taskId: 't1',
      runnerId: 'runner-a',
      outcome: 'requeue',
    })

    expect(released.effectiveOutcome).toBe('requeue')
    expect(updates[0].values.status).toBe('queued')
  })

  it('never touches the events table for done or failed outcomes', async () => {
    const { client, updates, countFilters } = capMockClient({
      updateResults: [[{ id: 't1', status: 'awaiting_approval' }]],
    })

    await releaseClaimedTask(client, {
      founderId: 'f1',
      taskId: 't1',
      runnerId: 'runner-a',
      outcome: 'done',
    })

    expect(updates[0].values.status).toBe('awaiting_approval')
    expect(countFilters).toHaveLength(0)
  })

  it('never produces status done from a runner release, with or without a PR URL', async () => {
    for (const prRef of ['https://github.com/CleanExpo/Unite-Group/pull/901', null, undefined]) {
      const { client, updates } = mockClient([], [[{ id: 't1', status: 'awaiting_approval' }]])
      await releaseClaimedTask(client, { founderId: 'f1', taskId: 't1', runnerId: 'runner-a', outcome: 'done', prRef })
      expect(updates).toHaveLength(1)
      expect(updates[0].values.status).not.toBe('done')
      expect(updates[0].values.status).toBe('awaiting_approval')
    }
  })
})

describe('runner event builders (UNI-2384 taxonomy)', () => {
  it('builds a status event with the verb in tool_name and a code in target', () => {
    const event = buildRunnerStatusEvent({
      verb: 'aborted',
      taskId: 'task-9',
      sessionId: 'run-1',
      target: 'scope_creep',
    })
    expect(event).toEqual({
      sessionId: 'run-1',
      agentName: RUNNER_AGENT_NAME,
      surface: 'claude-code',
      planKey: 'task-9',
      eventType: 'status',
      toolName: 'aborted',
      target: 'scope_creep',
    })
  })

  it('never carries prose fields — only the fixed redacted keys exist', () => {
    const event = buildRunnerStatusEvent({ verb: 'claimed', taskId: 'task-9' })
    expect(Object.keys(event).sort()).toEqual(
      ['agentName', 'eventType', 'planKey', 'sessionId', 'surface', 'target', 'toolName'].sort(),
    )
  })

  it('builds a heartbeat bound to the run session', () => {
    expect(buildRunnerHeartbeat('run-1')).toEqual({
      sessionId: 'run-1',
      agentName: RUNNER_AGENT_NAME,
      surface: 'claude-code',
      eventType: 'heartbeat',
    })
  })
})
