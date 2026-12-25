// src/app/api/command-centre/sessions/route.ts
//
// CC-14 — Agent execution sessions (control plane).
//   POST { taskId, surface?, logsRef? } → start a session for an APPROVED task
//   GET  ?taskId=…                       → list a task's sessions
//
// Governance guard: a session may only be started for a task whose status is
// `queued` AND, for an ordinary task, whose founder approval is saved
// (UNI-2436: `queued` alone is not approval). Proposed/blocked/failed/done tasks
// cannot be executed. The web app does NOT run anything — it records
// session state; the external executor reports back via PATCH + logs_ref.
// Auth-gated (getUser → 401); founder-scoped by RLS.

import { sanitiseError } from '@/lib/error-reporting'
import { NextResponse } from 'next/server'
import { createClient, getUser } from '@/lib/supabase/server'
import { getTaskById } from '@/lib/command-centre/tasks'
import { checkApprovals, type ApprovalLookupClientLike } from '@/lib/command-centre/approval-decision'
import { isDeliveryMission } from '@/lib/command-centre/delivery-types'
import { startSession, listSessionsForTask, SESSION_SURFACES, type SessionSurface } from '@/lib/command-centre/sessions'
import type { AgentEventsClientLike } from '@/lib/command-centre/agent-events'
import { loadRunnerHeartbeat } from '@/lib/command-centre/runner-heartbeat'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const user = await getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })

  const taskId = new URL(request.url).searchParams.get('taskId')?.trim()
  if (!taskId) return NextResponse.json({ error: 'Query "taskId" is required' }, { status: 400 })

  try {
    const sessions = await listSessionsForTask({ founderId: user.id, taskId })
    // H1: session chips need a real runner heartbeat, not a hardcoded "none connected".
    // Degrades honestly if cc_agent_events is missing — never blocks the sessions list.
    let runnerHeartbeat
    try {
      const db = (await createClient()) as unknown as AgentEventsClientLike
      runnerHeartbeat = await loadRunnerHeartbeat(db, user.id)
    } catch (err) {
      runnerHeartbeat = {
        state: 'offline' as const,
        source: 'error' as const,
        ageSeconds: null,
        checkedAt: new Date().toISOString(),
        error: sanitiseError(err, 'Failed to load runner heartbeat'),
      }
    }
    return NextResponse.json({ sessions, runnerHeartbeat })
  } catch (err) {
    return NextResponse.json(
      { error: sanitiseError(err, 'Failed to list sessions') },
      { status: 500 },
    )
  }
}

export async function POST(request: Request) {
  const user = await getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })

  let body: { taskId?: unknown; surface?: unknown; logsRef?: unknown }
  try {
    body = (await request.json()) as { taskId?: unknown; surface?: unknown; logsRef?: unknown }
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const taskId = typeof body.taskId === 'string' ? body.taskId.trim() : ''
  if (!taskId) return NextResponse.json({ error: 'Field "taskId" is required' }, { status: 400 })

  let surface: SessionSurface = 'local'
  if (typeof body.surface === 'string') {
    if (!(SESSION_SURFACES as readonly string[]).includes(body.surface)) {
      return NextResponse.json(
        { error: `Field "surface" must be one of: ${SESSION_SURFACES.join(', ')}` },
        { status: 400 },
      )
    }
    surface = body.surface as SessionSurface
  }
  const logsRef = typeof body.logsRef === 'string' && body.logsRef.trim().length > 0 ? body.logsRef.trim() : null

  // Governance guard: only an approved/queued task may start an execution session.
  let task
  try {
    task = await getTaskById({ founderId: user.id, taskId })
  } catch (err) {
    return NextResponse.json(
      { error: sanitiseError(err, 'Failed to load task') },
      { status: 500 },
    )
  }
  if (!task) return NextResponse.json({ error: 'Task not found' }, { status: 404 })
  if (task.status !== 'queued') {
    return NextResponse.json(
      { error: `Cannot start a session: task status is "${task.status}" (must be "queued" / approved)` },
      { status: 409 },
    )
  }

  if (!isDeliveryMission(task)) {
    try {
      const client = (await createClient()) as unknown as ApprovalLookupClientLike
      const checks = await checkApprovals(client, { founderId: user.id, tasks: [task] })
      if (checks.get(task.id)?.state !== 'saved') {
        return NextResponse.json(
          { error: 'Cannot start a session: this task has no saved approval. Approve it again, then start it.' },
          { status: 409 },
        )
      }
      // The approval was checked against the row read above, so that must still
      // be the row. A small gap remains before the insert below; closing it needs
      // a database function.
      const latest = await getTaskById({ founderId: user.id, taskId })
      if (latest?.status !== task.status || latest.updated_at !== task.updated_at) {
        return NextResponse.json(
          { error: 'The task changed while its approval was being checked; re-read and retry' },
          { status: 409 },
        )
      }
    } catch (err) {
      return NextResponse.json(
        { error: sanitiseError(err, 'Failed to check the approval') },
        { status: 500 },
      )
    }
  }

  try {
    const session = await startSession({ founderId: user.id, taskId, surface, logsRef })
    return NextResponse.json({ session }, { status: 201 })
  } catch (err) {
    return NextResponse.json(
      { error: sanitiseError(err, 'Failed to start session') },
      { status: 500 },
    )
  }
}
