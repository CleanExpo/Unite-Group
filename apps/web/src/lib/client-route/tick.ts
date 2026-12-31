// One pass of the client route: move requests along, then send messages. Every step claims its row under a lease, does
// one thing, and saves. Nothing here can agree, release, spend or change a website; those stay with a person.

import type { BridgeItem } from '@/lib/portal/projects/bridge'

import { requestWords, type Exchange, type PiPort, type Plan } from './pi'
import type { SlackPort } from './slack'
import type { SynthexContext, SynthexPort } from './synthex'
import { clientMessage, type MessageKind } from './words'

export interface RunClaim {
  id: string; lease: string; step: 'task' | 'context' | 'plan' | 'await_plan'; attempts: number; tenantSlug: string; businessName: string
  context: SynthexContext | null; planRequestedAt: string | null
  /** What the client has said since, each beside its question. */ exchange: Exchange[]
  item: BridgeItem & { client_note: string | null }
}
export interface MessageClaim {
  id: string; lease: string; kind: MessageKind; attempts: number; teamId: string; channelId: string
  /** It may already be in the channel: look before posting. */ checkFirst: boolean; since: string
  /** No longer true, or no longer news. */ old: boolean
  /** The client's channel has changed since this was first tried. */ moved: boolean
  projectSlug: string; addedAt: string; sentByClient: boolean
}
export type TaskResult = 'done' | 'stopped' | { problem: string }

export interface RouteStore {
  claimRun(): Promise<RunClaim | null>
  saveRun(c: RunClaim, to: { step: string; status: 'active' | 'needs_person'; waitSeconds?: number; context?: SynthexContext; plan?: Plan; problem?: string
    /** This try failed. Waiting for Pi is not a failure. */ failed?: boolean }): Promise<boolean>
  /** 'stopped': switched off or taken over, so Pi must not be asked. */
  reservePlan(c: RunClaim): Promise<'ok' | 'limit' | 'stopped'>
  claimMessage(): Promise<MessageClaim | null>
  saveMessage(c: MessageClaim, to: { status: 'sent' | 'pending' | 'unsure' | 'needs_person' | 'cancelled'; ts?: string; waitSeconds?: number; problem?: string
    /** When it is not 'sent': we cannot tell, or Slack put it in another channel. Left out: it did not go out. */ went?: 'unsure' | 'elsewhere'; /** Stopped before trying, so it is not a used try. */ untried?: boolean }): Promise<boolean>
  /** Asked immediately before every outside call: still ours, still switched on, still true, still room. 'look': may the channel be read. */
  mayAct(what: 'run' | 'message' | 'look', c: { id: string; lease: string }): Promise<boolean>
}

export interface RouteDeps {
  store: RouteStore
  /** Creates or finds the one task for this item, and links it. Asks mayAct before each write. */
  task(item: BridgeItem, mayAct: () => Promise<boolean>): Promise<TaskResult>
  synthex: SynthexPort
  pi: PiPort | null
  slack: SlackPort | null
  siteUrl: string
  now?: () => number
}

const MAX_TRIES = 6
/** 1, 2, 4, 8, 16 minutes. */
export const backoff = (attempts: number) => Math.min(3600, 60 * 2 ** Math.max(0, attempts - 1))
/** How long Pi may take before a person is told. */
const PLAN_PATIENCE_MS = 2 * 60 * 60 * 1000

const reason = (e: unknown) => (e instanceof Error ? e.message : 'unknown problem').slice(0, 200)

/** One step of one request. 'failed' means this try did not work and will be tried again, or a person has been asked.
 *  'stopped': nothing was saved, because the route is off or someone else has this work. */
export async function runOnce(d: RouteDeps): Promise<'moved' | 'waiting' | 'stopped' | 'needs_person' | 'failed' | null> {
  const c = await d.store.claimRun()
  if (!c) return null
  const now = d.now ?? Date.now
  const mayAct = () => d.store.mayAct('run', c)
  // Switched off, or no longer ours: save nothing. The same step runs again when the route is back on.
  const stop = async () => { await d.store.saveRun(c, { step: c.step, status: 'active' }); return 'stopped' as const }
  // A result counts only when it was saved. When it was refused, someone else has this work or the route is off.
  const save = async <T extends string>(result: T, to: Parameters<RouteStore['saveRun']>[1]) => ((await d.store.saveRun(c, to)) ? result : 'stopped' as const)
  const person = (step: string, problem: string, plan?: Plan) => save('needs_person', { step, status: 'needs_person', problem, plan })
  try {
    switch (c.step) {
      case 'task': {
        const out = await d.task(c.item, mayAct)
        if (out === 'stopped') return await stop()
        if (out !== 'done') throw new Error(`task: ${out.problem}`)
        return await save('moved', { step: 'context', status: 'active' })
      }
      case 'context': {
        if (!(await mayAct())) return await stop()
        const context = await d.synthex.read(c.tenantSlug)
        return await save('moved', { step: 'plan', status: 'active', context })
      }
      case 'plan':
      case 'await_plan': {
        if (!d.pi) return await person(c.step, 'Pi is not connected')
        const words = requestWords(c.item.client_text ?? c.item.title, c.exchange)
        if (words === null) return await person('decide', 'too long for Pi, so there is no plan: read it all and decide')
        const allowed = await d.store.reservePlan(c)
        if (allowed === 'stopped') return await stop()
        if (allowed === 'limit') return await save('waiting', { step: c.step, status: 'active', waitSeconds: 3600, problem: 'daily plan limit reached' })
        const answer = await d.pi.plan({
          trackingId: c.id, businessName: c.businessName, kind: c.item.kind, requestText: words,
          // The client's latest note is already in those words, beside its question.
          clientNote: c.exchange.length > 0 ? null : c.item.client_note, context: c.context ?? { status: 'not_connected' },
        })
        if (answer.kind === 'refused') return await person('await_plan', answer.problem)
        // Written by an AI that read the client's own words, so it is for a person to read, never shown to the client as is.
        if (answer.kind === 'ready') return await person('decide', 'plan ready: needs a yes', answer.plan)
        // Counted only once Pi has it. Until then the wait was ours, not Pi's.
        if (c.step === 'await_plan' && c.planRequestedAt && now() - Date.parse(c.planRequestedAt) > PLAN_PATIENCE_MS) return await person('await_plan', 'Pi took too long')
        return await save('waiting', { step: 'await_plan', status: 'active', waitSeconds: 60 })
      }
    }
  } catch (e) {
    const spent = c.attempts >= MAX_TRIES
    return await save('failed', { step: c.step, status: spent ? 'needs_person' : 'active', waitSeconds: backoff(c.attempts), problem: reason(e), failed: true })
  }
}

/** 'stopped': the result could not be saved, because someone else has this message. They look in the channel first. */
export type MessageResult = 'sent' | 'not_sent' | 'unsure' | 'elsewhere' | 'stopped'

/** One message. 'sent' only when Slack has confirmed it is in the client's channel, and that is saved. */
export async function messageOnce(d: RouteDeps): Promise<MessageResult | null> {
  if (!d.slack) return null
  const c = await d.store.claimMessage()
  if (!c) return null
  const to = { teamId: c.teamId, channelId: c.channelId }
  const spent = c.attempts >= MAX_TRIES
  const save = async (o: Parameters<RouteStore['saveMessage']>[1]) => {
    if (!(await d.store.saveMessage(c, o))) return 'stopped' as const
    return o.status === 'sent' ? 'sent' as const : o.went ?? 'not_sent' as const
  }
  if (c.checkFirst) {
    const seen = await d.slack.find(to, c.id, c.since, () => d.store.mayAct('look', c))
    if (seen.kind === 'stopped') return save({ status: 'unsure', waitSeconds: 60, problem: 'stopped before looking', went: 'unsure', untried: true })
    if (seen.kind === 'found') return save({ status: 'sent', ts: seen.ts })
    // Still not known: never guess by posting again.
    if (seen.kind === 'unknown') return save({ status: spent ? 'needs_person' : 'unsure', waitSeconds: backoff(c.attempts), problem: seen.problem, went: 'unsure' })
    if (c.old) return save({ status: 'cancelled', problem: 'checked: not posted, and no longer needed' })
    // Lost every time, and each time the channel was read to be sure: stop trying.
    if (c.attempts > MAX_TRIES) return save({ status: 'needs_person', problem: 'Slack never confirmed it, and it is not in the channel' })
    if (c.moved) return save({ status: spent ? 'needs_person' : 'pending', problem: 'checked: not posted in the old channel' })
  }
  // However it got here, it is never tried more often than this.
  if (c.attempts > MAX_TRIES) return save({ status: 'needs_person', problem: 'tried as often as allowed' })
  const sent = await d.slack.send(to, c.id, clientMessage({ ...c, siteUrl: d.siteUrl }), () => d.store.mayAct('message', c))
  switch (sent.kind) {
    case 'sent': return save({ status: 'sent', ts: sent.ts })
    case 'stopped': return save({ status: 'pending', waitSeconds: 60, problem: 'stopped before posting', untried: true })
    case 'unsure': return save({ status: 'unsure', waitSeconds: 60, problem: sent.problem, went: 'unsure' })
    case 'retry': return save({ status: spent ? 'needs_person' : 'pending', waitSeconds: Math.max(sent.waitSeconds, backoff(c.attempts)), problem: sent.problem })
    case 'refused': return save({ status: 'needs_person', problem: sent.problem })
    case 'elsewhere': return save({ status: 'needs_person', problem: sent.problem, went: 'elsewhere' })
  }
}

/** Each message is counted once, as exactly what is known about it. 'stopped' is anything whose result was not saved: it is not progress. */
export interface TickResult { steps: number; stopped: number; sent: number; notSent: number; unsure: number; elsewhere: number; failed: number }

/**
 * Work until there is nothing due or the time is up. Requests and messages each get at least one turn in every pass, and
 * a fault in one never stops the other, so a slow or broken Slack can never hold up the work, or the reverse.
 */
export async function tick(d: RouteDeps, budgetMs = 40_000): Promise<TickResult> {
  const now = d.now ?? Date.now
  const count: TickResult = { steps: 0, stopped: 0, sent: 0, notSent: 0, unsure: 0, elsewhere: 0, failed: 0 }
  const drain = async <T extends string>(once: (d: RouteDeps) => Promise<T | null>, add: (r: T) => void) => {
    const start = now()
    try {
      do { const r = await once(d); if (r === null) return; add(r) } while (now() - start < budgetMs / 2)
    } catch (e) { count.failed += 1; console.error('[client-route] pass:', reason(e)) }
  }
  await drain(messageOnce, (r) => { count[r === 'not_sent' ? 'notSent' : r] += 1 })
  await drain(runOnce, (r) => { count[r === 'failed' || r === 'stopped' ? r : 'steps'] += 1 })
  return count
}
