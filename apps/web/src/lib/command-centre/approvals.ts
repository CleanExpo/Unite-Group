// src/lib/command-centre/approvals.ts
//
// CC-11 — Approvals lane. Typed accessors over the cc_approvals table
// (20260604010000_cc_command_centre_phase2.sql) plus the orchestration that
// turns an approval decision into a task status transition + audit event.
//
// No remote calls are made at import time — the Supabase server client is
// created lazily inside each accessor (matching tasks.ts). All rows are
// founder-scoped by RLS (founder_id = auth.uid()).

import { randomUUID } from 'node:crypto'
import { createClient } from '@/lib/supabase/server'
import {
  appendTaskEvent,
  appendTaskEventOnce,
  updateTaskRowGuarded,
  CC_TASKS_TABLE,
  type SupabaseLike,
  type RowGuardedClientLike,
  type TaskStatus,
  type CommandCentreTask,
} from './tasks'
import {
  APPROVAL_DECISION_KEY,
  ApprovalSaveError,
  CC_APPROVALS_TABLE,
  FOUNDER_APPROVER,
  decisionToStatus,
  readStoredDecision,
  recordMatchesDecision,
  type ApprovalDecision,
  type StoredDecision,
} from './approval-decision'
import { isDeliveryMission } from './delivery-types'
import { isLegalTransition } from './task-transitions'

export { CC_APPROVALS_TABLE, decisionToStatus, type ApprovalDecision }

// ─── Types (mirror the SQL schema) ────────────────────────────────────────────

/** An approval decision row (cc_approvals). */
export interface Approval {
  id: string
  founder_id: string
  task_id: string
  decision: ApprovalDecision
  approver: string
  note: string | null
  at: string
}

export interface RecordApprovalInput {
  founderId: string
  taskId: string
  decision: ApprovalDecision
  approver?: string
  note?: string | null
  /**
   * Senior Board verdict persisted on the task (metadata.board.verdict), when
   * one exists — recorded in the audit event so every APPROVE/REJECT carries
   * the board context it was made against (UNI-2378 E2E finding 3).
   */
  boardVerdict?: string | null
  /**
   * UNI-2436 TOCTOU guard: the task status the caller read immediately before
   * calling. When present, a decision that implies a transition is applied only
   * while the task still holds this value; otherwise it is a conflict. Omitted
   * (legacy callers) → the status applyApproval reads itself.
   */
  expectedStatus?: TaskStatus
}

export interface ListApprovalsFilter {
  founderId: string
  taskId: string
  limit?: number
}

// ─── Accessors ────────────────────────────────────────────────────────────────

/** Insert an approval decision row. Returns the inserted row. */
export async function recordApproval(
  input: RecordApprovalInput,
  client?: SupabaseLike,
): Promise<Approval> {
  const db = client ?? ((await createClient()) as unknown as SupabaseLike)

  const row = {
    founder_id: input.founderId,
    task_id: input.taskId,
    decision: input.decision,
    approver: input.approver ?? 'founder',
    note: input.note ?? null,
  }

  const { data, error } = await db.from(CC_APPROVALS_TABLE).insert(row).select('*').single()
  if (error) throw new Error(`recordApproval failed: ${error.message}`)
  return data as Approval
}

/** List a task's approval history, newest first. Capped at 100 rows. */
export async function listApprovalsForTask(
  filter: ListApprovalsFilter,
  client?: SupabaseLike,
): Promise<Approval[]> {
  const db = client ?? ((await createClient()) as unknown as SupabaseLike)
  const limit = Math.min(Math.max(filter.limit ?? 50, 1), 100)

  const { data, error } = await db
    .from(CC_APPROVALS_TABLE)
    .select('*')
    .eq('founder_id', filter.founderId)
    .eq('task_id', filter.taskId)
    .order('at', { ascending: false })
    .limit(limit)

  if (error) throw new Error(`listApprovalsForTask failed: ${error.message}`)
  return (data as Approval[]) ?? []
}

export interface ApplyApprovalResult {
  /**
   * The recorded approval row, or null on a conflict — the decision was NOT
   * applied, so no cc_approvals audit row is written for it (UNI-2436: an approval
   * intent must not be recorded for a transition that did not happen).
   */
  approval: Approval | null
  /**
   * The updated task, or null if the decision implied no status change (edit) or
   * was not applied (see `conflict`).
   */
  task: CommandCentreTask | null
  /**
   * UNI-2436 — true when the decision implied a status transition that did not
   * happen: the task is missing, is a delivery mission, no longer holds the status
   * the caller read, or may not legally make the move. The caller surfaces this as
   * a 409 and must NOT treat the decision as applied.
   */
  conflict: boolean
}

const NOT_APPLIED: ApplyApprovalResult = { approval: null, task: null, conflict: true }

/** Times to start again when another write reaches the row first. */
const APPLY_ATTEMPTS = 3

/** Unlike getTaskById, only a missing row is null. A failed read throws. */
async function readTask(
  db: SupabaseLike,
  input: { founderId: string; taskId: string },
): Promise<CommandCentreTask | null> {
  const { data, error } = await db
    .from(CC_TASKS_TABLE)
    .select('*')
    .eq('founder_id', input.founderId)
    .eq('id', input.taskId)
    .single()
  if (error?.code === 'PGRST116') return null
  if (error) throw new Error(`applyApproval read failed: ${error.message}`)
  if (!data) throw new Error('applyApproval read returned no row and no error')
  return data as CommandCentreTask
}

/**
 * Save the two records of a decision the task already carries. Safe to repeat:
 * each has a key derived from the decision, so a copy that exists is kept.
 *
 * The cc_approvals row is LAST. It is what makes a queued task claimable, so once
 * a runner can see the task nothing about its approval is still missing.
 *
 * Returns null when a different record already holds this decision's id.
 */
async function saveDecisionRecords(
  db: SupabaseLike,
  input: { founderId: string; taskId: string; decision: StoredDecision; decisionApplied: boolean },
): Promise<Approval | null> {
  const { founderId, taskId, decision } = input

  try {
    await appendTaskEventOnce(
      {
        founderId,
        taskId,
        eventKey: `approval:${decision.id}`,
        type: 'approved',
        actor: decision.approver,
        payload: {
          decision: decision.decision,
          note: decision.note,
          new_status: decision.newStatus,
          board_verdict: decision.boardVerdict,
          approval_id: decision.id,
        },
      },
      db,
    )
  } catch (cause) {
    throw new ApprovalSaveError(taskId, decision.id, 'event', input.decisionApplied, cause)
  }

  const notSaved = (cause: unknown) =>
    new ApprovalSaveError(taskId, decision.id, 'approval', input.decisionApplied, cause)
  const { data, error } = await db
    .from(CC_APPROVALS_TABLE)
    .insert({
      id: decision.id,
      founder_id: founderId,
      task_id: taskId,
      decision: decision.decision,
      approver: decision.approver,
      note: decision.note,
      at: decision.at,
    })
    .select('*')
    .single()
  let row = data
  if (error) {
    if (error.code !== '23505') throw notSaved(new Error(error.message))
    // The id is taken: read it back rather than assume it is this decision.
    const existing = await db
      .from(CC_APPROVALS_TABLE)
      .select('*')
      .eq('founder_id', founderId)
      .eq('id', decision.id)
      .single()
    if (existing.error && existing.error.code !== 'PGRST116') throw notSaved(new Error(existing.error.message))
    row = existing.data
  } else if (!row) {
    throw notSaved(new Error('insert returned no row and no error'))
  }
  return recordMatchesDecision(row, { founderId, taskId, decision }) ? (row as Approval) : null
}

/**
 * Apply an approval decision end-to-end.
 *
 * A decision that moves the task is written WITH the new status, in one update
 * conditional on the row being unchanged since it was read. Its audit event and
 * cc_approvals row are then saved as copies. If a copy fails this throws
 * ApprovalSaveError and the task is held — not claimable, see
 * ./approval-decision.ts — until the same decision is repeated, which saves only
 * what is missing. If the update does not happen, nothing is recorded.
 *
 * `edit` moves nothing: it records the note and its event, as before.
 */
export async function applyApproval(
  input: RecordApprovalInput,
  client?: SupabaseLike,
): Promise<ApplyApprovalResult> {
  const db = client ?? ((await createClient()) as unknown as SupabaseLike)
  const { founderId, taskId, decision } = input
  const approver = input.approver ?? FOUNDER_APPROVER
  const newStatus = decisionToStatus(decision)
  if (decision === 'edit' || !newStatus) return recordEdit(input, db)

  for (let attempt = 1; attempt <= APPLY_ATTEMPTS; attempt += 1) {
    const current = await readTask(db, { founderId, taskId })
    // A delivery mission's consent names an exact frozen specification and is
    // saved by the delivery store; this path must never write one.
    if (!current || isDeliveryMission(current)) return NOT_APPLIED

    const mayMove =
      (input.expectedStatus === undefined || current.status === input.expectedStatus) &&
      isLegalTransition(current.status, newStatus, 'approval')
    const stored = readStoredDecision(current)
    // The same decision again: a retry after a failed save, or the loser of a tie.
    const repeats =
      stored.state === 'ok' &&
      stored.decision.decision === decision &&
      stored.decision.approver === approver &&
      stored.decision.newStatus === current.status
    if (!repeats && !mayMove) return NOT_APPLIED

    if (stored.state === 'ok') {
      // Also reached for a different, earlier decision, which must be on record
      // before this one replaces it.
      const approval = await saveDecisionRecords(db, {
        founderId, taskId, decision: stored.decision, decisionApplied: repeats,
      })
      if (repeats && approval) return { approval, task: current, conflict: false }
      if (!approval) {
        console.error(`applyApproval: the record of decision ${stored.decision.id} on task ${taskId} does not match it; replacing`)
      }
    } else if (stored.state === 'malformed') {
      console.error(`applyApproval: unreadable stored decision on task ${taskId}; replacing`)
    }
    if (!mayMove) return NOT_APPLIED

    const made: StoredDecision = {
      id: randomUUID(),
      decision,
      approver,
      note: input.note ?? null,
      boardVerdict: input.boardVerdict ?? null,
      at: new Date().toISOString(),
      fromStatus: current.status,
      newStatus,
    }
    const task = await updateTaskRowGuarded(
      current,
      { status: newStatus, metadata: { ...current.metadata, [APPROVAL_DECISION_KEY]: made } },
      db as unknown as RowGuardedClientLike,
    )
    if (!task) continue // another write reached the row first: read it again

    const approval = await saveDecisionRecords(db, { founderId, taskId, decision: made, decisionApplied: true })
    if (!approval) {
      throw new ApprovalSaveError(taskId, made.id, 'approval', true, new Error('a different record holds this id'))
    }
    return { approval, task, conflict: false }
  }
  return NOT_APPLIED
}

async function recordEdit(input: RecordApprovalInput, db: SupabaseLike): Promise<ApplyApprovalResult> {
  const approval = await recordApproval(input, db)
  await appendTaskEvent(
    {
      founderId: input.founderId,
      taskId: input.taskId,
      type: 'approved',
      actor: input.approver ?? FOUNDER_APPROVER,
      payload: {
        decision: input.decision,
        note: input.note ?? null,
        new_status: null,
        board_verdict: input.boardVerdict ?? null,
      },
    },
    db,
  )
  return { approval, task: null, conflict: false }
}
