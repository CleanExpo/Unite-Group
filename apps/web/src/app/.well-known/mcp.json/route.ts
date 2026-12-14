import { mcpWellKnown } from '@/lib/agent-surface/discovery'
import { allowGet, jsonResponse } from '@/lib/agent-surface/http'

export const dynamic = 'force-dynamic'

const handlers = allowGet((request) => jsonResponse(mcpWellKnown(), request))

export const GET = handlers.GET
export const POST = handlers.POST
export const PUT = handlers.PUT
export const PATCH = handlers.PATCH
export const DELETE = handlers.DELETE
export const OPTIONS = handlers.OPTIONS
