import { mcpServerCard } from '@/lib/agent-surface/discovery'
import { allowGet } from '@/lib/agent-surface/http'
import { publicJsonHeaders } from '@/lib/agent-surface/http'

export const dynamic = 'force-dynamic'

const handlers = allowGet((request) => new Response(JSON.stringify(mcpServerCard()), {
  status: 200,
  headers: {
    ...publicJsonHeaders(request),
    'Content-Type': 'application/mcp-server-card+json; charset=utf-8',
  },
}))

export const GET = handlers.GET
export const POST = handlers.POST
export const PUT = handlers.PUT
export const PATCH = handlers.PATCH
export const DELETE = handlers.DELETE
export const OPTIONS = handlers.OPTIONS
