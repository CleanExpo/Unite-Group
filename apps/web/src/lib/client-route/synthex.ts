// What Synthex already knows about this client: their offers, customers, goals and limits. Read only, through Synthex's
// own MCP door. A Synthex key opens exactly one business, so each client has their own key: SYNTHEX_CLIENT_KEYS is a JSON
// object of tenant slug to key. No key for a client means "not connected", never another client's key.

import { secureUrl } from './pi'

export type SynthexContext =
  | { status: 'not_connected' }
  | { status: 'no_profile' }
  | { status: 'ok'; readAt: string; profile: Record<string, unknown> }

export interface SynthexPort { read(tenantSlug: string): Promise<SynthexContext> }

const FIELDS = ['icp', 'offers', 'goals', 'channels', 'constraints', 'toneKeywords', 'antiPatterns'] as const
const MAX_FIELD = 1200

export function clientKeys(raw: string | undefined): Record<string, string> {
  if (!raw?.trim()) return {}
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    // A client named twice would quietly keep only one of the keys. Written out again it is then shorter, so that is refused too.
    if (JSON.stringify(parsed).length !== raw.replace(/\s/g, '').length) return {}
    const entries = Object.entries(parsed as Record<string, unknown>)
    // One bad entry refuses the whole list. A key is used exactly as written, so a space anywhere in it is a mistake, and
    // one key for two clients would show one client's details in the other's plan.
    const good = entries.every((e): e is [string, string] => /^[a-z0-9-]{1,64}$/.test(e[0]) && typeof e[1] === 'string' && /^[\x21-\x7e]{1,500}$/.test(e[1]))
    return good && new Set(entries.map((e) => e[1])).size === entries.length ? (Object.fromEntries(entries) as Record<string, string>) : {}
  } catch { return {} }
}

/** The JSON-RPC answer, whether the door replied as plain JSON or as an event stream. */
export function parseRpc(body: string): Record<string, unknown> | null {
  const text = body.trimStart().startsWith('{') ? body : body.split('\n').filter((l) => l.startsWith('data:')).pop()?.slice(5) ?? ''
  try { return JSON.parse(text) as Record<string, unknown> } catch { return null }
}

export function synthexPort(baseUrl: string, keys: Record<string, string>, fetcher: typeof fetch = fetch): SynthexPort {
  return {
    async read(tenantSlug) {
      const key = Object.hasOwn(keys, tenantSlug) ? keys[tenantSlug] : undefined
      if (!key) return { status: 'not_connected' }
      const res = await fetcher(secureUrl('/api/mcp/mcp', baseUrl), {
        method: 'POST',
        headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'context_get_client_profile', arguments: {} } }),
        signal: AbortSignal.timeout(15_000),
        redirect: 'error',
      })
      if (!res.ok) throw new Error(`Synthex answered ${res.status}`)
      const rpc = parseRpc(await res.text())
      const result = rpc?.result as { isError?: boolean; structuredContent?: { profile?: unknown } } | undefined
      if (!result || result.isError || !result.structuredContent || !('profile' in result.structuredContent)) throw new Error('Synthex gave an answer we could not read')
      const profile = result.structuredContent.profile as Record<string, unknown> | null
      if (!profile) return { status: 'no_profile' }
      const kept: Record<string, unknown> = {}
      for (const f of FIELDS) {
        const v = profile[f]
        if (v === null || v === undefined) continue
        const text = typeof v === 'string' ? v : JSON.stringify(v)
        kept[f] = text.slice(0, MAX_FIELD)
      }
      return { status: 'ok', readAt: new Date().toISOString(), profile: kept }
    },
  }
}
