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
  /** 'stopped': switched off or taken over, so Pi must not be asked. */
  reservePlan(c: RunClaim): Promise<'ok' | 'limit' | 'stopped'>
  autoScope(c: RunClaim): Promise<boolean>
  claimMessage(): Promise<MessageClaim | null>
  saveMessage(c: MessageClaim, to: { status: 'sent' | 'pending' | 'unsure' | 'needs_person' | 'cancelled'; ts?: string; waitSeconds?: number; problem?: string
    /** We cannot tell whether it was posted. */ maybeSent?: boolean; /** Stopped before trying, so it is not a used try. */ untried?: boolean }): Promise<boolean>
  claimWelcome(): Promise<WelcomeClaim | null>
  saveWelcome(c: WelcomeClaim, to: { status: 'welcomed' | 'paid' | 'needs_person'; waitSeconds?: number; problem?: string; untried?: boolean }): Promise<boolean>
  /** Asked immediately before every outside call: still ours, still switched on, still true. */
  mayAct(what: 'run' | 'message' | 'welcome', c: { id: string; lease: string }): Promise<boolean>
}

export interface RouteDeps {
  store: RouteStore
  /** Creates or finds the one task for this item, and links it. */
  bridge(item: RunClaim['item']): Promise<{ ok: true } | { ok: false; reason: string }>
  synthex: SynthexPort
  pi: PiPort | null
  slack: SlackPort | null
  welcome(c: WelcomeClaim, mayAct: () => Promise<boolean>): Promise<'sent' | 'stopped'>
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
// "agreed". A request may only be agreed without a person when EVERY word in it is on this short list, and it says both
// what to do and what to do it to. That covers small changes to wording, pictures and layout. Anything else, a number, a
// name, a sign, another alphabet, one word alone, goes to a person.
const ACTIONS = `change correct fix lower make move read replace swap tidy update`.split(' ')
const THINGS = `button buttons colour colours footer gallery header heading headings icon image images layout link links menu page pages paragraph photo photos
picture pictures sentence spacing spelling text title typo typos wording word words mistake mistakes`.split(/\s+/)
const SMALL_CHANGE = new Set([...ACTIONS, ...THINGS, ...`a an and are at be bigger blurry bottom broken can christmas closing contact
could darker easier file for from hello hi higher holiday home hours in is it
larger left lighter mobile my new of old on opening our out
phone phones please right small smaller space tablet thank thanks
that the there these they this to top us we wider with working works wrong you`.split(/\s+/)])
const wordsIn = (text: string) => text.toLowerCase().split(/[^a-z]+/).filter(Boolean)

export function smallChange(text: string): boolean {
  if (text.length > 300 || !/^[A-Za-z ,.!?'\n-]+$/.test(text)) return false
  const words = wordsIn(text)
  return words.every((w) => SMALL_CHANGE.has(w)) && ACTIONS.some((w) => words.includes(w)) && THINGS.some((w) => words.includes(w))
}

// An AI plan is shown to a client only when every word in it is on this list of plain website words. A list of banned
// words always has a gap ("fifty AUD", "in two hours", "more bookings"), so there are no numbers, prices, dates, times,
// results, names or promises here to choose from. Any other plan is not lost: a person reads it and writes to the client.
const PLAN_WORDS = new Set([...ACTIONS, ...THINGS, ...`a about across add added adding after align aligned all also an and any are as ask asked at back background bar before below beside
between bigger blurry both bottom broken but by can centre changed changes changing check checked checking clear clearer client closing column computer computers
consistent contact correctly corrected current darker describe describes design different display each easier edit every existing fits fixed fixing
following font fonts for form from have heading help home how if in information into is it its keep kept larger left lighter like line lines
list look looks made making match matches mobile moved name need needed new next no not of old on once one only opening or original other our out over
part phone phones place placed please position preview read readable reading ready remove removed replaced replacing review reads right row same
screen screens section sections see send sent sharp sharper show shown shows side site size sized sizes small smaller so
space spaced style swapped tablet tablets test tested than that the their them then there these they this those tidied to top
try unchanged under updated updating us use used using version want way we website what when where which while wide wider will with without work works
working would wrong you your`.split(/\s+/)])

export function fitToShow(plan: Plan): boolean {
  const text = [plan.summary, ...plan.steps, ...plan.questions].join('\n')
  return /^[A-Za-z ,.:;!?'\n-]+$/.test(text) && wordsIn(text.replace(/\bopening hours\b/gi, 'opening')).every((w) => PLAN_WORDS.has(w))
}

const reason = (e: unknown) => (e instanceof Error ? e.message : 'unknown problem').slice(0, 200)

export async function runOnce(d: RouteDeps): Promise<string | null> {
  const c = await d.store.claimRun()
  if (!c) return null
  const now = d.now ?? Date.now
  // Switched off, or no longer ours: save nothing. The same step runs again when the route is back on.
  const release = () => d.store.saveRun(c, { step: c.step, status: 'active' })
  try {
    switch (c.step) {
      case 'task': {
        const out = await d.bridge(c.item)
        if (!out.ok) throw new Error(`task: ${out.reason}`)
        await d.store.saveRun(c, { step: 'context', status: 'active' })
        break
      }
      case 'context': {
        if (!(await d.store.mayAct('run', c))) { await release(); break }
        const context = await d.synthex.read(c.tenantSlug)
        await d.store.saveRun(c, { step: 'plan', status: 'active', context })
        break
      }
      case 'plan':
      case 'await_plan': {
        if (!d.pi) { await d.store.saveRun(c, { step: c.step, status: 'needs_person', problem: 'Pi is not connected' }); break }
        const allowed = await d.store.reservePlan(c)
        if (allowed === 'stopped') { await release(); break }
        if (allowed !== 'ok') { await d.store.saveRun(c, { step: c.step, status: 'active', waitSeconds: 3600, problem: 'daily plan limit reached' }); break }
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
        // The title is only the start of the client's words, so it is never counted as extra words.
        const asked = c.item.client_text ?? c.item.title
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
    if (seen.kind === 'unknown') { await d.store.saveMessage(c, { status: spent ? 'needs_person' : 'unsure', waitSeconds: backoff(c.attempts), problem: seen.problem, maybeSent: true }); return c.id }
    // Not there. If the news is old or the channel has changed, put it back so the next claim decides again.
    if (c.stale) { await d.store.saveMessage(c, { status: 'pending', problem: 'checked: not posted' }); return c.id }
    // Lost every time, and each time the channel was read to be sure: stop trying.
    if (c.attempts > MAX_TRIES) { await d.store.saveMessage(c, { status: 'needs_person', problem: 'Slack never confirmed it, and it is not in the channel' }); return c.id }
  }
  if (!message) { await d.store.saveMessage(c, { status: 'cancelled', problem: 'no review address set' }); return c.id }
  const sent: SendResult = await d.slack.send(to, c.id, message, () => d.store.mayAct('message', c))
  if (sent.kind === 'sent') await d.store.saveMessage(c, { status: 'sent', ts: sent.ts })
  else if (sent.kind === 'stopped') await d.store.saveMessage(c, { status: 'pending', waitSeconds: 60, problem: 'stopped before posting', untried: true })
  else if (sent.kind === 'unsure') await d.store.saveMessage(c, { status: 'unsure', waitSeconds: 60, problem: sent.problem, maybeSent: true })
  else if (sent.kind === 'retry' && !spent) await d.store.saveMessage(c, { status: 'pending', waitSeconds: Math.max(sent.waitSeconds, backoff(c.attempts)), problem: sent.problem })
  else await d.store.saveMessage(c, { status: 'needs_person', problem: sent.problem, maybeSent: sent.kind === 'refused' && sent.posted === true })
  return c.id
}

export async function welcomeOnce(d: RouteDeps): Promise<string | null> {
  const c = await d.store.claimWelcome()
  if (!c) return null
  try {
    const done = await d.welcome(c, () => d.store.mayAct('welcome', c))
    await d.store.saveWelcome(c, done === 'sent' ? { status: 'welcomed' } : { status: 'paid', waitSeconds: 60, problem: 'stopped before sending', untried: true })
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
  // Each kind of work has its own share, counted from when it starts, so one slow outside system cannot use up the time of
  // the others. Nothing new starts after the whole time is up.
  const drain = async (key: keyof typeof count, once: (d: RouteDeps) => Promise<string | null>, share: number) => {
    const from = now()
    while (now() - from < budgetMs * share && now() - start < budgetMs && (await once(d)) !== null) count[key] += 1
  }
  await drain('messages', messageOnce, 0.25)
  await drain('welcomes', welcomeOnce, 0.2)
  await drain('steps', runOnce, 0.35)
  await drain('messages', messageOnce, 1)
  return count
}
