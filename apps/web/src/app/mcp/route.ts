import { publicJsonHeaders } from '@/lib/agent-surface/http'
import { handleMcpMessage } from '@/lib/agent-surface/mcp'
import { problemResponse } from '@/lib/agent-surface/problem'
import { matchMedia } from '@/lib/agent-surface/negotiate'

export const dynamic = 'force-dynamic'

function acceptsJson(accept: string | null): boolean {
  if (!accept || !accept.trim()) return true
  const match = matchMedia(accept, 'application/json')
  return match.specificity > 0 && match.q > 0
}

function jsonRpc(status: number, body: unknown | null, request: Request): Response {
  if (status === 202 || body === null) {
    return new Response(null, { status: 202, headers: { ...publicJsonHeaders(request), 'Cache-Control': 'no-store' } })
  }
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...publicJsonHeaders(request), 'Cache-Control': 'no-store' },
  })
}

export async function POST(request: Request): Promise<Response> {
  const url = new URL(request.url)
  if (!acceptsJson(request.headers.get('accept'))) {
    return problemResponse({
      status: 406,
      code: 'not_acceptable',
      detail: 'Send Accept: application/json.',
      resolution: 'Send Accept: application/json.',
      instance: url.pathname,
      headers: publicJsonHeaders(request),
    })
  }
  const type = request.headers.get('content-type') ?? ''
  if (!type.toLowerCase().includes('application/json')) {
    return problemResponse({
      status: 415,
      code: 'bad_request',
      detail: 'Send Content-Type: application/json.',
      instance: url.pathname,
      headers: publicJsonHeaders(request),
    })
  }
  let raw: unknown
  try {
    raw = await request.json()
  } catch {
    return problemResponse({
      status: 400,
      code: 'invalid_json',
      detail: 'The body is not JSON.',
      instance: url.pathname,
      headers: publicJsonHeaders(request),
      extra: { error: 'Invalid JSON body' },
    })
  }
  const outcome = handleMcpMessage(raw)
  return jsonRpc(outcome.status, outcome.body, request)
}

function methodNotAllowed(request: Request): Response {
  return problemResponse({
    status: 405,
    code: 'method_not_allowed',
    detail: 'This MCP server accepts POST only. It does not keep an SSE stream open.',
    instance: new URL(request.url).pathname,
    headers: { ...publicJsonHeaders(request), Allow: 'POST, OPTIONS', 'Cache-Control': 'no-store' },
    extra: { error: 'POST only.' },
  })
}

export const GET = methodNotAllowed
export const PUT = methodNotAllowed
export const PATCH = methodNotAllowed
export const DELETE = methodNotAllowed

export function OPTIONS(request: Request): Response {
  return new Response(null, {
    status: 204,
    headers: {
      ...publicJsonHeaders(request),
      Allow: 'POST, OPTIONS',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Accept, Content-Type, MCP-Protocol-Version',
      'Cache-Control': 'no-store',
    },
  })
}
