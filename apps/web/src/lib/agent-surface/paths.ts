// Paths whose HTML pages also have a Markdown representation. Kept free of
// page components so the proxy can import it on the edge runtime.

export const MARKDOWN_PATHS: ReadonlySet<string> = new Set([
  '/',
  '/about',
  '/brisbane',
  '/contact',
  '/developers',
  '/pricing',
  '/signatures',
  '/cards',
  '/cards/order',
  '/cards/terms',
  '/video/ten-clips',
  '/get-a-website',
  '/bots',
  '/grow',
  '/solutions/visibility',
  '/solutions/experience',
  '/solutions/conversion',
  '/solutions/intelligence',
  '/privacy-policy',
  '/terms-of-service',
])

export function isMarkdownDocument(pathname: string): boolean {
  return MARKDOWN_PATHS.has(pathname)
}

/** Public catalogue and MCP paths. Their errors are problem+json, not the login page. */
export function isAgentApiPath(pathname: string): boolean {
  return pathname === '/api/v1'
    || pathname.startsWith('/api/v1/')
    || pathname === '/mcp'
    || pathname.startsWith('/mcp/')
    || pathname === '/openapi.json'
    || pathname === '/api/agent-markdown'
    || pathname === '/.well-known'
    || pathname.startsWith('/.well-known/')
}
