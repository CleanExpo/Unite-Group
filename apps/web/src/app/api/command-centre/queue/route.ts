// src/app/api/command-centre/queue/route.ts
//
// CC-10 — Queue list. GET returns the founder's command-centre tasks
// (optionally filtered by ?status= and ?projectKey=), newest first.
// An ordinary task that carries or needs a decision also has `approvalState`:
// whether that decision is saved, held, or could not be checked.
// Auth-gated (Supabase getUser → 401); founder-scoped by RLS.

import { sanitiseError } from '@/lib/error-reporting'
import { NextResponse } from 'next/server'
import { createClient, getUser } from '@/lib/supabase/server'
import { listTasks, type CommandCentreTask, type TaskStatus } from '@/lib/command-centre/tasks'
import {
  checkApprovals,
  unknownApprovals,
  type ApprovalLookupClientLike,
  type ApprovalState,
} from '@/lib/command-centre/approval-decision'
import { isDeliveryMission } from '@/lib/command-centre/delivery-types'

export const dynamic = 'force-dynamic'

const VALID_STATUS: readonly TaskStatus[] = [
  'proposed', 'queued', 'running', 'blocked', 'awaiting_approval', 'done', 'failed',
]

async function approvalStates(founderId: string, tasks: CommandCentreTask[]): Promise<Map<string, ApprovalState>> {
  const ordinary = tasks.filter((task) => !isDeliveryMission(task))
  if (ordinary.length === 0) return new Map()
  try {
    const client = (await createClient()) as unknown as ApprovalLookupClientLike
    return await checkApprovals(client, { founderId, tasks: ordinary })
  } catch (err) {
    // The list is still worth showing; its approvals are marked unknown, never saved.
    sanitiseError(err, 'Failed to check approvals')
    return unknownApprovals(ordinary)
  }
}

export async function GET(request: Request) {
  const user = await getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const statusParam = searchParams.get('status')
  const status =
    statusParam && (VALID_STATUS as readonly string[]).includes(statusParam)
      ? (statusParam as TaskStatus)
      : undefined
  const projectKey = searchParams.get('projectKey')?.trim() || undefined

  try {
    const tasks = await listTasks({ founderId: user.id, status, projectKey, limit: 100 })
    const states = await approvalStates(user.id, tasks)
    return NextResponse.json({
      tasks: tasks.map((task) => {
        const check = states.get(task.id)
        return check ? { ...task, approvalState: { state: check.state, decision: check.decision } } : task
      }),
    })
  } catch (err) {
    return NextResponse.json(
      { error: sanitiseError(err, 'Failed to list tasks') },
      { status: 500 },
    )
  }
}
