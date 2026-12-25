// /api/command-centre/control-panel/kanban-sync
//
// GET  → packets for cc_tasks that still need a Kanban sync (founder-scoped).
// POST → marks the supplied task ids as synced (writes metadata.kanban_synced_at).
//
// Ported from apps/authority-legacy, which tracked sync state in a dedicated
// `tasks.obsidian_synced_at` column on a workspace-scoped table. cc_tasks has
// no such column, so sync state is recorded in the existing `metadata` JSONB
// (metadata.kanban_synced_at). Everything is founder-scoped: getUser() →
// cc_tasks WHERE founder_id = auth.uid(). No workspace_id.

import { NextResponse } from 'next/server'
import { getUser, createClient } from '@/lib/supabase/server'
import {
  listTasks,
  updateTaskRowGuarded,
  type CommandCentreTask,
  type RowGuardedClientLike,
} from '@/lib/command-centre/tasks'

export const dynamic = 'force-dynamic'

const SENSITIVE_ASSIGNMENT_KEY = String.raw`(?:[A-Z0-9_]*(?:SECRET|TOKEN|PASSWORD|PASSWD|API_KEY|SERVICE_ROLE_KEY)[A-Z0-9_]*)`
const SENSITIVE_CLI_FLAG = String.raw`--[\w-]*(?:api[-_]?key|service[-_]?role[-_]?key|access[-_]?token|client[-_]?secret|secret|token|password|passwd)[\w-]*`
const SENSITIVE_HEADER_NAME = String.raw`(?:authorization|x[-_]?api[-_]?key|x[-_]?access[-_]?token|[\w-]*(?:api[-_]?key|access[-_]?token|service[-_]?role[-_]?key|client[-_]?secret|secret|token|password|passwd)[\w-]*)`

function redactSensitiveText(value: string): string {
  return value
    .replace(
      new RegExp(`(--header(?:=|\\s+))(["'])([^"']*?\\b${SENSITIVE_HEADER_NAME}\\b\\s*:\\s*)(.*?)\\2`, 'gi'),
      '$1$2$3[REDACTED]$2',
    )
    .replace(
      new RegExp(`(--header=\\s*)(${SENSITIVE_HEADER_NAME}\\s*:\\s*)([^\\n;,]+)`, 'gi'),
      '$1$2[REDACTED]',
    )
    .replace(
      new RegExp(`(${SENSITIVE_CLI_FLAG})(=|\\s+)(["'])(.*?)\\3`, 'gi'),
      '$1$2$3[REDACTED]$3',
    )
    .replace(new RegExp(`(${SENSITIVE_CLI_FLAG})(=|\\s+)([^"'\\s;,][^\\n;,]*)`, 'gi'), '$1$2[REDACTED]')
    .replace(new RegExp(`\\b(${SENSITIVE_ASSIGNMENT_KEY})\\s*=\\s*(["'])(.*?)\\2`, 'gi'), '$1=$2[REDACTED]$2')
    .replace(new RegExp(`\\b(${SENSITIVE_ASSIGNMENT_KEY})\\s*=\\s*[^"'\\s;,]+`, 'gi'), '$1=[REDACTED]')
    .replace(/\b[\w.%+-]+@[\w.-]+\.[A-Za-z]{2,}\b/g, '[REDACTED]')
    .replace(/\bBOARD-[A-Za-z0-9-]+\b/g, '[REDACTED]')
    .replace(/\b(Bearer\s+)?[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/gi, '$1[REDACTED]')
    .replace(/\+?61[\s-]?(?:\(?0?\d\)?[\s-]?){8,9}\b/g, '[REDACTED]')
    .replace(/\b(?:card\s+(?:ending|ending in|last four)|ending)\s+\d{4}\b/gi, '[REDACTED]')
}

function metadataString(task: CommandCentreTask, key: string): string | null {
  const raw = (task.metadata as Record<string, unknown>)?.[key]
  return typeof raw === 'string' ? raw : null
}

function metadataTags(task: CommandCentreTask): string[] {
  const raw = (task.metadata as Record<string, unknown>)?.tags
  if (!Array.isArray(raw)) return []
  return raw.filter((t): t is string => typeof t === 'string')
}

function syncDue(task: CommandCentreTask): boolean {
  if (task.status.toLowerCase() === 'done') return false
  const syncedAt = metadataString(task, 'kanban_synced_at')
  if (!syncedAt) return true
  const updatedAt = task.updated_at ?? task.created_at
  if (!updatedAt) return true
  return new Date(updatedAt).getTime() > new Date(syncedAt).getTime()
}

function laneFor(task: CommandCentreTask): string {
  const tags = metadataTags(task)
  if (tags.includes('margot-voice')) return 'voice-intake'
  if (tags.includes('cc-addon-request')) return 'add-on-approval'
  if (tags.includes('approval-required') || task.status === 'awaiting_approval') return 'approval-gate'
  return 'cc-task'
}

function bodyFor(task: CommandCentreTask): string {
  return [
    redactSensitiveText(task.objective || task.title),
    '',
    `CC task: ${task.id}`,
    `CC status: ${task.status}`,
    `Priority: ${task.priority}`,
    `Owner: ${task.agent_owner ?? 'unassigned'}`,
    '',
    'Safety gates:',
    '- The command centre remains source of truth.',
    '- No Kanban done state without evidence attached to the cc task.',
    '- Synthex receives only marketing/campaign work.',
  ].join('\n')
}

function toSyncPacket(task: CommandCentreTask) {
  const safeTitle = redactSensitiveText(task.title)
  return {
    ccTaskId: task.id,
    idempotencyKey: `cc-task-${task.id}`,
    title: safeTitle,
    lane: laneFor(task),
    status: task.status,
    priority: task.priority,
    assignee: task.agent_owner ?? 'Pi-CEO',
    tags: metadataTags(task),
    updatedAt: task.updated_at ?? task.created_at,
    kanban: {
      title: safeTitle,
      body: bodyFor(task),
      status: task.status === 'blocked' || task.status === 'awaiting_approval' ? 'blocked' : 'triage',
      priority: task.priority === 'P0' || task.priority === 'P1' ? 100 : 80,
    },
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function json(payload: Record<string, unknown>, status = 200) {
  return NextResponse.json(payload, { status, headers: { 'Cache-Control': 'no-store' } })
}

export async function GET() {
  const user = await getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })

  try {
    const all = await listTasks({ founderId: user.id, limit: 100 })
    const packets = all.filter(syncDue).map(toSyncPacket)
    return json({
      source: 'cc:kanban-sync',
      generatedAt: new Date().toISOString(),
      pendingCount: packets.length,
      tasks: packets,
    })
  } catch {
    return json({ error: 'cc_unavailable' }, 503)
  }
}

export async function POST(request: Request) {
  const user = await getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return json({ error: 'invalid_json' }, 400)
  }

  if (!isRecord(body) || !Array.isArray(body.taskIds)) {
    return json({ error: 'invalid_packet' }, 400)
  }

  const taskIds = body.taskIds.filter((id): id is string => typeof id === 'string' && !!id.trim())
  if (taskIds.length === 0) return json({ error: 'invalid_packet' }, 400)

  const syncedAt = typeof body.syncedAt === 'string' ? body.syncedAt : new Date().toISOString()

  try {
    const all = await listTasks({ founderId: user.id, limit: 100 })
    const toUpdate = all.filter((t) => taskIds.includes(t.id))

    const synced: string[] = []
    if (toUpdate.length > 0) {
      const db = (await createClient()) as unknown as RowGuardedClientLike
      for (const task of toUpdate) {
        // Writes back the whole metadata object, so only onto the row it was read
        // from: a stale copy would undo an approval saved in between (UNI-2436).
        // A task that changed is left out, and is still due for the next sync.
        let updated: CommandCentreTask | null
        try {
          updated = await updateTaskRowGuarded(task, { metadata: { ...task.metadata, kanban_synced_at: syncedAt } }, db)
        } catch {
          return json({ error: 'cc_update_failed' }, 500)
        }
        if (updated) synced.push(task.id)
      }
    }

    return json({ ok: true, syncedAt, taskIds: synced })
  } catch {
    return json({ error: 'cc_unavailable' }, 503)
  }
}
