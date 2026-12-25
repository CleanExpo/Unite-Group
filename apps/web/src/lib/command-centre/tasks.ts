// src/lib/command-centre/tasks.ts
//
// Hand-written types + typed accessors for the Nexus Command Centre task
// schema (CC-03). Backed by the cc_tasks / cc_task_events / cc_evidence_records
// tables created in 20260604000000_cc_command_centre.sql.
//
// No remote calls are made at import time — the Supabase server client is
// created lazily inside each accessor (matching the repo's API-route pattern).
// All rows are founder-scoped by RLS (founder_id = auth.uid()).

import { createHash } from 'node:crypto'
import { isDeliveryMission } from './delivery-types'
import { assertNoApprovalDecision } from './approval-decision'
import { acceptanceText, checkDoneAllowed } from '@/lib/mission-authority/done-invariant'

import { createClient } from '@/lib/supabase/server'

// ─── Types (hand-written; mirror the SQL schema) ──────────────────────────────

export type TaskPriority = 'P0' | 'P1' | 'P2' | 'P3'

export type TaskStatus =
  | 'proposed'
  | 'queued'
  | 'running'
  | 'blocked'
  | 'awaiting_approval'
  | 'done'
  | 'failed'

export type TaskRiskLevel = 'low' | 'medium' | 'high' | 'critical'

export type TaskExecutionMode = 'advisory' | 'local-code' | 'branch-preview' | 'overnight'

export type TaskOrigin = 'idea' | 'board-review' | 'blocker' | 'self-improvement'

export type TaskEventType =
  | 'created'
  | 'status_changed'
  | 'approved'
  | 'blocked'
  | 'started'
  | 'completed'
  | 'failed'
  | 'evidence_added'
  | 'comment'
  | 'linear_synced'

export type EvidenceKind = 'brief' | 'research' | 'decision' | 'validation' | 'handoff' | 'daily'

export type EvidenceConfidence = 'high' | 'medium' | 'low'

/** A durable Command Centre task row (cc_tasks). */
export interface CommandCentreTask {
  id: string
  founder_id: string
  external_ref: string | null
  queue_id: string | null
  project_id: string | null
  project_key: string | null
  title: string
  objective: string
  priority: TaskPriority
  status: TaskStatus
  agent_owner: string | null
  risk_level: TaskRiskLevel
  execution_mode: TaskExecutionMode
  origin: TaskOrigin
  dependencies: string[]
  human_approval_required: boolean
  evidence_path: string | null
  validation_required: string[]
  linear_id: string | null
  preview_url: string | null
  metadata: Record<string, unknown>
  created_at: string
  updated_at: string
}

/** An append-only audit event (cc_task_events). */
export interface TaskEvent {
  id: string
  founder_id: string
  task_id: string
  type: TaskEventType
  actor: string
  payload: Record<string, unknown>
  at: string
}

/** An evidence note linked to a task (cc_evidence_records). */
export interface EvidenceRecord {
  id: string
  founder_id: string
  task_id: string
  kind: EvidenceKind
  wiki_path: string
  sources: unknown[]
  confidence: EvidenceConfidence
  created_at: string
}

// ─── Insert input shapes (founder_id is supplied by the accessor) ─────────────

export interface CreateTaskInput {
  founderId: string
  title: string
  objective?: string
  externalRef?: string | null
  queueId?: string | null
  projectId?: string | null
  projectKey?: string | null
  priority?: TaskPriority
  status?: TaskStatus
  agentOwner?: string | null
  riskLevel?: TaskRiskLevel
  executionMode?: TaskExecutionMode
  origin?: TaskOrigin
  dependencies?: string[]
  humanApprovalRequired?: boolean
  evidencePath?: string | null
  validationRequired?: string[]
  linearId?: string | null
  previewUrl?: string | null
  metadata?: Record<string, unknown>
}

export interface AppendTaskEventInput {
  founderId: string
  taskId: string
  type: TaskEventType
  actor?: string
  payload?: Record<string, unknown>
}

export interface AddEvidenceRecordInput {
  founderId: string
  taskId: string
  kind?: EvidenceKind
  wikiPath: string
  sources?: unknown[]
  confidence?: EvidenceConfidence
}

export interface ListTasksFilter {
  founderId: string
  status?: TaskStatus
  projectKey?: string
  limit?: number
}

// Table name constants — single source of truth, asserted by tests.
export const CC_TASKS_TABLE = 'cc_tasks'
export const CC_TASK_EVENTS_TABLE = 'cc_task_events'
export const CC_EVIDENCE_RECORDS_TABLE = 'cc_evidence_records'

interface SupabaseErrorLike {
  message: string
  code?: string
}

export class TaskStoreError extends Error {
  constructor(
    operation: string,
    error: SupabaseErrorLike,
  ) {
    super(`${operation} failed: ${error.message}`)
    this.name = 'TaskStoreError'
    this.code = error.code ?? null
  }

  readonly code: string | null
}

// A minimal structural type for the Supabase client we depend on, so the
// accessors are testable with a mock and don't pull the full generated types.
export interface SupabaseLike {
  from(table: string): {
    insert(values: unknown): {
      select(columns?: string): { single(): Promise<{ data: unknown; error: SupabaseErrorLike | null }> }
    }
    update(values: unknown): {
      eq(column: string, value: unknown): {
        eq(column: string, value: unknown): {
          select(columns?: string): { single(): Promise<{ data: unknown; error: SupabaseErrorLike | null }> }
        }
      }
    }
    select(columns?: string): {
      eq(column: string, value: unknown): {
        eq(column: string, value: unknown): {
          order(column: string, opts: { ascending: boolean }): {
            limit(n: number): Promise<{ data: unknown; error: SupabaseErrorLike | null }>
          }
          single(): Promise<{ data: unknown; error: SupabaseErrorLike | null }>
        }
        order(column: string, opts: { ascending: boolean }): {
          limit(n: number): Promise<{ data: unknown; error: SupabaseErrorLike | null }>
        }
      }
    }
  }
}

// ─── Accessors ────────────────────────────────────────────────────────────────

// UNI-2438 — creation-time governance. A task must be BORN at a legal initial
// status; `queued`/`running` (the runner-claimable states) are reachable only
// through the guarded transition matrix (approval edge → queued, runner claim →
// running — see ./task-transitions.ts), and `blocked`/`done`/`failed` are
// lifecycle outcomes, not birth states. Creation is the one lifecycle edge the
// matrix cannot see, so it is guarded here at the single insert choke point:
// every producer (routes, decompose, signals ingest, and work-packet ingestion
// via packetToCreateTaskInput) flows through createTask/createTaskOnce.
export const ALLOWED_INITIAL_STATUSES: readonly TaskStatus[] = [
  'proposed',
  'awaiting_approval',
]

export class IllegalInitialStatusError extends Error {
  constructor(status: TaskStatus) {
    super(
      `createTask refused: '${status}' is not a legal initial status — a task starts at ` +
        `${ALLOWED_INITIAL_STATUSES.join(' or ')} and is promoted only via the transition matrix`,
    )
    this.name = 'IllegalInitialStatusError'
    this.status = status
  }

  readonly status: TaskStatus
}

/**
 * Create a new task row. Defaults mirror the SQL column defaults. Returns the
 * inserted row. The `client` argument is for testing — production callers omit it
 * and a founder-scoped server client is created lazily.
 *
 * Throws IllegalInitialStatusError (before any insert) when `input.status` is
 * not in ALLOWED_INITIAL_STATUSES.
 */
export async function createTask(
  input: CreateTaskInput,
  client?: SupabaseLike,
): Promise<CommandCentreTask> {
  const initialStatus = input.status ?? 'proposed'
  if (!ALLOWED_INITIAL_STATUSES.includes(initialStatus)) {
    throw new IllegalInitialStatusError(initialStatus)
  }
  assertNoApprovalDecision(input.metadata)

  const db = client ?? ((await createClient()) as unknown as SupabaseLike)

  const row = {
    founder_id: input.founderId,
    external_ref: input.externalRef ?? null,
    queue_id: input.queueId ?? null,
    project_id: input.projectId ?? null,
    project_key: input.projectKey ?? null,
    title: input.title,
    objective: input.objective ?? '',
    priority: input.priority ?? 'P2',
    status: initialStatus,
    agent_owner: input.agentOwner ?? null,
    risk_level: input.riskLevel ?? 'low',
    execution_mode: input.executionMode ?? 'advisory',
    origin: input.origin ?? 'idea',
    dependencies: input.dependencies ?? [],
    human_approval_required: input.humanApprovalRequired ?? true,
    evidence_path: input.evidencePath ?? null,
    validation_required: input.validationRequired ?? [],
    linear_id: input.linearId ?? null,
    preview_url: input.previewUrl ?? null,
    metadata: input.metadata ?? {},
  }

  const { data, error } = await db.from(CC_TASKS_TABLE).insert(row).select('*').single()
  if (error) throw new TaskStoreError('createTask', error)
  return data as CommandCentreTask
}

export interface GetTaskByExternalRefInput {
  founderId: string
  externalRef: string
}

/** Exact, founder-scoped lookup used by idempotent producers. */
export async function getTaskByExternalRef(
  input: GetTaskByExternalRefInput,
  client?: SupabaseLike,
): Promise<CommandCentreTask | null> {
  const db = client ?? ((await createClient()) as unknown as SupabaseLike)
  const { data, error } = await db
    .from(CC_TASKS_TABLE)
    .select('*')
    .eq('founder_id', input.founderId)
    .eq('external_ref', input.externalRef)
    .single()
  if (error?.code === 'PGRST116') return null
  if (error) throw new TaskStoreError('getTaskByExternalRef', error)
  return (data as CommandCentreTask | null) ?? null
}

export interface CreateTaskOnceResult {
  task: CommandCentreTask
  created: boolean
}

/**
 * Uses the schema's UNIQUE(founder_id, external_ref) constraint as the atomic
 * deduplication boundary. A losing concurrent insert reuses the winner by an
 * exact key lookup; no capped list scan or process-local lock is involved.
 */
export async function createTaskOnce(
  input: CreateTaskInput,
  client?: SupabaseLike,
): Promise<CreateTaskOnceResult> {
  if (!input.externalRef) {
    return { task: await createTask(input, client), created: true }
  }

  try {
    return { task: await createTask(input, client), created: true }
  } catch (error) {
    if (!(error instanceof TaskStoreError) || error.code !== '23505') throw error
    const existing = await getTaskByExternalRef(
      { founderId: input.founderId, externalRef: input.externalRef },
      client,
    )
    if (!existing) {
      throw new Error('createTaskOnce lost the unique-key winner before it could be read')
    }
    return { task: existing, created: false }
  }
}

/**
 * List founder-scoped tasks, newest first, optionally filtered by status and/or
 * project key. Capped at 100 rows.
 */
export async function listTasks(
  filter: ListTasksFilter,
  client?: SupabaseLike,
): Promise<CommandCentreTask[]> {
  const db = client ?? ((await createClient()) as unknown as SupabaseLike)
  const limit = Math.min(Math.max(filter.limit ?? 50, 1), 100)

  let query = db.from(CC_TASKS_TABLE).select('*').eq('founder_id', filter.founderId)
  if (filter.status) query = query.eq('status', filter.status) as never
  if (filter.projectKey) query = query.eq('project_key', filter.projectKey) as never

  const { data, error } = await query.order('updated_at', { ascending: false }).limit(limit)
  if (error) throw new Error(`listTasks failed: ${error.message}`)
  return (data as CommandCentreTask[]) ?? []
}

/**
 * Append an immutable audit event to a task. cc_task_events has no UPDATE/DELETE
 * policy, so this is the only write path for the audit trail.
 */
export async function appendTaskEvent(
  input: AppendTaskEventInput,
  client?: SupabaseLike,
): Promise<TaskEvent> {
  const db = client ?? ((await createClient()) as unknown as SupabaseLike)

  const row = {
    founder_id: input.founderId,
    task_id: input.taskId,
    type: input.type,
    actor: input.actor ?? 'system',
    payload: input.payload ?? {},
  }

  const { data, error } = await db.from(CC_TASK_EVENTS_TABLE).insert(row).select('*').single()
  if (error) throw new Error(`appendTaskEvent failed: ${error.message}`)
  return data as TaskEvent
}

/**
 * A fixed namespace for deriving deterministic cc_task_events primary keys.
 * Any RFC 4122 UUID works as a namespace; this one is arbitrary, constant, and
 * must never change — altering it would re-derive every id and defeat the
 * exactly-once property it exists to provide.
 */
const TASK_EVENT_ID_NAMESPACE = '6f1d1b64-9a54-4f2b-9a2f-3f5f1d0c7a11'

function uuidToBytes(uuid: string): Buffer {
  return Buffer.from(uuid.replace(/-/g, ''), 'hex')
}

/**
 * Derive a stable RFC 4122 v5 (SHA-1, name-based) UUID for one logical task
 * event, so the same logical event always resolves to the same primary key.
 *
 * WHY: cc_task_events has only `id UUID PRIMARY KEY` — there is no uniqueness on
 * (task_id, type), and adding one is a founder-gated migration. Deriving the id
 * instead turns the existing primary key into the dedupe boundary, giving
 * exactly-once receipts with no schema change.
 */
export function deterministicTaskEventId(taskId: string, eventKey: string): string {
  const hash = createHash('sha1')
    .update(uuidToBytes(TASK_EVENT_ID_NAMESPACE))
    .update(`${taskId}:${eventKey}`, 'utf8')
    .digest()

  const bytes = Buffer.from(hash.subarray(0, 16))
  bytes[6] = (bytes[6] & 0x0f) | 0x50 // version 5
  bytes[8] = (bytes[8] & 0x3f) | 0x80 // RFC 4122 variant

  const hex = bytes.toString('hex')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export interface AppendTaskEventOnceInput extends AppendTaskEventInput {
  /** Logical event identity within the task, e.g. 'created'. */
  eventKey: string
}

export interface AppendTaskEventOnceResult {
  /** The inserted row, or null when a concurrent writer had already written it. */
  event: TaskEvent | null
  created: boolean
}

/**
 * Append an audit event AT MOST ONCE for a given (task, eventKey), using a
 * deterministic primary key as the atomic boundary — the same trick
 * createTaskOnce uses with UNIQUE(founder_id, external_ref).
 *
 * A 23505 on that derived key is SUCCESS, not failure: it means a concurrent
 * writer won the race and the receipt exists. Both racers therefore return
 * truthfully, and exactly one row is written.
 */
export async function appendTaskEventOnce(
  input: AppendTaskEventOnceInput,
  client?: SupabaseLike,
): Promise<AppendTaskEventOnceResult> {
  const db = client ?? ((await createClient()) as unknown as SupabaseLike)

  const row = {
    id: deterministicTaskEventId(input.taskId, input.eventKey),
    founder_id: input.founderId,
    task_id: input.taskId,
    type: input.type,
    actor: input.actor ?? 'system',
    payload: input.payload ?? {},
  }

  const { data, error } = await db.from(CC_TASK_EVENTS_TABLE).insert(row).select('*').single()
  if (error) {
    if (error.code === '23505') return { event: null, created: false }
    throw new Error(`appendTaskEventOnce failed: ${error.message}`)
  }
  // A successful response with no row is NOT a written receipt. `{data: null,
  // error: null}` used to fall through here and report `created: true`, so the
  // voice bridge would call the receipt complete and the caller would be told the
  // mission's immutable audit row existed when it did not. Sixth instance of this
  // exact shape in this change set: an unusable-but-not-errored response treated
  // as success. Throwing routes it to the caller's receipt-failure path, which
  // retries and then dead-letters rather than lying.
  if (!data) {
    throw new Error('appendTaskEventOnce failed: insert returned no row and no error')
  }
  return { event: data as TaskEvent, created: true }
}

/** Link an evidence note (wiki path + sources) to a task. */
export async function addEvidenceRecord(
  input: AddEvidenceRecordInput,
  client?: SupabaseLike,
): Promise<EvidenceRecord> {
  const db = client ?? ((await createClient()) as unknown as SupabaseLike)

  const row = {
    founder_id: input.founderId,
    task_id: input.taskId,
    kind: input.kind ?? 'brief',
    wiki_path: input.wikiPath,
    sources: input.sources ?? [],
    confidence: input.confidence ?? 'medium',
  }

  const { data, error } = await db.from(CC_EVIDENCE_RECORDS_TABLE).insert(row).select('*').single()
  if (error) throw new Error(`addEvidenceRecord failed: ${error.message}`)
  return data as EvidenceRecord
}

/**
 * Fetch a single founder-scoped task by id. Returns null when no matching row
 * exists (wrong id, or another founder's task hidden by RLS). The `client`
 * argument is for testing — production callers omit it.
 */
export async function getTaskById(
  input: { founderId: string; taskId: string },
  client?: SupabaseLike,
): Promise<CommandCentreTask | null> {
  const db = client ?? ((await createClient()) as unknown as SupabaseLike)

  const { data, error } = await db
    .from(CC_TASKS_TABLE)
    .select('*')
    .eq('founder_id', input.founderId)
    .eq('id', input.taskId)
    .single()

  // PostgREST returns PGRST116 from .single() when no row matches; treat a
  // missing row as a quiet null rather than a hard failure.
  if (error) {
    if (!data) return null
    throw new Error(`getTaskById failed: ${error.message}`)
  }
  return (data as CommandCentreTask) ?? null
}

// A minimal structural client for a status-guarded conditional update: it adds a
// third `.eq('status', expected)` filter and returns the affected rows as an
// array (no `.single()`), so zero rows unambiguously means "no row matched the
// expected status" — the same atomic pattern the runner uses (runner-claim.ts).
export interface GuardedUpdateClientLike {
  from(table: string): {
    update(values: unknown): {
      eq(column: string, value: unknown): {
        eq(column: string, value: unknown): {
          eq(column: string, value: unknown): {
            select(columns?: string): Promise<{ data: unknown; error: SupabaseErrorLike | null }>
          }
        }
      }
    }
  }
}

/**
 * UNI-2417 TOCTOU guard: update a task's status ONLY while it still holds the
 * `expectedStatus` the caller read, via a conditional
 * `UPDATE ... WHERE founder_id = ? AND id = ? AND status = <expected>`. Returns
 * the updated row, or null when zero rows matched — i.e. the row was deleted or
 * its status changed between the caller's read and this write (a lost race). The
 * caller treats null as a 409 conflict. Mirrors the runner's atomic claim.
 */
export async function updateTaskStatusGuarded(
  input: { founderId: string; taskId: string; status: TaskStatus; expectedStatus: TaskStatus },
  client?: GuardedUpdateClientLike,
): Promise<CommandCentreTask | null> {
  const db = client ?? ((await createClient()) as unknown as GuardedUpdateClientLike)

  if (input.status === 'done') return completeTaskGuarded(input, db)

  const { data, error } = await db
    .from(CC_TASKS_TABLE)
    .update({ status: input.status })
    .eq('founder_id', input.founderId)
    .eq('id', input.taskId)
    .eq('status', input.expectedStatus)
    .select('*')

  if (error) throw new Error(`updateTaskStatusGuarded failed: ${error.message}`)
  const rows = (data as CommandCentreTask[]) ?? []
  return rows[0] ?? null
}

/**
 * UNI-2779 — thrown when a write would set cc_tasks.status = 'done' while the
 * row's own title, objective or metadata.acceptance says it is not finished.
 * Nothing is written. Routes map this to 409.
 */
export class DoneRefusedError extends Error {
  constructor(taskId: string, blockers: string[]) {
    super(`Done refused for task ${taskId}: the acceptance text says this is not finished — ${blockers.join('; ')}`)
    this.name = 'DoneRefusedError'
    this.taskId = taskId
    this.blockers = blockers
  }

  readonly taskId: string
  readonly blockers: string[]
}

/**
 * The single Done check every cc_tasks writer runs against the row it is about
 * to complete. Throws DoneRefusedError; returns normally when Done is allowed.
 */
export function assertDoneAllowed(
  task: Pick<CommandCentreTask, 'id' | 'title' | 'objective' | 'metadata'>,
): void {
  const check = checkDoneAllowed(acceptanceText(task.title, task.objective, task.metadata?.acceptance))
  if (!check.allowed) throw new DoneRefusedError(task.id, check.blockers)
}

// The Done write reads the row first and then compares-and-swaps on
// updated_at as well as status, so an edit to the acceptance text between the
// check and the write matches zero rows instead of being completed unread.
interface DoneWriteClientLike {
  from(table: string): {
    select(columns?: string): {
      eq(column: string, value: unknown): {
        eq(column: string, value: unknown): {
          single(): Promise<{ data: unknown; error: SupabaseErrorLike | null }>
        }
      }
    }
    update(values: unknown): {
      eq(column: string, value: unknown): {
        eq(column: string, value: unknown): {
          eq(column: string, value: unknown): {
            eq(column: string, value: unknown): {
              select(columns?: string): Promise<{ data: unknown; error: SupabaseErrorLike | null }>
            }
          }
        }
      }
    }
  }
}

async function completeTaskGuarded(
  input: { founderId: string; taskId: string; expectedStatus: TaskStatus },
  client: GuardedUpdateClientLike,
): Promise<CommandCentreTask | null> {
  const db = client as unknown as DoneWriteClientLike
  const { data: current, error: readError } = await db
    .from(CC_TASKS_TABLE)
    .select('*')
    .eq('founder_id', input.founderId)
    .eq('id', input.taskId)
    .single()
  if (readError?.code === 'PGRST116') return null
  if (readError) throw new Error(`updateTaskStatusGuarded read failed: ${readError.message}`)
  if (!current) throw new Error('updateTaskStatusGuarded read returned no row and no error')
  const row = current as CommandCentreTask
  if (row.status !== input.expectedStatus) return null

  assertDoneAllowed(row)

  const { data, error } = await db
    .from(CC_TASKS_TABLE)
    .update({ status: 'done' })
    .eq('founder_id', input.founderId)
    .eq('id', input.taskId)
    .eq('status', input.expectedStatus)
    .eq('updated_at', row.updated_at)
    .select('*')
  if (error) throw new Error(`updateTaskStatusGuarded failed: ${error.message}`)
  const rows = (data as CommandCentreTask[]) ?? []
  return rows[0] ?? null
}

// A conditional update on the exact row that was read. A database trigger changes
// updated_at on every cc_tasks update, so comparing it means "nothing has written
// this row since".
export interface RowGuardedClientLike {
  from(table: string): {
    update(values: unknown): {
      eq(column: string, value: unknown): {
        eq(column: string, value: unknown): {
          eq(column: string, value: unknown): {
            eq(column: string, value: unknown): {
              select(columns?: string): PromiseLike<{ data: unknown; error: { message: string } | null }>
            }
          }
        }
      }
    }
  }
}

/** Write to a task only if its row is unchanged since `current` was read; null when it is not. */
export async function updateTaskRowGuarded(
  current: Pick<CommandCentreTask, 'id' | 'founder_id' | 'status' | 'updated_at'>,
  values: Partial<Pick<CommandCentreTask, 'status' | 'metadata'>>,
  db: RowGuardedClientLike,
): Promise<CommandCentreTask | null> {
  const { data, error } = await db
    .from(CC_TASKS_TABLE)
    .update(values)
    .eq('founder_id', current.founder_id)
    .eq('id', current.id)
    .eq('status', current.status)
    .eq('updated_at', current.updated_at)
    .select('*')
  if (error) throw new Error(`updateTaskRowGuarded failed: ${error.message}`)
  if (!Array.isArray(data)) throw new Error('updateTaskRowGuarded returned no row data')
  return (data as CommandCentreTask[])[0] ?? null
}

/** Times mergeTaskMetadata starts again when another write reaches the row first. */
const MERGE_ATTEMPTS = 3

/**
 * Shallow-merge `patch` into a task's metadata JSONB by (founder_id, id).
 * Returns the updated row, or null when no matching row exists.
 *
 * The write is conditional on the row being unchanged since it was read, and is
 * merged again onto the newer row when it is not. Without that, a slow edit puts
 * back the metadata it first read and erases whatever was saved in between,
 * including an approval decision. Throws when it keeps losing.
 * The `client` argument is for testing — production callers omit it.
 */
export async function mergeTaskMetadata(
  input: { founderId: string; taskId: string; patch: Record<string, unknown> },
  client?: SupabaseLike,
): Promise<CommandCentreTask | null> {
  assertNoApprovalDecision(input.patch)
  const db = client ?? ((await createClient()) as unknown as SupabaseLike)
  for (let attempt = 1; attempt <= MERGE_ATTEMPTS; attempt += 1) {
    const existing = await getTaskById({ founderId: input.founderId, taskId: input.taskId }, db)
    if (!existing) return null
    if (isDeliveryMission(existing)) throw new Error('Delivery mission metadata requires the guarded delivery store')
    const updated = await updateTaskRowGuarded(
      existing,
      { metadata: { ...existing.metadata, ...input.patch } },
      db as unknown as RowGuardedClientLike,
    )
    if (updated) return updated
  }
  throw new Error(`mergeTaskMetadata failed: task ${input.taskId} kept changing`)
}
