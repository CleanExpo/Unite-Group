// RFC 9457 problem details for the public catalogue, the MCP server and the
// public bot routes. `error` is kept when a page already reads that field.
// `reason` is never set here: bot routes must not leak an internal cause.

// A literal, not an import. The proxy runs on the edge and must not pull the
// public-site module, which loads page components.
const SITE_URL = 'https://unite-group.in'

export type ProblemCode =
  | 'bad_request'
  | 'invalid_json'
  | 'unauthorized'
  | 'not_found'
  | 'method_not_allowed'
  | 'not_acceptable'
  | 'rate_limited'
  | 'bad_gateway'
  | 'unavailable'

const TITLES: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  404: 'Not Found',
  405: 'Method Not Allowed',
  406: 'Not Acceptable',
  415: 'Unsupported Media Type',
  429: 'Too Many Requests',
  502: 'Bad Gateway',
  503: 'Service Unavailable',
}

const RESOLUTIONS: Record<ProblemCode, string> = {
  bad_request: 'Fix the request body and send it again. The fields are described at https://unite-group.in/developers.',
  invalid_json: 'Send a JSON object with Content-Type: application/json.',
  unauthorized: 'This public catalogue does not use a key. The site chat uses its own site key, issued to the site owner.',
  not_found: 'The public endpoints are listed at https://unite-group.in/openapi.json and described at https://unite-group.in/developers.',
  method_not_allowed: 'Use the method in the Allow header. The public catalogue is read-only.',
  not_acceptable: 'For a public page, send Accept: text/html or Accept: text/markdown. For the catalogue, OpenAPI and the MCP server, send Accept: application/json.',
  rate_limited: 'Wait for the number of seconds in Retry-After, then send the same request again.',
  bad_gateway: 'The reply could not be prepared. Try again shortly, or email contact@unite-group.in.',
  unavailable: 'This action is not available right now. Use the form or email contact@unite-group.in.',
}

export type ProblemInit = {
  status: number
  code: ProblemCode
  detail: string
  instance: string
  headers?: HeadersInit
  /** Fields a current client already reads, such as `error` or `fallback`. */
  extra?: Record<string, unknown>
  /** Replaces the shared resolution when this endpoint accepts a different type. */
  resolution?: string
}

export function problemGuide(): { code: ProblemCode; title: string; resolution: string }[] {
  return (Object.keys(RESOLUTIONS) as ProblemCode[]).map((code) => ({
    code,
    title: code.replaceAll('_', ' '),
    resolution: RESOLUTIONS[code],
  }))
}

export function problemBody(init: ProblemInit): Record<string, unknown> {
  return {
    type: `${SITE_URL}/developers#error-${init.code.replaceAll('_', '-')}`,
    title: TITLES[init.status] ?? 'Error',
    status: init.status,
    detail: init.detail,
    instance: init.instance,
    code: init.code,
    resolution: init.resolution ?? RESOLUTIONS[init.code],
    ...init.extra,
  }
}

export function problemResponse(init: ProblemInit): Response {
  const headers = new Headers(init.headers)
  headers.set('Content-Type', 'application/problem+json; charset=utf-8')
  headers.set('Cache-Control', 'no-store')
  return new Response(JSON.stringify(problemBody(init)), { status: init.status, headers })
}

/** Problem body plus the `error` string the existing chat pages already read. */
export function botProblem(init: ProblemInit & { error: string; fallback?: string }): Response {
  const { error, fallback, extra, ...rest } = init
  return problemResponse({
    ...rest,
    extra: { error, ...(fallback === undefined ? {} : { fallback }), ...extra },
  })
}
