import { apiCatalog } from '@/lib/agent-surface/discovery'
import { allowGet, publicJsonHeaders } from '@/lib/agent-surface/http'

export const dynamic = 'force-dynamic'

const handlers = allowGet((request) => {
  const accept = request.headers.get('accept') ?? ''
  const asJson = accept.includes('application/json') && !accept.includes('application/linkset+json')
  return new Response(JSON.stringify(apiCatalog()), {
    status: 200,
    headers: {
      ...publicJsonHeaders(request),
      'Content-Type': asJson ? 'application/json; charset=utf-8' : 'application/linkset+json; charset=utf-8',
    },
  })
})

export const GET = handlers.GET
export const POST = handlers.POST
export const PUT = handlers.PUT
export const PATCH = handlers.PATCH
export const DELETE = handlers.DELETE
export const OPTIONS = handlers.OPTIONS
