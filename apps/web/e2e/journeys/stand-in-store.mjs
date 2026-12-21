// Test-only stand-in for the Supabase REST and sign-in API, used by e2e/journeys/playwright.config.ts (UNI-4175).
// Unlike e2e/card/fake-supabase.mjs it keeps the rows it is given, so a journey can prove what was stored. It knows the
// columns only by what the app sends: it is NOT the real schema, its row-level security or its constraints.
//   /rest/v1/<table>              select, insert, update on the tables below
//   /rest/v1/rpc/<fn>             the three card functions the public pages call
//   /auth/v1/token                always "Invalid login credentials": no one can sign in here
//   POST /__seed {table, row}     add a row          GET /__rows?table=  read rows back
//   POST /__fail {match}          answer 503 to any request whose URL or body contains match, until POST /__heal {match}
// Outages are matched by a marker unique to one test, so two test runs can share this server.
import { randomUUID } from 'node:crypto'
import http from 'node:http'

const PORT = Number(process.env.STAND_IN_PORT || 54397)
const TABLES = [
  'crm_leads', 'agent_actions', 'notifications', 'card_profiles', 'card_enquiries',
  'card_orders', 'card_order_intakes', 'card_business_accounts', 'card_staff_cards',
]
const NOT_FILTERS = ['select', 'order', 'limit', 'offset', 'columns']
const TEN_MINUTES = 10 * 60 * 1000
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' }

const tables = Object.fromEntries(TABLES.map((t) => [t, []]))
const failing = new Set()

function readBody(req) {
  return new Promise((resolve) => {
    let raw = ''
    req.on('data', (chunk) => { raw += chunk })
    req.on('end', () => resolve(raw))
  })
}

/** The three PostgREST filters this app uses. Any other is refused, so an unsupported filter can never match every row. */
function filterRows(rows, params) {
  let out = rows
  for (const [key, value] of params) {
    if (NOT_FILTERS.includes(key)) continue
    const dot = value.indexOf('.')
    const op = value.slice(0, dot)
    const wanted = value.slice(dot + 1)
    if (op === 'eq') out = out.filter((r) => String(r[key]) === wanted)
    else if (value === 'is.null') out = out.filter((r) => r[key] == null)
    else if (op === 'ilike') out = out.filter((r) => String(r[key] ?? '').toLowerCase() === wanted.replace(/\\(.)/g, '$1').toLowerCase())
    else throw new Error(`stand-in store does not support ${key}=${value}`)
  }
  return out
}

function rpc(fn, args) {
  if (fn === 'card_log_review_event') return true
  if (fn === 'card_submit_enquiry') {
    const repeat = tables.card_enquiries.find((r) => r.p_card_slug === args.p_card_slug
      && r.p_reply_email === args.p_reply_email && r.p_ask === args.p_ask
      && Date.now() - Date.parse(r.created_at) < TEN_MINUTES)
    if (repeat) return [repeat]
    const row = { id: randomUUID(), created_at: new Date().toISOString(), ...args }
    tables.card_enquiries.push(row)
    return [row]
  }
  if (fn === 'card_staff_public') {
    const card = tables.card_staff_cards.find((r) => r.card_slug === args.p_slug && r.status === 'active' && r.staff_name)
    const account = card && tables.card_business_accounts.find((r) => r.id === card.account_id)
    if (!account) return []
    return [{ ...account, card_slug: card.card_slug, staff_name: card.staff_name, photo_url: card.photo_url, mobile: card.mobile }]
  }
  return undefined
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`)
  const raw = await readBody(req)
  const send = (status, body) => {
    res.writeHead(status, { 'Content-Type': 'application/json', ...CORS })
    res.end(JSON.stringify(body))
  }
  if (req.method === 'OPTIONS') return send(200, {})
  let body = null
  try {
    if (raw) body = JSON.parse(raw)
  } catch {
    return send(400, { code: 'STANDIN', message: 'body is not JSON' })
  }

  if (url.pathname === '/__health') return send(200, { ok: true })
  if (url.pathname === '/__rows') return send(200, tables[url.searchParams.get('table')] ?? [])
  if (url.pathname === '/__seed' && !tables[body?.table]) return send(400, { code: 'STANDIN', message: 'no such table' })
  // A short or missing marker would match other requests and break journeys that are nothing to do with it.
  if (['/__fail', '/__heal'].includes(url.pathname) && !(typeof body?.match === 'string' && body.match.length >= 8)) {
    return send(400, { code: 'STANDIN', message: 'match must be a marker of 8 or more characters' })
  }
  if (url.pathname === '/__seed') { tables[body.table].push(body.row); return send(200, { ok: true }) }
  if (url.pathname === '/__fail') { failing.add(body.match); return send(200, { ok: true }) }
  if (url.pathname === '/__heal') { failing.delete(body.match); return send(200, { ok: true }) }

  let address = req.url
  try { address = decodeURIComponent(address) } catch { /* not a valid escape: match it as sent */ }
  const seen = `${address}\n${raw}`
  if ([...failing].some((marker) => seen.includes(marker))) return send(503, { message: 'stand-in outage' })

  if (url.pathname === '/auth/v1/token') return send(400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' })
  if (url.pathname.startsWith('/auth/')) return send(401, { code: 401, msg: 'not signed in' })

  const wantsOne = (req.headers.accept ?? '').includes('vnd.pgrst.object')
  const reply = (status, rows) => {
    if (!wantsOne) return send(status, rows)
    if (rows.length === 1) return send(status, rows[0])
    return send(406, { code: 'PGRST116', details: `The result contains ${rows.length} rows`, hint: null, message: 'JSON object requested, multiple (or no) rows returned' })
  }

  const [, , , name, fn] = url.pathname.split('/')
  if (name === 'rpc') {
    const result = rpc(fn, body)
    if (result === undefined) return send(404, { code: 'PGRST202', message: `no function ${fn} in the stand-in store` })
    return Array.isArray(result) ? reply(200, result) : send(200, result)
  }
  if (!tables[name]) return send(404, { code: 'PGRST205', message: `no table ${name} in the stand-in store` })
  try {
    if (req.method === 'GET') return reply(200, filterRows(tables[name], url.searchParams))
    if (req.method === 'PATCH') return reply(200, filterRows(tables[name], url.searchParams).map((r) => Object.assign(r, body)))
    if (req.method === 'POST') {
      const now = new Date().toISOString()
      const rows = [body].flat().map((r) => ({ id: randomUUID(), created_at: now, captured_at: now, ...r }))
      if (name === 'card_order_intakes' && rows.some((n) => tables[name].some((r) => r.order_id === n.order_id))) {
        return send(409, { code: '23505', message: 'duplicate key value violates unique constraint' })
      }
      tables[name].push(...rows)
      return reply(201, rows)
    }
  } catch (err) {
    return send(400, { code: 'STANDIN', message: err.message })
  }
  return send(405, { message: 'not supported' })
}).listen(PORT, '127.0.0.1', () => console.log(`stand-in store on ${PORT}`))
