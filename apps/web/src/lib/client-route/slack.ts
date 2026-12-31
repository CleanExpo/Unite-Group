// Posts one message to one client's private Slack channel, once. Slack has no "send this only once" switch, so each post
// carries its own id as message metadata, and after a lost answer we read the channel for that id before trying again.

import type { ClientMessage } from './words'

export type SendResult =
  | { kind: 'sent'; ts: string }
  | { kind: 'retry'; problem: string; waitSeconds: number }
  /** Slack may or may not have posted it. */
  | { kind: 'unsure'; problem: string }
  /** Not posted. */
  | { kind: 'refused'; problem: string }
  /** Slack says it did post it, but not where we asked. */
  | { kind: 'elsewhere'; problem: string }
  /** The route was switched off, or this is no longer true. Nothing was posted. */
  | { kind: 'stopped' }
export type FindResult = { kind: 'found'; ts: string } | { kind: 'absent' } | { kind: 'unknown'; problem: string }
  /** The route was switched off before the whole channel was read. */
  | { kind: 'stopped' }

export interface SlackPort {
  /** mayPost is asked before every call to Slack, and last of all immediately before the post. */
  send(to: { teamId: string; channelId: string }, id: string, message: ClientMessage, mayPost: () => Promise<boolean>): Promise<SendResult>
  /** mayLook is asked before every call to Slack. */
  find(to: { teamId: string; channelId: string }, id: string, since: string, mayLook: () => Promise<boolean>): Promise<FindResult>
}

export const EVENT_TYPE = 'client_route_message'
const TIMEOUT_MS = 10_000
/** Looking back through a channel never takes longer than this in all. */
const LOOK_MS = 25_000
const BUSY = new Set(['ratelimited', 'rate_limited', 'internal_error', 'fatal_error', 'service_unavailable', 'request_timeout'])
/** After these answers Slack may already have posted the message. */
const MAYBE_POSTED = new Set(['internal_error', 'fatal_error', 'service_unavailable', 'request_timeout'])
const MAX_PAGES = 5

type Json = Record<string, unknown>
const words = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() !== '' ? v : undefined)

export function slackPort(token: string, fetcher: typeof fetch = fetch, now: () => number = Date.now): SlackPort {
  // Slack takes JSON only for posting. Every question is sent as a plain form, which all of its methods accept.
  const call = async (method: string, body: Json, timeout = TIMEOUT_MS): Promise<{ status: number; retryAfter: number; json: Json | null }> => {
    const res = await fetcher(`https://slack.com/api/${method}`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': method === 'chat.postMessage' ? 'application/json; charset=utf-8' : 'application/x-www-form-urlencoded' },
      body: method === 'chat.postMessage' ? JSON.stringify(body) : new URLSearchParams(Object.entries(body).map(([k, v]) => [k, String(v)])).toString(),
      signal: AbortSignal.timeout(Math.max(1, timeout)),
      redirect: 'error',
    })
    const json = (await res.json().catch(() => null)) as Json | null
    return { status: res.status, retryAfter: Math.min(3600, Number(res.headers.get('retry-after')) || 60), json }
  }

  // The key must belong to the workspace the client agreed to. A key for another workspace is refused before any post.
  /** Our own numbers as a poster in Slack, from the workspace check. */
  let us: { bot?: string; user?: string } = {}
  const teamMatches = async (teamId: string): Promise<true | string> => {
    try {
      const { json } = await call('auth.test', {})
      if (json?.ok !== true) return `workspace check failed: ${String(json?.error ?? 'no answer')}`
      us = { bot: words(json.bot_id), user: words(json.user_id) }
      if (!words(json.team_id)) return 'workspace check failed: Slack did not say which workspace'
      return json.team_id === teamId ? true : 'wrong_workspace'
    } catch { return 'workspace check failed: no answer' }
  }

  /** Could this message in the channel be one of ours? Yes, unless Slack says who wrote it and it is not us. */
  const maybeOurs = (m: Json) => {
    const bot = words(m.bot_id); const user = words(m.user)
    if ((bot && bot === us.bot) || (user && user === us.user)) return true
    // Someone else's number rules it out only when we know our own to compare it with.
    return bot ? !us.bot : !user || !us.user
  }

  // Read again before every post, because a channel can be opened up at any time: it must be private, in use, not shared
  // with another company, and we must be in it. Anything else, or an answer that does not say so, is refused.
  const channelIsPrivate = async (channelId: string): Promise<true | { refuse: boolean; problem: string }> => {
    try {
      const { status, json } = await call('conversations.info', { channel: channelId })
      if (json?.ok !== true) {
        const error = words(json?.error) ?? `http_${status}`
        return { refuse: json?.ok === false && words(json.error) !== undefined && status < 500 && status !== 429 && !BUSY.has(error), problem: `channel check failed: ${error}` }
      }
      const c = (json.channel ?? {}) as Json
      if (!words(c.id)) return { refuse: false, problem: 'channel check failed: Slack did not say which channel' }
      const ok = c.id === channelId && c.is_private === true && c.is_member === true && c.is_archived === false
        && c.is_im !== true && c.is_mpim !== true && c.is_shared === false && c.is_ext_shared === false && c.is_pending_ext_shared === false
      return ok ? true : { refuse: true, problem: 'the channel is not a private channel of ours' }
    } catch { return { refuse: false, problem: 'channel check failed: no answer' } }
  }

  return {
    async send(to, id, message, mayPost) {
      if (!(await mayPost())) return { kind: 'stopped' }
      const team = await teamMatches(to.teamId)
      if (team === 'wrong_workspace') return { kind: 'refused', problem: team }
      if (team !== true) return { kind: 'retry', problem: team, waitSeconds: 120 }
      if (!(await mayPost())) return { kind: 'stopped' }
      const channel = await channelIsPrivate(to.channelId)
      if (channel !== true) return channel.refuse ? { kind: 'refused', problem: channel.problem } : { kind: 'retry', problem: channel.problem, waitSeconds: 120 }
      if (!(await mayPost())) return { kind: 'stopped' }
      let answer
      try {
        answer = await call('chat.postMessage', {
          channel: to.channelId,
          text: message.text,
          unfurl_links: false,
          unfurl_media: false,
          blocks: [
            { type: 'section', text: { type: 'plain_text', text: message.text } },
            { type: 'actions', elements: [{ type: 'button', text: { type: 'plain_text', text: message.button.label }, url: message.button.url, action_id: 'open' }] },
          ],
          metadata: { event_type: EVENT_TYPE, event_payload: { id } },
        })
      } catch {
        return { kind: 'unsure', problem: 'no answer from Slack' }
      }
      const { status, retryAfter, json } = answer
      const ts = words(json?.ts); const where = words(json?.channel)
      if (json?.ok === true) {
        // Only a complete answer is a receipt, and only a channel Slack names is the wrong one. Otherwise we look for it.
        if (!ts || !where || !/^[A-Z0-9]{2,30}$/.test(where)) return { kind: 'unsure', problem: 'Slack took it but did not say where' }
        return where === to.channelId ? { kind: 'sent', ts } : { kind: 'elsewhere', problem: `Slack put it in ${where}` }
      }
      const error = words(json?.error) ?? `http_${status}`
      if (status === 429 || error === 'ratelimited' || error === 'rate_limited') return { kind: 'retry', problem: 'Slack is busy', waitSeconds: retryAfter }
      // "It did not go out" is said only when Slack plainly refused it, and said why.
      if (json?.ok !== false || !words(json.error) || status >= 500 || MAYBE_POSTED.has(error)) return { kind: 'unsure', problem: error }
      if (BUSY.has(error)) return { kind: 'retry', problem: error, waitSeconds: 120 }
      return { kind: 'refused', problem: error }
    },

    async find(to, id, since, mayLook) {
      const end = now() + LOOK_MS
      if (!(await mayLook())) return { kind: 'stopped' }
      const team = await teamMatches(to.teamId)
      if (team !== true) return { kind: 'unknown', problem: team }
      const oldest = String(Math.floor(Date.parse(since) / 1000) - 60)
      let cursor: string | undefined
      /** One of our own messages came back without its number: it could be this one. */
      let unnamed = false
      for (let page = 0; page < MAX_PAGES; page++) {
        const left = end - now()
        if (left <= 0) return { kind: 'unknown', problem: 'Slack was too slow to check' }
        if (!(await mayLook())) return { kind: 'stopped' }
        try {
          const { json } = await call('conversations.history', {
            channel: to.channelId, oldest, limit: 200, include_all_metadata: true, ...(cursor ? { cursor } : {}),
          }, Math.min(TIMEOUT_MS, left))
          if (json?.ok !== true || !Array.isArray(json.messages)) return { kind: 'unknown', problem: String(json?.error ?? 'no answer') }
          for (const m of json.messages as Json[]) {
            const meta = m.metadata as { event_type?: unknown; event_payload?: { id?: unknown } } | null | undefined
            const type = words(meta?.event_type); const named = words(meta?.event_payload?.id); const ts = words(m.ts)
            if (type === EVENT_TYPE && named === id && ts) return { kind: 'found', ts }
            // Ruled out only by a full label that is not this one, or by being someone else's. Anything less could be this one.
            const labelled = type !== undefined && (type !== EVENT_TYPE || (named !== undefined && named !== id))
            if (!labelled && (type === EVENT_TYPE || maybeOurs(m))) unnamed = true
          }
          cursor = (json.response_metadata as { next_cursor?: string } | undefined)?.next_cursor || undefined
          if (!cursor && unnamed) return { kind: 'unknown', problem: 'Slack did not say which of our messages is which' }
          if (!cursor) return json.has_more === false ? { kind: 'absent' } : { kind: 'unknown', problem: 'Slack did not say that was the whole history' }
        } catch { return { kind: 'unknown', problem: 'no answer from Slack' } }
      }
      return { kind: 'unknown', problem: 'too many messages to check' }
    },
  }
}
