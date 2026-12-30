/**
 * Next.js Middleware — Rate Limiting + Supabase PKCE Auth
 *
 * Execution order:
 *   1. Rate limiting (returns 429 if exceeded)
 *   2. Supabase session refresh (PKCE token rotation)
 *   3. Auth redirect (unauthenticated users → /auth/login)
 */

import { NextResponse, type NextRequest } from 'next/server';
import { updateSession } from '@/lib/supabase/middleware';
import { checkRateLimit } from '@/lib/middleware/rate-limit';
import { isPortalPath } from '@/lib/portal/paths';
import { hasPrivateAccess, isPrivateAccessConfigured } from '@/lib/auth/private-access';
import { isRscRequest, negotiateDocument } from '@/lib/agent-surface/negotiate';
import { isAgentApiPath, isMarkdownDocument } from '@/lib/agent-surface/paths';
import { problemResponse } from '@/lib/agent-surface/problem';
import { quotaRequestHeaders } from '@/lib/agent-surface/http';
import { CACHED_PUBLIC_DOCUMENTS, PUBLIC_DOCUMENT_CACHE } from '@/lib/public-cache';

const isDev = process.env.NODE_ENV === 'development';

function generateNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Buffer.from(bytes).toString('base64');
}

function buildCSP(nonce: string, cachedDocument = false): string {
  return [
    "default-src 'self'",
    // A cached public document cannot carry a per-request nonce, so its script
    // policy allows the page's own inline scripts. Every other response keeps
    // the nonce. strict-dynamic trusts scripts loaded by trusted scripts.
    // unsafe-eval kept in dev only (Turbopack source maps).
    (cachedDocument
      ? [
        "script-src 'self'",
        "'unsafe-inline'",
        isDev ? "'unsafe-eval'" : null,
        'https://accounts.google.com',
        'https://va.vercel-scripts.com',
      ]
      : [
        "script-src 'self'",
        `'nonce-${nonce}'`,
        "'strict-dynamic'",
        isDev ? "'unsafe-eval'" : null,
        'https://accounts.google.com',
        'https://va.vercel-scripts.com',  // Vercel Analytics
      ]
    ).filter(Boolean).join(' '),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https: http:",
    "font-src 'self' data:",
    // wss: required for Supabase Realtime
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.anthropic.com https://accounts.google.com https://va.vercel-scripts.com",
    "frame-src 'self' https://accounts.google.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    // Dev only: skip so LAN http (e.g. http://192.168.x.x:3100) can load fonts, images and films.
    isDev ? null : "upgrade-insecure-requests",
  ].filter(Boolean).join('; ');
}

// ---------------------------------------------------------------------------
// Routes that do NOT require authentication
// ---------------------------------------------------------------------------
const PUBLIC_PATHS = [
  '/auth',
  '/forgot-password',
  '/privacy-policy',
  '/terms-of-service',
  '/api/auth',     // OAuth callbacks — must be public so Supabase can return auth codes
  '/api/health',
  '/api/cron',
  '/api/webhooks', // External provider callbacks verify their own signatures/secrets
  '/api/leads',    // Public website lead capture (UNI-2355) — service-role insert, rate-limited above
  '/api/events',   // First-party site analytics intake (UNI-3001) — service-role insert, honours DNT/GPC, rate-limited in-route
  '/api/agent',    // Public site chat agent — auth is the publishable site key, validated in-route (UNI-2359)
  '/api/v1',       // Public read-only catalogue. Segment-aware, so /api/v1x stays closed.
  '/widget',       // Embeddable chat widget script must load on third-party sites (UNI-2359)
  '/cards/media',  // Living-card showroom clips: static files in public/cards/media (.mp4 is not in the matcher's asset list)
  '/landing/media',  // Home hero preview renders (webp, jpg, webm, mp4): static files in public/landing/media; .mp4 and .webm are not in the matcher's asset list
  '/_vercel/insights',        // Vercel Web Analytics script and beacon; segment-aware, so '/_vercel/other' and '/_vercelx' stay closed
  '/_vercel/speed-insights', // Vercel Speed Insights script and beacon
] as const;

// Single public files and pages, matched EXACTLY. They have no sub-routes, so the
// segment rule above would grant '/llms.txt/<anything>' an exemption nobody
// approved (independent review, Wave 1).
const EXACT_PUBLIC_FILES: ReadonlySet<string> = new Set([
  '/', // Public Nexus landing page for every visitor, signed in or not (UNI-3756); the console has its own address behind sign-in
  '/llms.txt', // AI-agent identification file; static, no private data
  '/robots.txt',
  '/sitemap.xml',
  '/video-sitemap.xml', // Video sitemap for the /cards films (UNI-3061); static, no private data
  '/b79e59e5b8c83f6a68de976c06aaed09.txt', // IndexNow key file (UNI-3061); public by design, matches INDEXNOW_KEY
  '/site.webmanifest',
  '/founder-os-sw.js',
  '/grow', // Public SMB services offer page; its form posts to the public /api/leads
  '/pricing', // Public plan and add-on prices; static
  '/signatures', // Public email signature add-on page; static
  '/cards', // Public living-card showroom (signature reveal + nine editions: ten films)
  '/cards/order', // Public card enquiry page; no payment, its form posts to the public /api/leads
  '/cards/terms', // Public card order terms; static text, no data. Exact path only
  '/video/ten-clips', // Public offer page; its form posts to the public /api/leads. Exact path only
  '/get-a-website', // Public website intake questionnaire; its form posts to the public /api/leads. Exact path only
  '/bots', // Public demo bots showcase (UNI-3215); its chat calls /api/bots/lead-chat and its form posts to /api/leads. Exact path only
  '/api/bots/lead-chat', // Public /bots lead follow-up demo (UNI-3217): no auth by design; per-IP limit + durable daily quota + kill switch in-route, never writes data. Exact path only, so no future route beneath it inherits the exemption
  '/get-a-website/thanks', // Thank-you page after the intake form; static, no data. Exact path only
  '/cards/thanks', // Post-payment thank-you with the intake form; the buyer is signed out. Exact: no sub-routes
  '/api/cards/intake', // The intake form's POST, service-role insert against an order reference; rate-limited above. Exact: no siblings
  '/api/cards/checkout', // The card buy link (UNI-3855): creates a Stripe Checkout Session and redirects; reads and stores no buyer data; rate-limited above. Exact: no siblings
  '/grow/thanks', // Where Stripe sends a buyer after paying for a /grow package. Fixed words, reads nothing. Exact: no sub-routes
  '/api/grow/checkout', // The /grow package buy link: creates a Stripe Checkout Session and redirects; reads and stores no buyer data. Exact: no siblings
  '/cards/manage', // Card owner and staff edit page (UNI-3146); shows nothing until a private link's token is posted. Exact path only
  '/api/cards/manage', // That page's POST; the token in the body is the authority, checked in the route; rate-limited above. Exact: no siblings
  '/portal/join', // Portal invite claim (UNI-3167): the holder may have no account yet. Its actions check the code, a database rate limit, and an aal2 session themselves. Exact: the rest of /portal is not opened here
  // The four pillar pages (UNI-3001). Exact paths only: a prefix rule would also open '/solutions/anything'.
  '/solutions/visibility',
  '/solutions/experience',
  '/solutions/conversion',
  '/solutions/intelligence',
  '/about',
  '/brisbane',
  '/contact',
  '/developers',
  '/openapi.json',
  '/mcp',
  '/mcp/server-card',
  '/.well-known/api-catalog',
  '/.well-known/mcp.json',
  '/.well-known/mcp/server-card.json',
  '/.well-known/ai-catalog.json',
  '/api/agent-markdown',
]);

// Owner cards: exactly /c/<slug>, /c/<slug>/contact.vcf and /c/<slug>/review (the Google review redirect).
// Nothing else under /c, and '/c' itself, stay private.
const OWNER_CARD_PATH = /^\/c\/[a-z0-9-]{1,64}(?:\/contact\.vcf|\/review)?$/;

export function isPublicPath(pathname: string): boolean {
  if (EXACT_PUBLIC_FILES.has(pathname)) return true;
  if (OWNER_CARD_PATH.test(pathname)) return true;

  if (process.env.KNOWLEDGE_CONSOLE_PREVIEW === '1' && pathname === '/preview/knowledge-console') {
    return true;
  }

  // Development-only layout sample of the client proposal cards (UNI-3828), so they can be checked in a browser
  // without a database. Exact path, under `next dev` only: never in production (where the page itself also returns
  // 404) and never under test, so it is not counted as a public page there.
  if (process.env.NODE_ENV === 'development' && pathname === '/proposal-preview') return true;

  // Segment-aware, NOT a bare prefix. A bare startsWith let '/api/agent'
  // (the public site chat, UNI-2359) hand its exemption to '/api/agents/*',
  // where three authenticated runner/event routes live — so the middleware ran
  // on them and then waved them straight through. Match the whole entry or a
  // real path segment beneath it.
  return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

// Top-level URL segments that hold real private routes. A signed-out visitor at one of these is sent to sign in.
// A signed-out visitor at anything else that is not public gets the not-found page instead of the founder sign-in
// (go-live audit D11: /about, /contact, /terms, /zzz all landed on a Google sign-in wall). The not-found answer is a
// rewrite made here, so it fails closed: even if a real private route were missed from this list, the visitor would
// see a 404, never the route. src/__tests__/golive-404-proxy.test.ts scans src/app so a new private root cannot be missed.
// 'portal' (UNI-3168): owner portal pages. Signed-out owners are sent to sign in. Signed-in visitors on /portal skip the
// founder allow-list (isPortalPath below, S1); every portal page then checks owner access itself.
// 'proposal-preview' (UNI-3828): a development-only layout sample, public under `next dev` only (isPublicPath above);
// anywhere else a signed-out visitor is sent to sign in, and the page itself returns 404 in production.
const PROTECTED_ROOTS: ReadonlySet<string> = new Set(['founder', 'api', 'docs', 'preview', 'c', 'portal', 'proposal-preview']);

function isProtectedRoot(pathname: string): boolean {
  return PROTECTED_ROOTS.has(pathname.split('/')[1] ?? '');
}

// The business-owner portal: exactly /portal and pages beneath it (not '/portalx', not '/portal-admin').
// A signed-in visitor here skips the founder allow-list below; the (portal) layout then admits only card owners
// (src/lib/portal/owner.ts). Pages only: the portal has no API routes, so founder APIs keep the allow-list.
export { isPortalPath };

// These exact POST handlers authenticate their own bearer or enrolled signature.
// Cookies grant no transport authority; siblings and descendants stay private.
function isRouteAuthenticatedPath(pathname: string): boolean {
  return pathname === '/api/agents/runner/research' ||
    pathname === '/api/agents/runner/claim' ||
    pathname === '/api/agents/runner/release' ||
    pathname === '/api/integrations/idea-evidence';
}

// A browser stays on HTML. An assistant that prefers Markdown is rewritten to
// the Markdown route before the session refresh, so the response can set
// Vary: Accept itself. Private roots, including /docs, are never rewritten.
function servesMarkdown(pathname: string): boolean {
  if (pathname === '/api/agent-markdown') return false;
  if (isMarkdownDocument(pathname)) return true;
  if (pathname.includes('.') || pathname.includes('//')) return false;
  if (isProtectedRoot(pathname) || isPublicPath(pathname)) return false;
  if (pathname.startsWith('/auth') || pathname.startsWith('/_')) return false;
  return true;
}

function markdownResponse(request: NextRequest, pathname: string, rate: { limit: number; remaining: number; reset: number } | null) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return null;
  if (isRscRequest(request.headers)) return null;
  if (!servesMarkdown(pathname)) return null;
  const choice = negotiateDocument(request.headers.get('accept'));
  if (choice === 'html') return null;
  if (choice === 'none') {
    return problemResponse({
      status: 406,
      code: 'not_acceptable',
      detail: 'This page is available as text/html or text/markdown.',
      resolution: 'Ask again with Accept: text/html or Accept: text/markdown.',
      instance: pathname,
      headers: { Vary: 'Accept' },
    });
  }
  const url = request.nextUrl.clone();
  url.pathname = '/api/agent-markdown';
  url.search = '';
  url.searchParams.set('path', pathname);
  const headers = new Headers(request.headers);
  if (rate) {
    for (const [key, value] of Object.entries(quotaRequestHeaders(rate))) headers.set(key, value);
  }
  return NextResponse.rewrite(url, { request: { headers } });
}

// ---------------------------------------------------------------------------
// Middleware
// ---------------------------------------------------------------------------

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // ------------------------------------------------------------------
  // 1. Rate limiting — runs BEFORE auth to reject abusive traffic early
  // ------------------------------------------------------------------
  const rateLimitResult = checkRateLimit(request);

  if (rateLimitResult !== null && !rateLimitResult.success) {
    const retryAfter = Math.max(1, rateLimitResult.reset - Math.floor(Date.now() / 1000));
    const quotaHeaders = {
      'X-RateLimit-Limit': String(rateLimitResult.limit),
      'X-RateLimit-Remaining': '0',
      'X-RateLimit-Reset': String(rateLimitResult.reset),
      'Retry-After': String(retryAfter),
      'RateLimit-Policy': `"public";q=${rateLimitResult.limit};w=60`,
      'RateLimit': `"public";r=0;t=${retryAfter}`,
    };

    if (isAgentApiPath(pathname)) {
      return problemResponse({
        status: 429,
        code: 'rate_limited',
        detail: 'Too many requests.',
        instance: pathname,
        headers: quotaHeaders,
        extra: { error: 'Too many requests', retryAfter },
      });
    }

    return NextResponse.json(
      { error: 'Too many requests', retryAfter },
      { status: 429, headers: quotaHeaders },
    );
  }

  const negotiated = markdownResponse(request, pathname, rateLimitResult);
  if (negotiated) return negotiated;

  // Public marketing documents do not read the session. Skipping getUser()
  // removes a Supabase round trip from the first byte, and the shared
  // Cache-Control lets the CDN reuse the HTML. POST, RSC and every other
  // path still refresh the session below.
  if (
    (request.method === 'GET' || request.method === 'HEAD')
    && !isRscRequest(request.headers)
    && CACHED_PUBLIC_DOCUMENTS.has(pathname)
  ) {
    const response = NextResponse.next();
    if (rateLimitResult !== null) {
      response.headers.set('X-RateLimit-Limit', String(rateLimitResult.limit));
      response.headers.set('X-RateLimit-Remaining', String(rateLimitResult.remaining));
      response.headers.set('X-RateLimit-Reset', String(rateLimitResult.reset));
    }
    response.headers.set('Content-Security-Policy', buildCSP('', true));
    response.headers.set('Cache-Control', PUBLIC_DOCUMENT_CACHE);
    // The CDN must not reuse this HTML for Accept: text/markdown. Markdown
    // leaves earlier with its own Vary, and Next may add router entries later.
    const vary = response.headers.get('Vary');
    response.headers.set('Vary', vary ? `${vary}, Accept` : 'Accept');
    // Next marks a dynamic render `private, no-store`. Vercel still honours this
    // header for the edge cache, which is what drops the repeat server wait.
    response.headers.set('Vercel-CDN-Cache-Control', PUBLIC_DOCUMENT_CACHE);
    return response;
  }

  // ------------------------------------------------------------------
  // 2. Supabase session refresh (PKCE token rotation)
  //    Nonce is threaded via forwarded request headers so Server Components
  //    can read it via headers() from next/headers.
  // ------------------------------------------------------------------
  const nonce = generateNonce();
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  const quotaHeaders = rateLimitResult ? quotaRequestHeaders(rateLimitResult) : {};
  for (const [key, value] of Object.entries(quotaHeaders)) requestHeaders.set(key, value);
  const routeAuthenticated = request.method === 'POST' && isRouteAuthenticatedPath(pathname);
  const { response, user } = routeAuthenticated
    ? {
      response: NextResponse.next({ request: { headers: requestHeaders } }),
      user: null,
    }
    : await updateSession(request, { 'x-nonce': nonce, ...quotaHeaders });

  // Attach rate-limit headers to successful responses so clients can
  // monitor their remaining budget.
  if (rateLimitResult !== null) {
    response.headers.set('X-RateLimit-Limit', String(rateLimitResult.limit));
    response.headers.set('X-RateLimit-Remaining', String(rateLimitResult.remaining));
    response.headers.set('X-RateLimit-Reset', String(rateLimitResult.reset));
  }

  // Set CSP with per-request nonce on the response (enforced by browser)
  response.headers.set('Content-Security-Policy', buildCSP(nonce));

  // ------------------------------------------------------------------
  // 3. Auth guard — redirect unauthenticated users to login
  // ------------------------------------------------------------------
  if (!user && !isPublicPath(pathname) && !routeAuthenticated) {
    if (!isProtectedRoot(pathname)) {
      // No such public page. A path that does not exist in the app renders app/not-found.tsx with a 404 status.
      const notFound = NextResponse.rewrite(new URL('/__not-found', request.url), {
        request: { headers: requestHeaders },
        status: 404,
      });
      notFound.headers.set('Content-Security-Policy', buildCSP(nonce));
      return notFound;
    }
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/auth/login';
    loginUrl.searchParams.set('redirectTo', pathname);
    return NextResponse.redirect(loginUrl);
  }

  // ------------------------------------------------------------------
  // 4. Private CRM guard — only explicit founder/invite allow-list can enter
  // ------------------------------------------------------------------
  if (user && !isPublicPath(pathname) && !routeAuthenticated && !isPortalPath(pathname) && !hasPrivateAccess(user)) {
    // Log the rejected identity so a lockout is diagnosable from Vercel runtime
    // logs alone (2026-07-14: a stale FOUNDER_USER_ID denied the real founder
    // and the logs showed nothing about who was rejected or why).
    console.error(
      `[private-access] Denied ${user.email ?? 'unknown-email'} (id ${user.id}) at ${pathname} — identity not on founder allow-list`,
    );

    if (pathname.startsWith('/api/')) {
      return NextResponse.json(
        { error: 'Forbidden', message: 'This Unite-Hub CRM is private.' },
        { status: 403 },
      );
    }

    const deniedUrl = request.nextUrl.clone();
    deniedUrl.pathname = '/auth/login';
    deniedUrl.searchParams.set('access', 'denied');
    return NextResponse.redirect(deniedUrl);
  }

  if (isPrivateAccessConfigured()) {
    response.headers.set('X-Unite-Hub-Private', 'allow-list');
  }

  return response;
}

// ---------------------------------------------------------------------------
// Matcher — skip static assets, images, and favicon
// ---------------------------------------------------------------------------
export const config = {
  matcher: [
    /*
     * Match all request paths EXCEPT:
     * - _next/static (static files)
     * - _next/image (image optimisation)
     * - favicon.ico (browser icon)
     * - public folder assets (images, fonts, etc.) — but NEVER under /api/ or
     *   /founder/, see below.
     *
     * SECURITY: the asset exemption is gated behind `(?!api/|founder/)`.
     *
     * Without that guard the exemption applied to EVERY path, so appending a
     * static-looking extension skipped this middleware entirely — the only
     * control that distinguishes the founder from any other authenticated
     * user. Confirmed against production 10/08/2026: `/api/contacts/probe`
     * returned the login redirect (proxy ran) while `/api/contacts/probe.png`
     * returned a bare 401 (proxy did NOT run, and the request reached the
     * route handler). Nothing leaked, because every dynamic route scopes its
     * query with `.eq('founder_id', user.id)` — but that made the routes the
     * last line of defence rather than the second.
     *
     * A regex change here is load-bearing. Both directions are covered by
     * src/__tests__/proxy-matcher.test.ts: protected paths must MATCH even
     * with an asset extension, and genuine static assets must NOT match (or
     * the login page loses its own CSS and images).
     */
    '/((?!_next/static|_next/image|favicon\\.ico|(?!api/|founder/).*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff|woff2|ttf|eot)$).*)',
  ],
};
