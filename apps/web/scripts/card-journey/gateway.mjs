// One address for the copy: /rest/v1 goes to PostgREST, /auth/v1 to GoTrue, everything else to the app. Sharing the app's own address
// matters: its content security policy lets the browser call only itself and *.supabase.co, and the proof must not loosen that.
import http from 'node:http'

const REST = Number(process.env.REST_PORT ?? 13000)
const AUTH = Number(process.env.AUTH_PORT ?? 19999)
const APP = Number(process.env.NEXT_PORT ?? 3016)
const PORT = Number(process.env.APP_PORT ?? 3015)

http
  .createServer((req, res) => {
    const hit = /^\/(rest|auth)\/v1(\/.*|\?.*|)$/.exec(req.url ?? '')
    const headers = { ...req.headers }
    if (hit && !headers.authorization && headers.apikey) headers.authorization = `Bearer ${headers.apikey}`
    const path = !hit ? req.url : hit[2].startsWith('/') ? hit[2] : `/${hit[2]}`
    const port = !hit ? APP : hit[1] === 'rest' ? REST : AUTH
    const upstream = http.request(
      { host: '127.0.0.1', port, path, method: req.method, headers },
      (r) => { res.writeHead(r.statusCode ?? 502, r.headers); r.pipe(res) },
    )
    upstream.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end() })
    req.pipe(upstream)
  })
  .listen(PORT, '127.0.0.1', () => console.log(`gateway on ${PORT}`))
