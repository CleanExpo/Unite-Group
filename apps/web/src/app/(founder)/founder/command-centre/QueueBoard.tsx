'use client'

// QueueBoard — task queue visibility + approvals UI for the Command Deck (CC-17).
//
// Drives the queue/approvals APIs:
//   GET  /api/command-centre/queue                 → { tasks }
//   POST /api/command-centre/queue/[id]/approve    → { approval, task }
//
// Tasks are grouped by status. Proposed / awaiting-approval tasks expose
// Approve / Defer / Reject actions. Auth-gated by the founder session cookie
// (credentials: 'include'). Loading / error / empty states are honest — success
// is only ever claimed on a 2xx response.

import { useCallback, useEffect, useRef, useState } from 'react'
import styles from './queue-board.module.css'
import { subscribeToQueue, type RealtimeClientLike } from '@/lib/command-centre/realtime'
import {
  runningSessionLabel,
  type RunnerHeartbeatState,
  type RunnerHeartbeatSummary,
} from '@/lib/command-centre/runner-heartbeat'
import { createClient } from '@/lib/supabase/client'
import { DeckDetails, DeckMoreLine, DECK_LIST_CAP } from '@/components/command-centre/DeckDetails'
import { StaleReadNotice } from '@/components/ui/StaleReadNotice'

interface QueueTask {
  id: string
  title: string
  objective: string
  status: string
  priority: string
  risk_level: string
  origin: string
  project_key: string | null
  updated_at: string
  metadata?: Record<string, unknown>
  /** Ordinary tasks only: whether the decision behind this status is on record. */
  approvalState?: { state: 'saved' | 'held' | 'unknown'; decision: Decision }
}

/** Only a saved approval may start. Tasks without the field are delivery missions, which the server checks itself. */
function canStart(task: QueueTask): boolean {
  return task.status === 'queued' && (task.approvalState === undefined || task.approvalState.state === 'saved')
}

function approvalLabel(task: QueueTask): string | null {
  if (task.approvalState?.state === 'unknown') return 'Approval status unknown'
  if (task.approvalState?.state !== 'held') return null
  return task.approvalState.decision === 'approve' ? 'Approval not saved' : 'Decision not saved'
}

const REPEAT_LABEL: Record<Decision, string> = {
  approve: 'Approve again',
  defer: 'Defer again',
  reject: 'Reject again',
}

/** Board verdict persisted on the task by POST /api/command-centre/board (metadata.board). */
function boardVerdictOf(task: QueueTask): string | null {
  const board = (task.metadata as { board?: { verdict?: unknown } } | undefined)?.board
  return board && typeof board.verdict === 'string' && board.verdict ? board.verdict : null
}

type Decision = 'approve' | 'defer' | 'reject'
type GovernedIntent = 'redirect' | 'merge' | 'deploy'

type GateState = 'pass' | 'fail' | 'skip' | 'pending'
interface ValidationSummary {
  byGate: Record<string, GateState>
  passed: string[]
  failed: string[]
  pending: string[]
  canComplete: boolean
}
interface ValidationCell {
  loading?: boolean
  error?: string
  summary?: ValidationSummary
}

type SessionStatus = 'running' | 'paused' | 'done' | 'failed'
type SessionAction = 'pause' | 'resume' | 'complete' | 'fail'
interface ExecutionSession {
  id: string
  surface: string
  status: SessionStatus
  started_at: string
}
interface SessionCell {
  loading?: boolean
  error?: string
  sessions?: ExecutionSession[]
  /** H1 — from GET /api/command-centre/sessions runnerHeartbeat (real cc_agent_events). */
  runnerState?: RunnerHeartbeatState
}

// Which lifecycle actions are valid from each session status (mirrors the API).
const SESSION_ACTIONS_FOR: Record<SessionStatus, SessionAction[]> = {
  running: ['pause', 'complete', 'fail'],
  paused: ['resume', 'complete', 'fail'],
  done: [],
  failed: [],
}

// Display order; the first two groups are the ones that need a human decision.
const STATUS_ORDER = ['proposed', 'awaiting_approval', 'queued', 'running', 'blocked', 'done', 'failed'] as const
const ACTIONABLE = new Set(['proposed', 'awaiting_approval'])
const STATUS_LABEL: Record<string, string> = {
  proposed: 'Proposed',
  awaiting_approval: 'Awaiting approval',
  queued: 'Queued',
  running: 'Running',
  blocked: 'Blocked',
  done: 'Done',
  failed: 'Failed',
}

async function readError(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string }
    if (data && typeof data.error === 'string' && data.error) return data.error
  } catch {
    // fall through
  }
  return `${fallback} (HTTP ${res.status})`
}

export function QueueBoard() {
  const [tasks, setTasks] = useState<QueueTask[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  // A decision that took effect without its record. Kept apart from `error`,
  // which means the list itself is stale and takes every action offline.
  const [unsaved, setUnsaved] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [valOpen, setValOpen] = useState<string | null>(null)
  const [valData, setValData] = useState<Record<string, ValidationCell>>({})
  const [sessOpen, setSessOpen] = useState<string | null>(null)
  const [sessData, setSessData] = useState<Record<string, SessionCell>>({})
  const [sessBusy, setSessBusy] = useState(false)
  const [redirecting, setRedirecting] = useState<string | null>(null)
  const [redirectNote, setRedirectNote] = useState('')
  // Realtime state is three-valued so the cold path is honest: 'connecting'
  // until the subscription resolves, never a false 'Offline' while the first
  // handshake is still in flight (UNI-2378 E2E finding 5).
  const [liveState, setLiveState] = useState<'connecting' | 'live' | 'offline'>('connecting')
  const reloadTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const loadQueue = useCallback(async () => {
    setLoading(true)
    // `error` is cleared on SUCCESS, not here. Clearing on entry would drop
    // `staleRead` the instant a refresh starts — and realtime fires this on
    // every visible row change — un-marking the retained lanes and putting
    // Approve / Defer / Reject back over them while the replacement read is
    // still in flight, with nothing having succeeded.
    try {
      const res = await fetch('/api/command-centre/queue', { credentials: 'include' })
      if (!res.ok) {
        setError(await readError(res, 'Could not load the queue'))
        return
      }
      const data = (await res.json()) as { tasks?: QueueTask[] }
      setTasks(Array.isArray(data.tasks) ? data.tasks : [])
      setError(null)
    } catch {
      setError('Network error — could not reach the queue service.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadQueue()
  }, [loadQueue])

  // Live updates: debounced refetch whenever a cc_tasks / session row the founder
  // can see changes — including cron + overnight-session writes (RLS authorises).
  useEffect(() => {
    let client: RealtimeClientLike
    try {
      client = createClient() as unknown as RealtimeClientLike
    } catch {
      setLiveState('offline') // env not ready; the static board still works without live updates
      return
    }
    const unsub = subscribeToQueue(
      client,
      () => {
        if (reloadTimer.current) clearTimeout(reloadTimer.current)
        reloadTimer.current = setTimeout(() => void loadQueue(), 400)
      },
      (status) => setLiveState(status === 'SUBSCRIBED' ? 'live' : 'offline'),
    )
    return () => {
      if (reloadTimer.current) clearTimeout(reloadTimer.current)
      setLiveState('offline')
      unsub()
    }
  }, [loadQueue])

  async function decide(taskId: string, decision: Decision) {
    if (busyId) return
    setBusyId(taskId)
    setError(null)
    setUnsaved(null)
    try {
      const res = await fetch(`/api/command-centre/queue/${taskId}/approve`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision }),
      })
      if (!res.ok) {
        const failure = (await res.json().catch(() => null)) as { error?: string; code?: string } | null
        const message = failure?.error || `Could not ${decision} task (HTTP ${res.status})`
        if (failure?.code !== 'decision_not_saved') {
          setError(message)
          return
        }
        // The task has moved, so its old buttons are gone. Reload to show the
        // row that carries the repeat button.
        setUnsaved(message)
      }
      // Re-read the queue so every group reflects the new status truthfully.
      await loadQueue()
    } catch {
      setError(`Network error — could not ${decision} the task.`)
    } finally {
      setBusyId(null)
    }
  }

  async function recordIntent(taskId: string, intent: GovernedIntent) {
    if (busyId) return
    if (intent === 'redirect' && !redirectNote.trim()) {
      setError('Add the new direction before requesting a redirect.')
      return
    }
    setBusyId(taskId)
    setError(null)
    const note = intent === 'redirect'
      ? `Founder redirect requested: ${redirectNote.trim()}`
      : `Founder requests ${intent} approval. DORMANT INTENT ONLY — exact-version evidence and passing checks are required before any ${intent} action.`
    try {
      // `edit` records the request in cc_approvals without promoting the task.
      // This UI has no merge or deploy execution path.
      const res = await fetch(`/api/command-centre/queue/${taskId}/approve`, {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision: 'edit', note }),
      })
      if (!res.ok) return setError(await readError(res, `Could not record ${intent} request`))
      setRedirecting(null)
      setRedirectNote('')
      await loadQueue()
    } catch {
      setError(`Network error — could not record the ${intent} request.`)
    } finally {
      setBusyId(null)
    }
  }

  async function retryTask(taskId: string) {
    if (busyId) return
    setBusyId(taskId)
    try {
      // Existing legal edge: failed → proposed. Approval is required again.
      const res = await fetch(`/api/command-centre/queue/${taskId}`, {
        method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'proposed' }),
      })
      if (!res.ok) return setError(await readError(res, 'Could not retry task'))
      await loadQueue()
    } catch {
      setError('Network error — could not retry the task.')
    } finally {
      setBusyId(null)
    }
  }

  async function toggleValidation(taskId: string) {
    if (valOpen === taskId) {
      setValOpen(null)
      return
    }
    setValOpen(taskId)
    if (valData[taskId]?.summary) return // already loaded
    setValData((d) => ({ ...d, [taskId]: { loading: true } }))
    try {
      const res = await fetch(`/api/command-centre/queue/${taskId}/validation`, { credentials: 'include' })
      if (!res.ok) {
        const msg = await readError(res, 'Could not load validation')
        setValData((d) => ({ ...d, [taskId]: { error: msg } }))
        return
      }
      const data = (await res.json()) as { summary?: ValidationSummary }
      setValData((d) => ({ ...d, [taskId]: { summary: data.summary } }))
    } catch {
      setValData((d) => ({ ...d, [taskId]: { error: 'Network error — could not load validation.' } }))
    }
  }

  const loadSessions = useCallback(async (taskId: string) => {
    setSessData((d) => ({ ...d, [taskId]: { ...d[taskId], loading: true, error: undefined } }))
    try {
      const res = await fetch(`/api/command-centre/sessions?taskId=${encodeURIComponent(taskId)}`, { credentials: 'include' })
      if (!res.ok) {
        const msg = await readError(res, 'Could not load sessions')
        setSessData((d) => ({ ...d, [taskId]: { error: msg } }))
        return
      }
      const data = (await res.json()) as {
        sessions?: ExecutionSession[]
        runnerHeartbeat?: Pick<RunnerHeartbeatSummary, 'state'>
      }
      const runnerState: RunnerHeartbeatState =
        data.runnerHeartbeat?.state === 'connected' ||
        data.runnerHeartbeat?.state === 'stale' ||
        data.runnerHeartbeat?.state === 'offline'
          ? data.runnerHeartbeat.state
          : 'offline'
      setSessData((d) => ({
        ...d,
        [taskId]: {
          sessions: Array.isArray(data.sessions) ? data.sessions : [],
          runnerState,
        },
      }))
    } catch {
      setSessData((d) => ({ ...d, [taskId]: { error: 'Network error — could not load sessions.' } }))
    }
  }, [])

  async function toggleSessions(taskId: string) {
    if (sessOpen === taskId) {
      setSessOpen(null)
      return
    }
    setSessOpen(taskId)
    if (!sessData[taskId]?.sessions) await loadSessions(taskId)
  }

  async function startSession(taskId: string) {
    if (sessBusy) return
    setSessBusy(true)
    try {
      const res = await fetch('/api/command-centre/sessions', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ taskId }),
      })
      if (!res.ok) {
        const msg = await readError(res, 'Could not start session')
        setSessData((d) => ({ ...d, [taskId]: { ...d[taskId], error: msg } }))
        return
      }
      await loadSessions(taskId)
    } catch {
      setSessData((d) => ({ ...d, [taskId]: { ...d[taskId], error: 'Network error — could not start session.' } }))
    } finally {
      setSessBusy(false)
    }
  }

  async function sessionAction(taskId: string, sessionId: string, action: SessionAction) {
    if (sessBusy) return
    setSessBusy(true)
    try {
      const res = await fetch(`/api/command-centre/sessions/${sessionId}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      })
      if (!res.ok) {
        const msg = await readError(res, `Could not ${action} session`)
        setSessData((d) => ({ ...d, [taskId]: { ...d[taskId], error: msg } }))
        return
      }
      await loadSessions(taskId)
    } catch {
      setSessData((d) => ({ ...d, [taskId]: { ...d[taskId], error: `Network error — could not ${action} session.` } }))
    } finally {
      setSessBusy(false)
    }
  }

  async function pauseRunningSession(taskId: string) {
    if (sessBusy) return
    setSessBusy(true)
    try {
      const read = await fetch(`/api/command-centre/sessions?taskId=${encodeURIComponent(taskId)}`, { credentials: 'include' })
      if (!read.ok) return setError(await readError(read, 'Could not locate the active session'))
      const active = ((await read.json()) as { sessions?: ExecutionSession[] }).sessions?.find((s) => s.status === 'running')
      if (!active) return setError('No running session was found. Refresh and check the task state.')
      const res = await fetch(`/api/command-centre/sessions/${active.id}`, {
        method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'pause' }),
      })
      if (!res.ok) return setError(await readError(res, 'Could not pause session'))
      setSessOpen(taskId)
      await loadSessions(taskId)
      await loadQueue()
    } catch {
      setError('Network error — could not pause the active session.')
    } finally {
      setSessBusy(false)
    }
  }

  const grouped = STATUS_ORDER.map((status) => ({
    status,
    items: tasks.filter((t) => t.status === status),
  })).filter((g) => g.items.length > 0)

  // `loadQueue` sets `error` and returns; `tasks` keeps whatever the last
  // successful read produced. Every lane therefore survives a failed refresh —
  // realtime-triggered, Refresh-button, or the initial load retried — with
  // Approve / Defer / Reject live beside statuses that may already have moved.
  // Keep the lanes (they are the founder's only picture of the queue), mark
  // them, and take the DECISIONS offline. Refresh, Validation and Sessions stay
  // live: the first is how you recover, the other two issue their own fresh
  // reads and mutate nothing.
  const staleRead = Boolean(error) && tasks.length > 0

  return (
    <div className={styles.board} aria-live="polite" data-stale-read={staleRead ? 'true' : undefined}>
      <div className={styles.toolbar}>
        <span className={styles.count}>
          {/* The empty state below is already gated on !error, but this count
              was not — so a failed read still announced "0 tasks" next to the
              error. Found by the strengthened No-Invaders census 11/08/2026. */}
          {loading && tasks.length === 0
            ? 'Loading tasks…'
            : error
              ? 'task count unavailable'
              : `${tasks.length} task${tasks.length === 1 ? '' : 's'}`}
        </span>
        <span className={styles.toolbarRight}>
          <span
            className={styles.liveDot}
            data-live={liveState === 'live'}
            title={
              liveState === 'live'
                ? 'Live — board updates in real time'
                : liveState === 'connecting'
                  ? 'Connecting to live updates'
                  : 'Not connected to live updates'
            }
            aria-hidden="true"
          />
          <span className={styles.liveLabel}>
            {liveState === 'live' ? 'Live' : liveState === 'connecting' ? 'Connecting…' : 'Offline'}
          </span>
          <button type="button" className={styles.refresh} onClick={() => void loadQueue()} disabled={loading}>
            {loading ? 'Loading…' : '↻ Refresh'}
          </button>
        </span>
      </div>

      {error && (
        <div className={styles.error} role="alert">
          {error}
        </div>
      )}

      {unsaved && (
        <div className={styles.error} role="alert">
          {unsaved}
        </div>
      )}

      {staleRead && <StaleReadNotice source="Command Centre queue" actionsDisabled />}

      {!loading && tasks.length === 0 && !error && (
        <div className={styles.placeholder}>
          No tasks yet. Submit an idea and convene the Board to populate the queue.
        </div>
      )}

      {/* Founder feedback 14/07/2026 — lanes collapse to a summary strip
          (lane · count · newest title); full lane contents live behind the
          shared DeckDetails disclosure, capped with an honest "+N more".
          Every task stays reachable; nothing is dropped. */}
      {grouped.map((group) => {
        const newest = group.items.reduce(
          (a, b) => (Date.parse(b.updated_at) > Date.parse(a.updated_at) ? b : a),
          group.items[0]!,
        )
        // A held task needs its repeat button, so the lane limit never hides one.
        const shown = group.items.filter((task, i) => i < DECK_LIST_CAP || task.approvalState?.state === 'held')
        return (
        <DeckDetails
          key={group.status}
          title={STATUS_LABEL[group.status] ?? group.status}
          stats={`${group.items.length} · newest: ${newest.title}`}
          badge={<span className={styles.led} data-status={group.status} aria-hidden="true" />}
          testId={`queue-lane-${group.status}`}
        >
          <ul className={styles.list}>
            {shown.map((task) => (
              <li key={task.id} className={styles.row} style={{ '--rail': riskRail(task.risk_level) } as React.CSSProperties}>
                <div className={styles.rowTop}>
                  <div className={styles.rowMain}>
                    <span className={styles.rowTitle}>{task.title}</span>
                    <span className={styles.rowMeta}>
                      <span className={styles.tag}>{task.priority}</span>
                      <span className={styles.tag} data-risk={task.risk_level}>{task.risk_level}</span>
                      <span className={styles.tag}>{task.origin}</span>
                      {task.project_key && <span className={styles.tag}>{task.project_key}</span>}
                      {/* Persisted Senior Board verdict — annotates the lane the
                          Approve/Defer/Reject buttons act on (UNI-2378 E2E finding 3). */}
                      {boardVerdictOf(task) && (
                        <span className={styles.tag} data-verdict={boardVerdictOf(task)}>
                          board: {boardVerdictOf(task)}
                        </span>
                      )}
                      {approvalLabel(task) && (
                        <span className={styles.tag} data-risk="high">{approvalLabel(task)}</span>
                      )}
                    </span>
                  </div>

                  <div className={styles.rowActions}>
                    <button
                      type="button"
                      className={styles.valToggle}
                      onClick={() => void toggleValidation(task.id)}
                      aria-expanded={valOpen === task.id}
                    >
                      {valOpen === task.id ? 'Hide gates' : 'Validation'}
                    </button>
                    <button
                      type="button"
                      className={styles.valToggle}
                      onClick={() => void toggleSessions(task.id)}
                      aria-expanded={sessOpen === task.id}
                    >
                      {sessOpen === task.id ? 'Hide sessions' : 'Sessions'}
                    </button>
                    {task.approvalState?.state === 'held' && (
                      <button
                        type="button"
                        className={`${styles.action} ${styles[task.approvalState.decision]}`}
                        onClick={() => void decide(task.id, task.approvalState!.decision)}
                        disabled={busyId !== null || staleRead}
                      >
                        {REPEAT_LABEL[task.approvalState.decision]}
                      </button>
                    )}
                    {ACTIONABLE.has(task.status) && (
                      <>
                        <button
                          type="button"
                          className={`${styles.action} ${styles.approve}`}
                          onClick={() => void decide(task.id, 'approve')}
                          disabled={busyId !== null || staleRead}
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          className={`${styles.action} ${styles.defer}`}
                          onClick={() => void decide(task.id, 'defer')}
                          disabled={busyId !== null || staleRead}
                        >
                          Defer
                        </button>
                        <button
                          type="button"
                          className={`${styles.action} ${styles.reject}`}
                          onClick={() => void decide(task.id, 'reject')}
                          disabled={busyId !== null || staleRead}
                        >
                          Reject
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {valOpen === task.id && <ValidationView cell={valData[task.id]} />}
                {sessOpen === task.id && (
                  <SessionsView
                    cell={sessData[task.id]}
                    canStart={canStart(task)}
                    // Start / pause / resume / complete / fail all act on a
                    // task whose status came from the failed read.
                    busy={sessBusy || staleRead}
                    onStart={() => void startSession(task.id)}
                    onAction={(sid, a) => void sessionAction(task.id, sid, a)}
                  />
                )}
                <section className={styles.mobileControls} aria-label={`Mobile controls for ${task.title}`}>
                  <strong>Founder controls</strong>
                  <span>Requests are logged. Release actions stay gated.</span>
                  <div className={styles.mobileControlGrid}>
                    {canStart(task) && <button className={`${styles.action} ${styles.approve}`} disabled={sessBusy || staleRead} onClick={() => void startSession(task.id)}>Start</button>}
                    {task.status === 'running' && <button className={styles.valToggle} disabled={sessBusy || staleRead} onClick={() => void pauseRunningSession(task.id)}>Pause</button>}
                    {task.status === 'failed' && <button className={styles.valToggle} disabled={busyId !== null || staleRead} onClick={() => void retryTask(task.id)}>Retry</button>}
                    {ACTIONABLE.has(task.status) && <button className={`${styles.action} ${styles.approve}`} disabled={busyId !== null || staleRead} onClick={() => void decide(task.id, 'approve')}>Approve</button>}
                    {ACTIONABLE.has(task.status) && <button className={`${styles.action} ${styles.reject}`} disabled={busyId !== null || staleRead} onClick={() => void decide(task.id, 'reject')}>Reject</button>}
                    <button className={styles.valToggle} disabled={busyId !== null || staleRead} onClick={() => setRedirecting(redirecting === task.id ? null : task.id)}>Redirect</button>
                    <button className={styles.releaseRequest} disabled={busyId !== null || staleRead} onClick={() => void recordIntent(task.id, 'merge')}>Request merge approval</button>
                    <button className={styles.releaseRequest} disabled={busyId !== null || staleRead} onClick={() => void recordIntent(task.id, 'deploy')}>Request deploy approval</button>
                  </div>
                  {redirecting === task.id && <div className={styles.redirectForm}>
                    <label htmlFor={`redirect-${task.id}`}>New direction</label>
                    <textarea id={`redirect-${task.id}`} value={redirectNote} onChange={(e) => setRedirectNote(e.target.value)} placeholder="What should change, and why?" />
                    <button className={styles.valToggle} disabled={busyId !== null || staleRead} onClick={() => void recordIntent(task.id, 'redirect')}>Record redirect request</button>
                  </div>}
                  <p className={styles.releaseWarning}>Merge and deploy requests do not execute. Exact-version evidence, passing checks and a separate governed release step are still required.</p>
                </section>
              </li>
            ))}
          </ul>
          <DeckMoreLine total={group.items.length} shown={shown.length} />
        </DeckDetails>
        )
      })}
    </div>
  )
}

function ValidationView({ cell }: { cell?: ValidationCell }) {
  if (!cell || cell.loading) {
    return (
      <div className={styles.valPanel}>
        <span className={styles.valMuted}>Loading gates…</span>
      </div>
    )
  }
  if (cell.error) {
    return (
      <div className={styles.valPanel}>
        <span className={styles.valError}>{cell.error}</span>
      </div>
    )
  }
  const summary = cell.summary
  if (!summary) {
    return (
      <div className={styles.valPanel}>
        <span className={styles.valMuted}>No validation data.</span>
      </div>
    )
  }
  const gates = Object.entries(summary.byGate)
  return (
    <div className={styles.valPanel}>
      <div className={styles.valGates}>
        {gates.length === 0 ? (
          <span className={styles.valMuted}>No required gates configured.</span>
        ) : (
          gates.map(([gate, state]) => (
            <span key={gate} className={styles.gateChip} data-state={state}>
              {gate} · {state}
            </span>
          ))
        )}
      </div>
      <span className={styles.completeBadge} data-ok={summary.canComplete}>
        {summary.canComplete ? 'Ready to complete' : 'Blocked — gates not all passing'}
      </span>
    </div>
  )
}

function sessionChipState(status: SessionStatus): 'pass' | 'fail' | 'pending' {
  if (status === 'done') return 'pass'
  if (status === 'failed') return 'fail'
  return 'pending'
}

function SessionsView({
  cell,
  canStart,
  busy,
  onStart,
  onAction,
}: {
  cell?: SessionCell
  canStart: boolean
  busy: boolean
  onStart: () => void
  onAction: (sessionId: string, action: SessionAction) => void
}) {
  if (!cell || cell.loading) {
    return (
      <div className={styles.sessPanel}>
        <span className={styles.valMuted}>Loading sessions…</span>
      </div>
    )
  }
  const sessions = cell.sessions ?? []
  const runnerState: RunnerHeartbeatState = cell.runnerState ?? 'offline'
  return (
    <div className={styles.sessPanel}>
      {cell.error && <span className={styles.valError}>{cell.error}</span>}
      {sessions.length === 0 ? (
        <span className={styles.valMuted}>No sessions yet.</span>
      ) : (
        <div className={styles.sessList}>
          {sessions.map((s) => (
            <div key={s.id} className={styles.sessRow}>
              {/* H1: label depends on a real nexus-runner heartbeat from
                  cc_agent_events (via sessions GET runnerHeartbeat). Offline
                  keeps the honest "none connected" copy; connected shows raw
                  status so an armed runner is never denied. */}
              <span className={styles.gateChip} data-state={sessionChipState(s.status)}>
                {s.surface} · {runningSessionLabel(s.status, runnerState)}
              </span>
              <div className={styles.sessActions}>
                {SESSION_ACTIONS_FOR[s.status].map((a) => (
                  <button
                    key={a}
                    type="button"
                    className={styles.valToggle}
                    disabled={busy}
                    onClick={() => onAction(s.id, a)}
                  >
                    {a}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      {canStart && (
        <button type="button" className={`${styles.action} ${styles.approve} ${styles.desktopSessionStart}`} disabled={busy} onClick={onStart}>
          Start session
        </button>
      )}
      {!canStart && sessions.length === 0 && (
        <span className={styles.valMuted}>Approve the task (→ queued) to start a session.</span>
      )}
    </div>
  )
}

const RISK_RAIL: Record<string, string> = {
  low: 'var(--deck-go, #34d399)',
  medium: '#fbbf24',
  high: 'var(--deck-amber, #fb923c)',
  critical: 'var(--deck-abort, #f87171)',
}
function riskRail(risk: string): string {
  return RISK_RAIL[risk] ?? 'var(--tile-ink-hush, #6f879b)'
}
