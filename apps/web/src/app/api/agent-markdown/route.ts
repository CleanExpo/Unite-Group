import { markdownFor } from '@/lib/agent-surface/markdown'
import { isMarkdownDocument } from '@/lib/agent-surface/paths'
import { problemResponse } from '@/lib/agent-surface/problem'

export const dynamic = 'force-dynamic'

function pathOf(request: Request): string {
  const value = new URL(request.url).searchParams.get('path') ?? '/'
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('..') || value.includes('\\')) return ''
  return value
}

export function GET(request: Request): Response {
  const pathname = pathOf(request)
  if (!pathname) {
    return problemResponse({
      status: 400,
      code: 'bad_request',
      detail: 'The path parameter must be a site path.',
      instance: '/api/agent-markdown',
    })
  }
  const doc = markdownFor(pathname)
  // Unknown paths are a Markdown 404. Known pages are 200. A path that is
  // neither, and was not asked for as a document, does not get here.
  if (doc.status === 404 && isMarkdownDocument(pathname)) {
    return problemResponse({
      status: 500,
      code: 'unavailable',
      detail: 'The Markdown page could not be built.',
      instance: pathname,
    })
  }
  return new Response(doc.body, {
    status: doc.status,
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Vary': 'Accept',
      'Cache-Control': 'public, max-age=300',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
