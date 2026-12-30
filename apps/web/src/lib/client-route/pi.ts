// Asks Pi-Dev-Ops for a plan. Planning only: Pi's /api/client-plan door cannot build, release, spend or send. The tracking
// id is the request's own id, so asking twice returns the first plan. Both directions are signed with the same shared key
// over the time, the tracking id and the exact body, so an answer for one request can never be used for another.

import { createHmac, timingSafeEqual } from 'node:crypto'

import type { SynthexContext } from './synthex'

export interface PlanRequest { trackingId: string; businessName: string; kind: string; requestText: string; clientNote: string | null; context: SynthexContext }
export interface Plan {
  summary: string
  steps: string[]
  questions: string[]
  included: boolean
  risk: 'low' | 'medium' | 'high'
}
export type PlanAnswer = { kind: 'ready'; plan: Plan } | { kind: 'working' } | { kind: 'refused'; problem: string }
export interface PiPort { plan(request: PlanRequest): Promise<PlanAnswer> }

const MAX_AGE_S = 300
/** The most words Pi's door takes for one request, in characters. */
const MAX_REQUEST = 4000

/** One thing the client said after sending the request, beside what they were asked, and our words about the work that were
 *  on their screen at the time ('shown'; null when that was not kept). A 'review' is a check of finished work.
 *  'earlier' was said before questions were kept, so what they were asked is not known, and that is said. */
export interface Exchange { kind: 'question' | 'review' | 'earlier'; question: string | null; shown: string | null; verdict: 'accept' | 'request_changes' | 'answer'; /** Null only when they accepted without a word. */ answer: string | null }

/** The request and everything said since, in order, so no answer is read without its question. Null when it is too long
 *  for Pi: it is never cut, because a missing part could change what the client asked for. */
export function requestWords(request: string, exchange: Exchange[]): string | null {
  // Before anything is agreed, all that is on their screen is their own request.
  let shown = request
  const said = exchange.map((e) => {
    // Our words are given each time they changed, before the reply that was about them.
    const ours = e.shown !== null && e.shown !== shown ? `We described the work to the client as: ${e.shown}\n` : ''
    shown = e.shown ?? shown
    if (e.kind === 'question') return `${ours}We asked: ${e.question}\nThe client answered: ${e.answer}`
    if (e.kind === 'earlier' && e.verdict !== 'accept') return `The client wrote this earlier. What they were asked was not kept: ${e.answer}`
    const what = `${ours}The client checked the finished work and ${e.verdict === 'accept' ? 'accepted it' : 'asked for a change'}`
    return e.answer === null ? `${what}.` : `${what}: ${e.answer}`
  })
  const words = [request, ...said].join('\n\n')
  return [...words].length > MAX_REQUEST ? null : words
}

export function sign(key: string, timestamp: string, trackingId: string, body: string): string {
  return createHmac('sha256', key).update(`v1:${timestamp}:${trackingId}:${body}`).digest('hex')
}
function same(a: string, b: string): boolean {
  const x = Buffer.from(a); const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

const line = (v: unknown, max: number): v is string => typeof v === 'string' && v.trim() !== '' && v.length <= max
const lines = (v: unknown, count: number): v is string[] => Array.isArray(v) && v.length <= count && v.every((x) => line(x, 500))

/** Exactly the fields we asked for, or null. A half-formed plan is never shown to a client. */
export function readPlan(v: unknown): Plan | null {
  if (!v || typeof v !== 'object') return null
  const p = v as Record<string, unknown>
  if (!line(p.summary, 1200) || !lines(p.steps, 10) || p.steps.length === 0 || !lines(p.questions, 5)) return null
  if (typeof p.included !== 'boolean' || (p.risk !== 'low' && p.risk !== 'medium' && p.risk !== 'high')) return null
  return { summary: p.summary.trim(), steps: p.steps, questions: p.questions, included: p.included, risk: p.risk }
}

/** A key and a client's words never travel unencrypted. Plain http is for this machine only. */
export function secureUrl(path: string, baseUrl: string): URL {
  const url = new URL(path, baseUrl)
  if (url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname)) throw new Error('the address is not https')
  return url
}

export function piPort(baseUrl: string, key: string, fetcher: typeof fetch = fetch, now: () => number = Date.now): PiPort {
  return {
    async plan(request) {
      const body = JSON.stringify({
        tracking_id: request.trackingId, business_name: request.businessName, kind: request.kind,
        request_text: request.requestText, client_note: request.clientNote,
        context: request.context.status === 'ok' ? request.context.profile : null,
      })
      const ts = String(Math.floor(now() / 1000))
      const res = await fetcher(secureUrl('/api/client-plan', baseUrl), {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-route-timestamp': ts, 'x-route-signature': sign(key, ts, request.trackingId, body) },
        body,
        signal: AbortSignal.timeout(10_000),
        redirect: 'error',
      })
      const text = await res.text()
      if (res.status === 409 || res.status === 422) return { kind: 'refused', problem: `Pi refused the request (${res.status})` }
      if (!res.ok) throw new Error(`Pi answered ${res.status}`)
      const backTs = res.headers.get('x-route-timestamp') ?? ''
      if (!/^\d{1,12}$/.test(backTs) || Math.abs(now() / 1000 - Number(backTs)) > MAX_AGE_S
        || !same(res.headers.get('x-route-signature') ?? '', sign(key, backTs, request.trackingId, text))) throw new Error('Pi answer was not signed by Pi')
      const json = JSON.parse(text) as Record<string, unknown>
      if (json.tracking_id !== request.trackingId) throw new Error('Pi answered for a different request')
      if (json.status === 'working') return { kind: 'working' }
      if (json.status === 'refused') return { kind: 'refused', problem: 'Pi could not make a plan' }
      const plan = json.status === 'ready' ? readPlan(json.plan) : null
      if (!plan) throw new Error('Pi gave a plan we could not read')
      return { kind: 'ready', plan }
    },
  }
}
