/**
 * Rate Limiter — In-memory sliding window for Edge Runtime
 *
 * Tiered limits:
 *   AI routes (/advisory, /campaigns, /coaches, /ai/): 5 req/min
 *   Auth routes (/auth): 10 req/min
 *   Analytics beacon (/api/events, exact path): 120 req/min backstop
 *   Discovery (/mcp, /openapi.json, /.well-known/*): 120 req/min, own bucket
 *   Standard API routes (/api/*): 30 req/min
 *   CRON routes (/api/cron): SKIP (validated by CRON_SECRET)
 *   Non-API routes: SKIP
 *
 * Uses Web APIs only — compatible with Next.js Edge Runtime.
 */

import { type NextRequest } from 'next/server';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface RateLimitResult {
  /** Whether the request is allowed */
  success: boolean;
  /** Maximum requests allowed in the window */
  limit: number;
  /** Remaining requests in the current window */
  remaining: number;
  /** Unix timestamp (seconds) when the window resets */
  reset: number;
}

interface SlidingWindowEntry {
  /** Timestamps (ms) of requests within the current window */
  timestamps: number[];
}

type Tier = 'ai' | 'auth' | 'analytics' | 'discovery' | 'standard';

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const WINDOW_MS = 60_000; // 1 minute sliding window
const CLEANUP_INTERVAL_MS = 60_000; // purge stale entries every 60 s

const TIER_LIMITS: Record<Tier, number> = {
  ai: 5,
  auth: 10,
  // Backstop above the route's own 60/min silent-204 limiter (UNI-3002)
  analytics: 120,
  // Same ceiling as the analytics backstop, and a different key, so a catalogue
  // read does not spend the 30/min budget of /api/leads.
  discovery: 120,
  standard: 30,
};

// AI path fragments — checked with `pathname.includes()`
const AI_PATH_FRAGMENTS = ['/advisory', '/campaigns', '/coaches', '/ai/'] as const;

// ---------------------------------------------------------------------------
// In-memory store (per-isolate on Vercel Edge; single process in dev)
// ---------------------------------------------------------------------------

const store = new Map<string, SlidingWindowEntry>();

// ---------------------------------------------------------------------------
// Periodic cleanup — removes entries whose newest timestamp is older than
// the sliding window. Uses a module-scoped flag so we only schedule once.
// ---------------------------------------------------------------------------

let cleanupScheduled = false;

function scheduleCleanup(): void {
  if (cleanupScheduled) return;
  cleanupScheduled = true;

  // setInterval is available in the Edge Runtime (V8 isolates).
  setInterval(() => {
    const cutoff = Date.now() - WINDOW_MS;
    for (const [key, entry] of store) {
      // If the most recent timestamp is older than the window, drop it
      if (entry.timestamps.length === 0 || entry.timestamps[entry.timestamps.length - 1] < cutoff) {
        store.delete(key);
      }
    }
  }, CLEANUP_INTERVAL_MS);
}

// ---------------------------------------------------------------------------
// Tier classification
// ---------------------------------------------------------------------------

export function classifyTier(pathname: string): Tier | null {
  // The public MCP server, the OpenAPI file and the well-known cards have
  // their own bucket, so a catalogue read does not spend the lead form's quota.
  if (
    pathname === '/mcp' || pathname.startsWith('/mcp/')
    || pathname === '/openapi.json'
    || pathname === '/.well-known' || pathname.startsWith('/.well-known/')
  ) return 'discovery';

  // Non-API routes — no rate limiting
  if (!pathname.startsWith('/api/') && !pathname.startsWith('/api')) return null;

  // CRON routes — skip (validated by CRON_SECRET)
  if (pathname.startsWith('/api/cron')) return null;

  // First-party analytics beacon — own bucket so beacons never starve other
  // /api/* calls. Exact path only: /api/events/x and /api/agents/events differ.
  if (pathname === '/api/events') return 'analytics';

  // Drip lifecycle actions are CRUD/workflow operations, not AI generation.
  if (pathname.startsWith('/api/campaigns/drip')) return 'standard';

  // Public site chat agent — anonymous, spends model tokens; tightest tier.
  // Exact-or-segment match only: /api/agents/* is the bearer-authed machine
  // plane (runner/events) and must NOT inherit the chat-agent tier.
  if (pathname === '/api/agent' || pathname.startsWith('/api/agent/')) return 'ai';

  // AI-heavy routes
  for (const fragment of AI_PATH_FRAGMENTS) {
    if (pathname.includes(fragment)) return 'ai';
  }

  // Auth routes
  if (pathname.includes('/auth')) return 'auth';

  // Everything else under /api/
  return 'standard';
}

// ---------------------------------------------------------------------------
// Client IP extraction
// ---------------------------------------------------------------------------

function getClientIp(request: NextRequest): string {
  // x-vercel-forwarded-for is set by Vercel infrastructure and cannot be
  // spoofed by clients (unlike x-forwarded-for, which clients can prepend to).
  const vercelForwarded = request.headers.get('x-vercel-forwarded-for');
  if (vercelForwarded) {
    const first = vercelForwarded.split(',')[0].trim();
    if (first) return first;
  }

  // x-forwarded-for fallback (dev / non-Vercel environments)
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0].trim();
    if (first) return first;
  }

  const realIp = request.headers.get('x-real-ip');
  if (realIp) return realIp;

  return '127.0.0.1';
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Check rate limit for an incoming request.
 *
 * @returns `null` if rate limiting does not apply to this route, otherwise
 *          a `RateLimitResult` indicating whether the request is allowed.
 */
export function checkRateLimit(request: NextRequest): RateLimitResult | null {
  // E2E bypass: the Playwright suite drives many requests from a single IP,
  // which would trip the per-IP limits (AI tier is only 5/min). Disable rate
  // limiting ONLY when the dedicated flag is set AND not in production.
  if (process.env.NODE_ENV !== 'production' && process.env.E2E_DISABLE_RATE_LIMIT === '1') {
    return null;
  }

  const pathname = new URL(request.url).pathname;
  const tier = classifyTier(pathname);

  // Route not subject to rate limiting
  if (tier === null) return null;

  // Ensure cleanup is running
  scheduleCleanup();

  const limit = TIER_LIMITS[tier];
  const now = Date.now();
  const windowStart = now - WINDOW_MS;
  const ip = getClientIp(request);

  // Composite key: IP + tier (so AI and standard limits are independent)
  const key = `${ip}:${tier}`;

  let entry = store.get(key);
  if (!entry) {
    entry = { timestamps: [] };
    store.set(key, entry);
  }

  // Evict timestamps outside the sliding window
  entry.timestamps = entry.timestamps.filter((ts) => ts > windowStart);

  const reset = Math.ceil((now + WINDOW_MS) / 1000); // next full reset in epoch seconds

  if (entry.timestamps.length >= limit) {
    // Rate limited
    return {
      success: false,
      limit,
      remaining: 0,
      reset,
    };
  }

  // Record this request
  entry.timestamps.push(now);

  return {
    success: true,
    limit,
    remaining: limit - entry.timestamps.length,
    reset,
  };
}
