// The business-owner portal's paths. No server imports, so the proxy, the server portal module and the client
// sign-in page all share this one definition.

export const PORTAL_PATH = '/portal'
export const PORTAL_LOGIN_URL = `/auth/login?redirectTo=${encodeURIComponent(PORTAL_PATH)}`

/** Exactly /portal and pages beneath it (not '/portalx', not '/portal-admin'). */
export function isPortalPath(pathname: string): boolean {
  return pathname === PORTAL_PATH || pathname.startsWith(`${PORTAL_PATH}/`)
}

/** The second-step screen for an owner signed in with the emailed link only (aal1). */
export const PORTAL_VERIFY_PATH = '/portal/verify'

const SAFE_ORIGIN = 'https://portal.invalid'

/**
 * Where /portal/verify sends the owner afterwards. Only a portal page on this site, never the verify screen itself
 * (that would loop), never another origin, '//' or a backslash form. '/portal/../founder' resolves to '/founder' and
 * is refused. Anything else falls back to /portal.
 */
export function safePortalReturn(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return PORTAL_PATH
  let url: URL
  try {
    url = new URL(raw, SAFE_ORIGIN)
  } catch {
    return PORTAL_PATH
  }
  if (url.origin !== SAFE_ORIGIN || !isPortalPath(url.pathname) || url.pathname === PORTAL_VERIFY_PATH) return PORTAL_PATH
  return url.pathname + url.search
}

const PROJECT_PAGE = '/portal/project'
/**
 * Where to come back to after signing in. The project page keeps its project, so a link in a message still opens the right
 * one. A link that names no project, or two, stays a link to nothing, so it never opens some other project. Everything else
 * comes back to the page alone, and any other setting in the address is dropped.
 */
export function returnAfterSignIn(pathname: string, params: URLSearchParams): string {
  const named = params.getAll('project')
  if (pathname !== PROJECT_PAGE || named.length === 0) return pathname
  return projectPath(named.length === 1 && /^[a-z0-9-]{1,64}$/.test(named[0]!) ? named[0]! : '')
}

/** The page for one project, so a client with two is always taken to the right one. */
export const projectPath = (slug: string) => `${PROJECT_PAGE}?project=${encodeURIComponent(slug)}`
