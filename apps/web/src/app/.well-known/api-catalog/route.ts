import { apiCatalog, catalogueContentType } from '@/lib/agent-surface/discovery'
import { allowGet, notAcceptable, publicJsonHeaders } from '@/lib/agent-surface/http'

export const dynamic = 'force-dynamic'

const handlers = allowGet((request) => {
  const type = catalogueContentType(request.headers.get('accept'))
  if (!type) return notAcceptable(request, 'application/linkset+json or application/json')
  return new Response(JSON.stringify(apiCatalog()), {
    status: 200,
    headers: {
      ...publicJsonHeaders(request),
      'Content-Type': `${type}; charset=utf-8`,
    },
  })
})

export const GET = handlers.GET
export const POST = handlers.POST
export const PUT = handlers.PUT
export const PATCH = handlers.PATCH
export const DELETE = handlers.DELETE
export const OPTIONS = handlers.OPTIONS
