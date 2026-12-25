// src/lib/command-centre/approval-decision.ts
//
// UNI-2436 — the one place that says whether a task's approval is saved.
//
// The decision travels with the status: applyApproval writes both to the
// cc_tasks row in one guarded update. The cc_approvals row is a copy of it whose
// primary key is the decision id. A task is approved only when the two agree, so
// a failed copy leaves the task held instead of claimable, and an older approval
// of the same task can never stand in for this one.
//
// Everything that starts work reads this check: the runner claim, the sessions
// route and the board. Do not copy the rule; call it.

import { z } from 'zod'
import type { CommandCentreTask, TaskStatus } from './tasks'

/** cc_approvals.decision CHECK (approve/reject/edit/defer). */
export type ApprovalDecision = 'approve' | 'reject' | 'edit' | 'defer'

// Table name constant — single source of truth.
export const CC_APPROVALS_TABLE = 'cc_approvals'

/** The only approver whose approval lets a machine start work. */
export const FOUNDER_APPROVER = 'founder'

/** cc_tasks.metadata key that holds the decision. Written only by applyApproval. */
export const APPROVAL_DECISION_KEY = 'approvalDecision'

/**
 * Map an approval decision to the resulting task status.
 *  - approve → queued   (promoted into the actionable queue)
 *  - reject  → failed   (closed out, audited)
 *  - defer   → blocked  (parked; can be revisited)
 *  - edit    → null     (stays as-is; the note is recorded, no transition)
 * Pure + exported so the mapping is unit-tested without any DB.
 */
export function decisionToStatus(decision: ApprovalDecision): TaskStatus | null {
  switch (decision) {
    case 'approve':
      return 'queued'
    case 'reject':
      return 'failed'
    case 'defer':
      return 'blocked'
    case 'edit':
      return null
  }
}

const storedDecisionSchema = z
  .object({
    id: z.string().uuid(),
    decision: z.enum(['approve', 'reject', 'defer']),
    approver: z.string().min(1),
    note: z.string().nullable(),
    boardVerdict: z.string().nullable(),
    at: z.string().datetime({ offset: true }),
    fromStatus: z.string().min(1),
    newStatus: z.string().min(1),
  })
  .refine((stored) => stored.newStatus === decisionToStatus(stored.decision), 'decision and status disagree')

export type StoredDecision = z.infer<typeof storedDecisionSchema>

export type StoredDecisionRead =
  | { state: 'none' }
  | { state: 'malformed' }
  | { state: 'ok'; decision: StoredDecision }

export function readStoredDecision(task: Pick<CommandCentreTask, 'metadata'>): StoredDecisionRead {
  const raw = task.metadata?.[APPROVAL_DECISION_KEY]
  if (raw === undefined || raw === null) return { state: 'none' }
  const parsed = storedDecisionSchema.safeParse(raw)
  return parsed.success ? { state: 'ok', decision: parsed.data } : { state: 'malformed' }
}

/** Refuse caller-supplied metadata that would write a decision nobody made. */
export function assertNoApprovalDecision(metadata: Record<string, unknown> | null | undefined): void {
  if (metadata && Object.hasOwn(metadata, APPROVAL_DECISION_KEY)) {
    throw new Error(`metadata.${APPROVAL_DECISION_KEY} is reserved for applyApproval`)
  }
}

/** Does this cc_approvals row record exactly this decision? `at` is never compared. */
export function recordMatchesDecision(
  row: unknown,
  expected: { founderId: string; taskId: string; decision: StoredDecision },
): boolean {
  const record = row as Record<string, unknown> | null | undefined
  return (
    record?.id === expected.decision.id &&
    record.founder_id === expected.founderId &&
    record.task_id === expected.taskId &&
    record.decision === expected.decision.decision &&
    record.approver === expected.decision.approver
  )
}

/** A decision is on the task but one of its two records did not save. */
export class ApprovalSaveError extends Error {
  constructor(
    readonly taskId: string,
    readonly decisionId: string,
    readonly copy: 'event' | 'approval',
    /** False when it is an EARLIER decision that would not save, so this one was not applied. */
    readonly decisionApplied: boolean,
    cause: unknown,
  ) {
    super(
      `approval ${copy} not saved for task ${taskId}, decision ${decisionId}: ` +
        (cause instanceof Error ? cause.message : 'unknown error'),
      { cause },
    )
    this.name = 'ApprovalSaveError'
  }
}

export type HeldReason = 'no_decision' | 'malformed' | 'row_missing' | 'row_mismatch'

export type ApprovalCheck =
  | { state: 'saved'; decision: ApprovalDecision }
  | { state: 'held'; decision: ApprovalDecision; reason: HeldReason }

/** What a list shows for one task. `unknown`: the check itself failed, so neither may be claimed. */
export interface ApprovalState {
  state: 'saved' | 'held' | 'unknown'
  decision: ApprovalDecision
}

/** The task fields the check rests on. */
export type ApprovalCheckTask = Pick<CommandCentreTask, 'id' | 'status' | 'metadata'>

export interface ApprovalLookupClientLike {
  from(table: string): {
    select(columns?: string): {
      eq(column: string, value: unknown): {
        in(column: string, values: string[]): PromiseLike<{ data: unknown; error: { message: string } | null }>
      }
    }
  }
}

/**
 * Check every task against its saved approval, in one lookup.
 *
 * A `queued` task always gets an answer: it is approved work or it is held. A
 * `failed` or `blocked` task gets one only when a founder decision put it there,
 * since a runner can reach both without one. Other statuses are left out.
 *
 * For ordinary tasks only: a delivery mission's consent lives in the delivery store.
 *
 * Throws when the lookup fails. An unreadable approval is unknown, and must not
 * be reported as either saved or held.
 */
export async function checkApprovals(
  client: ApprovalLookupClientLike,
  input: { founderId: string; tasks: readonly ApprovalCheckTask[] },
): Promise<Map<string, ApprovalCheck>> {
  const checks = new Map<string, ApprovalCheck>()
  const pending: Array<{ taskId: string; decision: StoredDecision }> = []

  for (const task of input.tasks) {
    const stored = readStoredDecision(task)
    if (task.status === 'queued') {
      if (stored.state === 'malformed') {
        checks.set(task.id, { state: 'held', decision: 'approve', reason: 'malformed' })
      } else if (stored.state === 'none' || stored.decision.decision !== 'approve') {
        checks.set(task.id, { state: 'held', decision: 'approve', reason: 'no_decision' })
      } else if (stored.decision.approver !== FOUNDER_APPROVER) {
        checks.set(task.id, { state: 'held', decision: 'approve', reason: 'row_mismatch' })
      } else {
        pending.push({ taskId: task.id, decision: stored.decision })
      }
    } else if (stored.state === 'ok' && stored.decision.newStatus === task.status) {
      pending.push({ taskId: task.id, decision: stored.decision })
    }
  }
  if (pending.length === 0) return checks

  const { data, error } = await client
    .from(CC_APPROVALS_TABLE)
    .select('id, founder_id, task_id, decision, approver')
    .eq('founder_id', input.founderId)
    .in('id', pending.map((entry) => entry.decision.id))
  if (error) throw new Error(`checkApprovals failed: ${error.message}`)
  if (!Array.isArray(data)) throw new Error('checkApprovals failed: the lookup returned no row data')

  const rows = new Map((data as Array<{ id: string }>).map((row) => [row.id, row]))
  for (const { taskId, decision } of pending) {
    const row = rows.get(decision.id)
    if (row && recordMatchesDecision(row, { founderId: input.founderId, taskId, decision })) {
      checks.set(taskId, { state: 'saved', decision: decision.decision })
    } else {
      checks.set(taskId, { state: 'held', decision: decision.decision, reason: row ? 'row_mismatch' : 'row_missing' })
    }
  }
  return checks
}

/** Every checked task as unknown, for a list to show when checkApprovals has thrown. */
export function unknownApprovals(tasks: readonly ApprovalCheckTask[]): Map<string, ApprovalState> {
  const states = new Map<string, ApprovalState>()
  for (const task of tasks) {
    const stored = readStoredDecision(task)
    if (task.status === 'queued') states.set(task.id, { state: 'unknown', decision: 'approve' })
    else if (stored.state === 'ok' && stored.decision.newStatus === task.status) {
      states.set(task.id, { state: 'unknown', decision: stored.decision.decision })
    }
  }
  return states
}
