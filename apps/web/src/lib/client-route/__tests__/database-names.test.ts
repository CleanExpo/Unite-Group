import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

// The tests use a pretend database, which accepts any argument name. The real one does not, so the names are compared here.
const root = path.resolve(__dirname, '..')
const sql = readFileSync(path.resolve(root, '../../../supabase/migrations/20261231090000_client_route.sql'), 'utf8')
const defined = new Map([...sql.matchAll(/create or replace function public\.(client_route_\w+)\(([^)]*(?:\([^)]*\)[^)]*)*)\)\s*\nreturns/g)].map((m) => {
  const args = m[2]!.split(',').map((a) => a.trim()).filter(Boolean)
  return [m[1]!, { all: args.map((a) => a.split(/\s+/)[0]!), required: args.filter((a) => !/\bdefault\b/.test(a)).map((a) => a.split(/\s+/)[0]!) }] as const
}))
const code = readdirSync(root).filter((f) => f.endsWith('.ts')).map((f) => readFileSync(path.join(root, f), 'utf8')).join('\n')
// 'client_route_message' is the label on a Slack post, not a function.
const calls = [...code.matchAll(/'(client_route_(?!message')\w+)'(?:,\s*\{([^}]*)\})?/g)].map((m) => ({ fn: m[1]!, args: [...(m[2] ?? '').matchAll(/\b(p_\w+)\b\s*[:,}]?/g)].map((a) => a[1]!) }))

describe('the code and the database agree', () => {
  it('found the calls to check', () => { expect(new Set(calls.map((c) => c.fn)).size).toBeGreaterThan(12) })
  it.each(calls.map((c) => [c.fn, c.args] as const))('%s', (fn, args) => {
    const f = defined.get(fn)
    expect(f, 'no such function in the database').toBeTruthy()
    expect(args.filter((a) => !f!.all.includes(a)), 'names the database does not know').toEqual([])
    expect(f!.required.filter((a) => !args.includes(a)), 'needed, and not given').toEqual([])
  })
})
