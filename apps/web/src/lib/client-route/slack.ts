// Posts one message to one client's Slack channel, once. Slack has no "send this only once" switch, so each post
// carries its own id as message metadata, and after a lost answer we read the channel for that id before trying again.

import type { ClientMessage } from './words'

export type SendResult =
  | { kind: 'sent'; ts: string }
  | { kind: 'retry'; problem: string; waitSeconds: number }
  /** Slack may or may not have posted it. */
  | { kind: 'unsure'; problem: string }
  /** Not posted. posted: Slack did post it, but not where we asked. */
  | { kind: 'refused'; problem: string; posted?: true }
  /** The route was switched off, or this is no longer true. Nothing was posted. */
  | { kind: 'stopped' }
export type FindResult = { kind: 'found'; ts: string } | { kind: 'absent' } | { kind: 'unknown'; problem: string }

export interface SlackPort {
  /** mayPost is asked at the last moment, after the workspace check and immediately before the post. */
  send(to: { teamId: string; channelId: string }, id: string, message: ClientMessage, mayPost: () => Promise<boolean>): Promise<SendResult>
  find(to: { teamId: string; channelId: string }, id: string, since: string): Promise<FindResult>
}

export const EVENT_TYPE = 'client_route_message'
const TIMEOUT_MS = 10_000
const BUSY = new Set(['ratelimited', 'rate_limited', 'internal_error', 'fatal_error', 'service_unavailable', 'request_timeout'])
/** After these answers Slack may already have posted the message. */
const MAYBE_POSTED = new Set(['internal_error', 'fatal_error', 'service_unavailable', 'request_timeout'])
const MAX_PAGES = 5

type Json = Record<string, unknown>

export function slackPort(token: string, fetcher: typeof fetch = fetch): SlackPort {
  const call = async (method: string, body: Json): Promise<{ status: number; retryAfter: number; json: Json | null }> => {
    const res = await fetcher(`https://slack.com/api/${method}`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json; charset=utf-8' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      redirect: 'error',
    })
    const json = (await res.json().catch(() => null)) as Json | null
    return { status: res.status, retryAfter: Math.min(3600, Number(res.headers.get('retry-after')) || 60), json }
  }

  // The key must belong to the workspace the client agreed to. A key for another workspace is refused before any post.
  const teamMatches = async (teamId: string): Promise<true | string> => {
    try {
      const { json } = await call('auth.test', {})
      if (json?.ok !== true) return `workspace check failed: ${String(json?.error ?? 'no answer')}`
      return json.team_id === teamId ? true : 'wrong_workspace'
    } catch { return 'workspace check failed: no answer' }
  }

  return {
    async send(to, id, message, mayPost) {
      const team = await teamMatches(to.teamId)
      if (team === 'wrong_workspace') return { kind: 'refused', problem: team }
      if (team !== true) return { kind: 'retry', problem: team, waitSeconds: 120 }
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
      if (json?.ok === true && typeof json.ts === 'string') {
        return json.channel === to.channelId ? { kind: 'sent', ts: json.ts } : { kind: 'refused', problem: 'posted_to_other_channel', posted: true }
      }
      const error = typeof json?.error === 'string' ? json.error : `http_${status}`
      if (status === 429 || error === 'ratelimited' || error === 'rate_limited') return { kind: 'retry', problem: 'Slack is busy', waitSeconds: retryAfter }
      if (!json || status >= 500 || MAYBE_POSTED.has(error) || json.ok === true) return { kind: 'unsure', problem: error }
      if (BUSY.has(error)) return { kind: 'retry', problem: error, waitSeconds: 120 }
      return { kind: 'refused', problem: error }
    },

    async find(to, id, since) {
      const team = await teamMatches(to.teamId)
      if (team !== true) return { kind: 'unknown', problem: team }
      const oldest = String(Math.floor(Date.parse(since) / 1000) - 60)
      let cursor: string | undefined
      for (let page = 0; page < MAX_PAGES; page++) {
        try {
          const { json } = await call('conversations.history', {
            channel: to.channelId, oldest, limit: 200, include_all_metadata: true, ...(cursor ? { cursor } : {}),
          })
          if (json?.ok !== true || !Array.isArray(json.messages)) return { kind: 'unknown', problem: String(json?.error ?? 'no answer') }
          for (const m of json.messages as Json[]) {
            const meta = m.metadata as { event_type?: unknown; event_payload?: { id?: unknown } } | undefined
            if (meta?.event_type === EVENT_TYPE && meta.event_payload?.id === id && typeof m.ts === 'string') return { kind: 'found', ts: m.ts }
          }
          cursor = (json.response_metadata as { next_cursor?: string } | undefined)?.next_cursor || undefined
          if (!cursor) return json.has_more === true ? { kind: 'unknown', problem: 'history was cut short' } : { kind: 'absent' }
        } catch { return { kind: 'unknown', problem: 'no answer from Slack' } }
      }
      return { kind: 'unknown', problem: 'too many messages to check' }
    },
  }
}
