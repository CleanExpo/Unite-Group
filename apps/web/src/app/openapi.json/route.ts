import { publicOpenApi } from '@/lib/agent-surface/openapi'
import { allowGet, jsonResponse } from '@/lib/agent-surface/http'

export const dynamic = 'force-dynamic'

const handlers = allowGet((request) => {
  const headers = jsonResponse(publicOpenApi(), request)
  return headers
})

export const GET = handlers.GET
export const POST = handlers.POST
export const PUT = handlers.PUT
export const PATCH = handlers.PATCH
export const DELETE = handlers.DELETE
export const OPTIONS = handlers.OPTIONS
