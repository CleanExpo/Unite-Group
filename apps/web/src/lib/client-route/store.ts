import type { MessageClaim, RouteStore, RunClaim, WelcomeClaim } from './tick'

// The database side. Every write goes through a function that checks the lease again, so a late worker changes nothing.

export interface RpcClient { rpc(fn: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: { message: string } | null }> }

export function routeStore(db: RpcClient): RouteStore {
  const call = async <T>(fn: string, args: Record<string, unknown> = {}): Promise<T> => {
    const { data, error } = await db.rpc(fn, args)
    if (error) throw new Error(`${fn}: ${error.message}`)
    return data as T
  }
  return {
    claimRun: () => call<RunClaim | null>('client_route_claim_run'),
    saveRun: (c, to) => call<boolean>('client_route_save_run', {
      p_id: c.id, p_lease: c.lease, p_step: to.step, p_status: to.status, p_wait_seconds: to.waitSeconds ?? 0,
      p_context: to.context ?? null, p_plan: to.plan ?? null, p_problem: to.problem ?? null,
      p_failed: to.failed ?? false, p_show_plan: to.showPlan ?? false,
    }),
    reservePlan: (c) => call<'ok' | 'limit' | 'stopped'>('client_route_reserve_plan', { p_id: c.id, p_lease: c.lease }),
    autoScope: (c) => call<boolean>('client_route_auto_scope', { p_id: c.id, p_lease: c.lease }),
    claimMessage: () => call<MessageClaim | null>('client_route_claim_message'),
    saveMessage: (c, to) => call<boolean>('client_route_save_message', {
      p_id: c.id, p_lease: c.lease, p_status: to.status, p_ts: to.ts ?? null, p_wait_seconds: to.waitSeconds ?? 0, p_problem: to.problem ?? null,
      p_maybe_sent: to.maybeSent ?? false, p_untried: to.untried ?? false,
    }),
    claimWelcome: () => call<WelcomeClaim | null>('client_route_claim_welcome'),
    saveWelcome: (c, to) => call<boolean>('client_route_save_welcome', {
      p_id: c.id, p_lease: c.lease, p_status: to.status, p_wait_seconds: to.waitSeconds ?? 0, p_problem: to.problem ?? null, p_untried: to.untried ?? false,
    }),
    mayAct: async (what, c) => (await call<boolean>('client_route_may_act', { p_what: what, p_id: c.id, p_lease: c.lease })) === true,
  }
}
