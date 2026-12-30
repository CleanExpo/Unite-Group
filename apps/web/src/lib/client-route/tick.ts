// One pass of the client route: welcome new buyers, move requests along, send messages. Every step claims its row under a
// lease, does one thing, and saves. Nothing here can release, spend or change a website; those stay with a person.

import type { PiPort, Plan } from './pi'
import type { SendResult, SlackPort } from './slack'
import type { SynthexContext, SynthexPort } from './synthex'
import { clientMessage, type MessageKind } from './words'

export interface RunClaim {
  id: string; lease: string; step: 'task' | 'context' | 'plan' | 'await_plan' | 'decide'; attempts: number; round: number; tenantSlug: string
  context: SynthexContext | null; plan: Plan | null; planRequestedAt: string | null
  item: { id: string; tenant_slug: string; project_id: string; kind: string; title: string; client_text: string | null; client_note: string | null
    source: string; source_ref: string | null; author_kind: string; cc_task_id: string | null; state: string }
  client: { businessName: string; autoScopeApprovedBy: string | null; autoScopeMonthlyLimit: number }
}
export interface MessageClaim {
  id: string; lease: string; kind: MessageKind; attempts: number; tenantSlug: string; teamId: string; channelId: string
  checkFirst: boolean; since: string; stale: boolean; referralCode: string; requestedAt: string | null
}
export interface WelcomeClaim { id: string; lease: string; attempts: number; tenantSlug: string; email: string; businessName: string; packageId: string }

export interface RouteStore {
  claimRun(): Promise<RunClaim | null>
  saveRun(c: RunClaim, to: { step: string; status: 'active' | 'done' | 'needs_person'; waitSeconds?: number; context?: SynthexContext; plan?: Plan; problem?: string
    /** This try failed. Waiting for Pi is not a failure. */ failed?: boolean; showPlan?: boolean }): Promise<boolean>
  reservePlan(c: RunClaim): Promise<boolean>
  autoScope(c: RunClaim): Promise<boolean>
  claimMessage(): Promise<MessageClaim | null>
  saveMessage(c: MessageClaim, to: { status: 'sent' | 'pending' | 'unsure' | 'needs_person' | 'cancelled'; ts?: string; waitSeconds?: number; problem?: string }): Promise<boolean>
  claimWelcome(): Promise<WelcomeClaim | null>
  saveWelcome(c: WelcomeClaim, to: { status: 'welcomed' | 'paid' | 'needs_person'; waitSeconds?: number; problem?: string }): Promise<boolean>
}

export interface RouteDeps {
  store: RouteStore
  /** Creates or finds the one task for this item, and links it. */
  bridge(item: RunClaim['item']): Promise<{ ok: true } | { ok: false; reason: string }>
  synthex: SynthexPort
  pi: PiPort | null
  slack: SlackPort | null
  welcome(c: WelcomeClaim): Promise<void>
  siteUrl: string
  reviewUrl: string | null
  now?: () => number
}

const MAX_TRIES = 6
/** 1, 2, 4, 8, 16 minutes. */
export const backoff = (attempts: number) => Math.min(3600, 60 * 2 ** Math.max(0, attempts - 1))
/** How long Pi may take before a person is told. */
const PLAN_PATIENCE_MS = 2 * 60 * 60 * 1000

// The plan was written by an AI that read the client's own words, so it can never be the only thing between a request and
// "agreed". A request may only be agreed without a person when EVERY word in it is on this short list. That covers small
// changes to wording, pictures and layout. Anything else, a number, a name, a sign, another alphabet, goes to a person.
const SMALL_CHANGE = new Set(`a an and are at be bigger blurry bottom broken button buttons can change christmas closing colour colours contact
correct could darker easier file fix footer for from gallery header heading headings hello hi higher holiday home hours icon image images in is it
larger layout left lighter link links lower make menu mistake mistakes mobile move my new of old on opening our out page pages paragraph
phone phones photo photos picture pictures please read replace right sentence small smaller space spacing spelling swap tablet text thank thanks
that the there these they this tidy title to top typo typos update us we wider with word wording words working works wrong you`.split(/\s+/))

export function smallChange(text: string): boolean {
  if (text.length > 300 || !/^[A-Za-z ,.!?'\n-]+$/.test(text)) return false
  const words = text.toLowerCase().split(/[^a-z]+/).filter(Boolean)
  return words.length >= 2 && words.every((w) => SMALL_CHANGE.has(w))
}

// An AI plan is shown to a client only when it makes no promise, names no price and stays off subjects that need a person.
const NOT_FOR_AI = /[$%€£0-9]|\b(promise\w*|will bring|double|triple|sales|customers?|calls|leads|enquir\w+|revenue|profits?|today|tonight|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day|weeks?|months?|days?|hours of|within|january|february|march|april|june|july|august|september|october|november|december|deadline|price|prices|pricing|costs?|pay|payments?|refunds?|discounts?|invoice|free|guarantee\w*|warrant\w*|legal|lawyer|contract|privacy|passwords?|login|bank|bsb|medical|cures?|treatment|health|insurance|reviews?|testimonials?|ranks?|ranking|rankings|number one|no\.? ?1|first (?:on|in|place|page)|top of google|best|leading|certified|approved|dollars?)\b/i

export function fitToShow(plan: Plan): boolean {
  const words = [plan.summary, ...plan.steps, ...plan.questions].join('\n').normalize('NFKC')
  return /^[\p{Script=Latin}\p{Script=Common}]+$/u.test(words) && !/[\u200B-\u200F\u2060\uFEFF\u00AD<>]/.test(words) && !NOT_FOR_AI.test(words)
}

const reason = (e: unknown) => (e instanceof Error ? e.message : 'unknown problem').slice(0, 200)

export async function runOnce(d: RouteDeps): Promise<string | null> {
  const c = await d.store.claimRun()
  if (!c) return null
  const now = d.now ?? Date.now
  try {
    switch (c.step) {
      case 'task': {
        const out = await d.bridge(c.item)
        if (!out.ok) throw new Error(`task: ${out.reason}`)
        await d.store.saveRun(c, { step: 'context', status: 'active' })
        break
      }
      case 'context': {
        const context = await d.synthex.read(c.tenantSlug)
        await d.store.saveRun(c, { step: 'plan', status: 'active', context })
        break
      }
      case 'plan':
      case 'await_plan': {
        if (!d.pi) { await d.store.saveRun(c, { step: c.step, status: 'needs_person', problem: 'Pi is not connected' }); break }
        if (!(await d.store.reservePlan(c))) { await d.store.saveRun(c, { step: c.step, status: 'active', waitSeconds: 3600, problem: 'daily plan limit reached' }); break }
        const answer = await d.pi.plan({
          trackingId: c.id, businessName: c.client.businessName, kind: c.item.kind, requestText: c.item.client_text ?? c.item.title,
          clientNote: c.item.client_note, context: c.context ?? { status: 'not_connected' },
        })
        if (answer.kind === 'refused') await d.store.saveRun(c, { step: 'await_plan', status: 'needs_person', problem: answer.problem })
        else if (answer.kind === 'ready') await d.store.saveRun(c, { step: 'decide', status: 'active', plan: answer.plan, showPlan: fitToShow(answer.plan) })
        else if (c.planRequestedAt && now() - Date.parse(c.planRequestedAt) > PLAN_PATIENCE_MS) await d.store.saveRun(c, { step: 'await_plan', status: 'needs_person', problem: 'Pi took too long' })
        else await d.store.saveRun(c, { step: 'await_plan', status: 'active', waitSeconds: 60 })
        break
      }
      case 'decide': {
        const asked = `${c.item.title}\n${c.item.client_text ?? ''}`
        const agreed = c.plan !== null && c.plan.questions.length === 0 && c.item.client_note === null
          && smallChange(asked) && fitToShow(c.plan) && (await d.store.autoScope(c))
        await d.store.saveRun(c, agreed ? { step: 'finished', status: 'done' } : { step: 'decide', status: 'needs_person', problem: 'plan ready: needs a yes' })
        break
      }
    }
  } catch (e) {
    const spent = c.attempts >= MAX_TRIES
    await d.store.saveRun(c, { step: c.step, status: spent ? 'needs_person' : 'active', waitSeconds: backoff(c.attempts), problem: reason(e), failed: true })
  }
  return c.id
}

export async function messageOnce(d: RouteDeps): Promise<string | null> {
  if (!d.slack) return null
  const c = await d.store.claimMessage()
  if (!c) return null
  const to = { teamId: c.teamId, channelId: c.channelId }
  const spent = c.attempts >= MAX_TRIES
  const message = clientMessage({ kind: c.kind, requestedAt: c.requestedAt, siteUrl: d.siteUrl, reviewUrl: d.reviewUrl, referralCode: c.referralCode })
  if (c.checkFirst) {
    const seen = await d.slack.find(to, c.id, c.since)
    if (seen.kind === 'found') { await d.store.saveMessage(c, { status: 'sent', ts: seen.ts }); return c.id }
    // Still not known: never guess by posting again.
    if (seen.kind === 'unknown') { await d.store.saveMessage(c, { status: spent ? 'needs_person' : 'unsure', waitSeconds: backoff(c.attempts), problem: seen.problem }); return c.id }
    // Not there. If the news is old or the channel has changed, put it back so the next claim decides again.
    if (c.stale) { await d.store.saveMessage(c, { status: 'pending', problem: 'checked: not posted' }); return c.id }
  }
  if (!message) { await d.store.saveMessage(c, { status: 'cancelled', problem: 'no review address set' }); return c.id }
  const sent: SendResult = await d.slack.send(to, c.id, message)
  if (sent.kind === 'sent') await d.store.saveMessage(c, { status: 'sent', ts: sent.ts })
  else if (sent.kind === 'unsure') await d.store.saveMessage(c, { status: 'unsure', waitSeconds: 60, problem: sent.problem })
  else if (sent.kind === 'retry' && !spent) await d.store.saveMessage(c, { status: 'pending', waitSeconds: Math.max(sent.waitSeconds, backoff(c.attempts)), problem: sent.problem })
  else await d.store.saveMessage(c, { status: 'needs_person', problem: sent.problem })
  return c.id
}

export async function welcomeOnce(d: RouteDeps): Promise<string | null> {
  const c = await d.store.claimWelcome()
  if (!c) return null
  try {
    await d.welcome(c)
    await d.store.saveWelcome(c, { status: 'welcomed' })
  } catch (e) {
    await d.store.saveWelcome(c, { status: c.attempts >= MAX_TRIES ? 'needs_person' : 'paid', waitSeconds: backoff(c.attempts), problem: reason(e) })
  }
  return c.id
}

/** Work until there is nothing due or the time is up. */
export async function tick(d: RouteDeps, budgetMs = 40_000): Promise<{ welcomes: number; steps: number; messages: number }> {
  const now = d.now ?? Date.now
  const start = now()
  const count = { welcomes: 0, steps: 0, messages: 0 }
  // Each kind of work has its own share of the time, so one slow outside system cannot hold up the rest.
  const drain = async (key: keyof typeof count, once: (d: RouteDeps) => Promise<string | null>, share: number) => {
    while (now() - start < budgetMs * share && (await once(d)) !== null) count[key] += 1
  }
  await drain('welcomes', welcomeOnce, 0.25)
  await drain('messages', messageOnce, 0.4)
  await drain('steps', runOnce, 0.75)
  await drain('messages', messageOnce, 1)
  return count
}
