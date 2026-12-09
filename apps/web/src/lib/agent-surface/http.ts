// Shared headers for the public catalogue. The quota numbers are the proxy's
// standard API tier (30 requests a minute). Remaining is set only when the
// proxy has just counted this request. A missing count is omitted, not invented.

import { problemResponse } from '@/lib/agent-surface/problem'

export const PUBLIC_QUOTA = { limit: 30, windowSeconds: 60 } as const

const RATE_HEADERS = {
  limit: 'x-unite-rate-limit',
  remaining: 'x-unite-rate-remaining',
  reset: 'x-unite-rate-reset',
} as const

export function quotaRequestHeaders(result: { limit: number; remaining: number; reset: number }): Record<string, string> {
  return {
    [RATE_HEADERS.limit]: String(result.limit),
    [RATE_HEADERS.remaining]: String(result.remaining),
    [RATE_HEADERS.reset]: String(result.reset),
  }
}

export function publicJsonHeaders(request?: Request): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'public, max-age=300',
    'Access-Control-Allow-Origin': '*',
    'RateLimit-Policy': `"public";q=${PUBLIC_QUOTA.limit};w=${PUBLIC_QUOTA.windowSeconds}`,
    'Link': '</openapi.json>; rel="service-desc", </developers>; rel="service-doc"',
    'Vary': 'Accept',
  }
  const remaining = request?.headers.get(RATE_HEADERS.remaining)
  const reset = request?.headers.get(RATE_HEADERS.reset)
  if (remaining && reset && /^\d+$/.test(remaining) && /^\d+$/.test(reset)) {
    const seconds = Math.max(0, Number(reset) - Math.floor(Date.now() / 1000))
    headers.RateLimit = `"public";r=${remaining};t=${seconds}`
  }
  return headers
}

export function jsonResponse(body: unknown, request?: Request, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: publicJsonHeaders(request) })
}

export function methodNotAllowed(request: Request, allow: string): Response {
  const url = new URL(request.url)
  return problemResponse({
    status: 405,
    code: 'method_not_allowed',
    detail: `${request.method} is not allowed on ${url.pathname}.`,
    instance: url.pathname,
    headers: { ...publicJsonHeaders(request), Allow: allow, 'Cache-Control': 'no-store' },
    extra: { error: `${request.method} is not allowed.` },
  })
}

export function notFound(request: Request): Response {
  const url = new URL(request.url)
  return problemResponse({
    status: 404,
    code: 'not_found',
    detail: `No public endpoint at ${url.pathname}.`,
    instance: url.pathname,
    headers: publicJsonHeaders(request),
  })
}

export function allowGet(handler: (request: Request) => Response | Promise<Response>) {
  const allowed = 'GET, HEAD, OPTIONS'
  return {
    GET: handler,
    POST: (request: Request) => methodNotAllowed(request, allowed),
    PUT: (request: Request) => methodNotAllowed(request, allowed),
    PATCH: (request: Request) => methodNotAllowed(request, allowed),
    DELETE: (request: Request) => methodNotAllowed(request, allowed),
    OPTIONS: (request: Request) => new Response(null, {
      status: 204,
      headers: {
        ...publicJsonHeaders(request),
        Allow: allowed,
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Accept, Content-Type',
        'Cache-Control': 'no-store',
      },
    }),
  }
}
