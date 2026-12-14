// Public marketing documents that should be reused by the CDN.
// The proxy skips the Supabase session refresh on these GET/HEAD documents and
// sets this Cache-Control. A per-request CSP nonce cannot be baked into a
// shared response, so these documents use a script policy without a nonce.

export const PUBLIC_DOCUMENT_CACHE = 'public, s-maxage=300, stale-while-revalidate=86400'

export const CACHED_PUBLIC_DOCUMENTS: ReadonlySet<string> = new Set([
  '/',
  '/cards',
  '/cards/order',
  '/pricing',
  '/grow',
  '/solutions/visibility',
  '/solutions/experience',
  '/solutions/conversion',
  '/solutions/intelligence',
  '/brisbane',
])
