// The team's own task for a client request. It is made by the existing bridge (one task per item, always "proposed",
// always needs a person). Here the switch is asked again before the task is made and again before it is linked, so
// nothing new is written once the route is off. A task made but not linked is found again and linked next time.

import { createTaskOnce, type SupabaseLike } from '@/lib/command-centre/tasks'
import { bridgeItem, type BridgeItem } from '@/lib/portal/projects/bridge'

import { call, type RpcClient } from './store'
import type { TaskResult } from './tick'

export function taskMaker(db: RpcClient, tasksDb: SupabaseLike, founderId: string, create: typeof createTaskOnce = createTaskOnce) {
  return async (item: BridgeItem, mayAct: () => Promise<boolean>): Promise<TaskResult> => {
    let stopped = false
    const go = async () => { if (!(await mayAct())) { stopped = true; throw new Error('stopped') } }
    const out = await bridgeItem(item, founderId, {
      tasksDb,
      createTaskOnce: async (input, taskDb) => { await go(); return create(input, taskDb) },
      async linkTask(itemId, taskId) {
        await go()
        await call(db, 'portal_team_link_project_task', { p_item_id: itemId, p_task_id: taskId })
        return { ok: true }
      },
    })
    return stopped ? 'stopped' : out.ok ? 'done' : { problem: out.reason }
  }
}
