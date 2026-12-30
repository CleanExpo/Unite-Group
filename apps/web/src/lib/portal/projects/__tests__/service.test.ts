import { describe, expect, it, vi } from 'vitest'

import type { PortalAccess } from '../../changes/access'
import { ESTIMATE_NOT_VERIFIED } from '../forecast'
import { loadProjectView, respondToProjectItem, ROW_CAP, submitProjectRequest, type PortalProjectsDb } from '../service'

const OWNER: PortalAccess = { kind: 'ok', owner: { userId: 'u1', tenantSlug: 'acme-demo', aal: 'aal2' } as never }
const NOW = new Date('2026-11-19T00:00:00Z')
const ITEM_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const ASK = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'

const project = (over: Record<string, unknown> = {}) => ({
  id: 'p1', tenant_slug: 'acme-demo', slug: 'demo-erp', name: 'Demo ERP', objective: 'ERP', health: 'on_hold', health_reason: null,
  production_hold: true, hold_reason: 'Owner hold', current_milestone: 'Phase 2 testing', updated_at: '2026-11-18T00:00:00Z', ...over,
})
const item = (over: Record<string, unknown> = {}) => ({
  id: ITEM_ID, project_id: 'p1', tenant_slug: 'acme-demo', kind: 'requirement', title: 'Stock by branch', client_text: 'Stock by branch',
  plain_summary: null, summary_is_ai_proposal: false, state: 'awaiting_client_review', waiting_on: 'client', source: 'portal',
  author_kind: 'client_human', evidence_count: 1, blocker_reason: null, decision_needed: null,
  client_note: null, forecast_window: null, forecast_confidence: null, forecast_basis: null, forecast_updated_at: null,
  created_at: '2026-11-10T00:00:00Z', updated_at: '2026-11-18T00:00:00Z', ...over,
})

type Row = Record<string, unknown>
/** Answers like the real database: it filters, sorts and limits by what was asked. `between` runs after the first item read. */
function fakeDb(tables: { projects?: unknown; items?: unknown; error?: 'projects' | 'items' | 'waiting'; between?: (items: Row[]) => Row[] }, rpc = vi.fn()) {
  const eqs: string[] = []
  const limits: number[] = []
  let items = (tables.items ?? []) as Row[]
  const db: PortalProjectsDb = {
    rpc,
    from(table) {
      const isP = table === 'portal_projects'
      const filters: [string, unknown][] = []
      let after = ''
      const read = (column: string, ascending: boolean) => async (n: number) => {
        limits.push(n)
        const waiting = filters.some(([c]) => c === 'waiting_on')
        if (tables.error === (isP ? 'projects' : waiting ? 'waiting' : 'items')) return { data: null, error: { message: 'boom' } }
        const source = isP ? ((tables.projects ?? []) as Row[]) : items
        if (!isP && tables.between) { items = tables.between(items); tables.between = undefined }
        const rows = source
          // the tenant filter is deliberately not applied, so the test shows that code checks it again
          .filter((r) => filters.every(([c, v]) => c === 'tenant_slug' || c === 'project_id' || r[c] === v))
          .filter((r) => after === '' || String(r.id) > after)
        rows.sort((x, y) => (String(x[column]) < String(y[column]) ? -1 : String(x[column]) > String(y[column]) ? 1 : 0) * (ascending ? 1 : -1))
        return { data: rows.slice(0, n), error: null }
      }
      const step = {
        eq(c: string, v: string) { filters.push([c, v]); eqs.push(`${table}:${v}`); return step },
        gt(_c: string, v: string) { after = v === '00000000-0000-0000-0000-000000000000' ? '' : v; return step },
        order: (c: string, o: { ascending: boolean }) => ({ limit: read(c, o.ascending) }),
      }
      return { select: () => step } as never
    },
  }
  return { db, eqs, rpc, limits }
}
const load = async (tables: Parameters<typeof fakeDb>[0], slug?: string) => {
  const r = await loadProjectView(OWNER, fakeDb(tables).db, slug, NOW)
  if (!r.ok || !r.view) throw new Error('expected a view')
  return r.view
}
const id = (n: number) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12, '0')}`

describe('honest lists', () => {
  it('shows the newest items and flags the list as cut when there are more than the cap, never failing or hiding it', async () => {
    const view = await load({ projects: [project()], items: Array.from({ length: ROW_CAP + 5 }, (_, n) => item({ id: id(n), state: 'in_development', waiting_on: 'unite' })) })
    expect(view.truncated).toBe(true)
    expect(view.items).toHaveLength(ROW_CAP)
    expect(view.waitingOnYou).toEqual([])
  })

  it('counts everything waiting on the client, however many there are and however old', async () => {
    const newer = Array.from({ length: ROW_CAP + 5 }, (_, n) => item({ id: id(n), state: 'in_development', waiting_on: 'unite' }))
    for (const count of [1, ROW_CAP, ROW_CAP + 1, 2 * ROW_CAP + 3]) {
      const old = Array.from({ length: count }, (_, n) => item({ id: id(10_000 + n), updated_at: '2026-01-01T00:00:00Z' }))
      expect((await load({ projects: [project()], items: [...newer, ...old] })).waitingOnYou).toHaveLength(count)
    }
  })

  it('shows the newest version of an item, so a question asked while the page loads is not missed', async () => {
    const before = item({ id: id(1), state: 'proposed', waiting_on: 'unite' })
    const asked = item({ id: id(1), state: 'clarification_required', waiting_on: 'client', decision_needed: 'Which one?', updated_at: '2026-11-18T00:00:01Z' })
    const view = await load({ projects: [project()], items: [before], between: () => [asked] })
    expect(view.items).toHaveLength(1)
    expect(view.waitingOnYou.map((i) => i.decisionNeeded)).toEqual(['Which one?'])
  })

  it('does not say something still needs them when they finished it while the page loaded', async () => {
    const answered = item({ id: id(1), state: 'client_accepted', waiting_on: 'unite', updated_at: '2026-11-18T00:00:01Z' })
    const view = await load({ projects: [project()], items: [item({ id: id(1) })], between: () => [answered] })
    expect(view.waitingOnYou).toEqual([]); expect(view.items.map((i) => i.state)).toEqual(['client_accepted'])
    // two versions with the very same time: the one read last is the one shown
    const same = await load({ projects: [project()], items: [item({ id: id(1) })], between: () => [{ ...answered, updated_at: item().updated_at }] })
    expect(same.waitingOnYou).toEqual([]); expect(same.items.map((i) => i.state)).toEqual(['client_accepted'])
  })

  it('keeps the newest items when the list is cut, and reads one row more than it shows, no more', async () => {
    const at = (n: number) => new Date(Date.UTC(2026, 0, 1) + n * 1000).toISOString()
    const items = Array.from({ length: ROW_CAP + 40 }, (_, n) => item({ id: id(n), state: 'in_development', waiting_on: 'unite', updated_at: at((n * 7) % (ROW_CAP + 40)) }))
    const { db, limits } = fakeDb({ projects: [project()], items })
    const r = await loadProjectView(OWNER, db, undefined, NOW)
    if (!r.ok || !r.view) throw new Error('expected a view')
    expect(r.view.items.map((i) => i.updatedAt)).toEqual(Array.from({ length: ROW_CAP }, (_, n) => at(ROW_CAP + 39 - n)))
    expect(limits).toEqual([ROW_CAP, ROW_CAP, ROW_CAP + 1])
  })

  it('reads every project, however many there are, and starts with the oldest', async () => {
    const count = 2 * ROW_CAP + 3
    const projects = Array.from({ length: count }, (_, n) => project({ id: id(n), slug: `p-${n}`, name: `P${n}`, created_at: new Date(Date.UTC(2026, 0, 1) - n * 1000).toISOString() }))
    const last = id(count - 1)
    const view = await load({ projects, items: [item({ id: id(1), project_id: last })] })
    expect(view.project.slug).toBe(`p-${count - 1}`); expect(view.waitingOnYou).toHaveLength(1); expect(view.otherProjects).toHaveLength(count - 1)
    expect((await load({ projects, items: [item({ id: id(1), project_id: last })] }, 'p-0')).otherProjects.find((p) => p.slug === `p-${count - 1}`)?.waiting).toBe(1)
  })

  it('never says it is waiting for an answer to a question that is not there to read', async () => {
    for (const words of [null, '', '  ']) {
      const view = await load({ projects: [project()], items: [item({ state: 'clarification_required', decision_needed: words })] })
      expect(view.waitingOnYou).toEqual([]); expect(view.items.map((i) => [i.group, i.actions])).toEqual([['in_progress', []]])
    }
  })

  it('says it could not load, never "nothing needs you", when the waiting list cannot be read', async () => {
    expect(await loadProjectView(OWNER, fakeDb({ projects: [project()], items: [], error: 'waiting' }).db)).toMatchObject({ ok: false, code: 'failed' })
  })

  it('shows the project asked for, and what is waiting in the others', async () => {
    const tables = { projects: [project({ created_at: '1' }), project({ id: 'p2', slug: 'growth', name: 'Growth', created_at: '2' })], items: [item({ id: id(1), project_id: 'p2' }), item({ id: id(2), project_id: 'p2', state: 'in_development', waiting_on: 'client' })] }
    const first = await load(tables)
    expect(first.project.slug).toBe('demo-erp'); expect(first.waitingOnYou).toEqual([])
    expect(first.otherProjects).toEqual([{ slug: 'growth', name: 'Growth', waiting: 1 }])
    const second = await load(tables, 'growth')
    expect(second.waitingOnYou.map((i) => i.id)).toEqual([id(1)]); expect(second.otherProjects).toEqual([{ slug: 'demo-erp', name: 'Demo ERP', waiting: 0 }])
    expect(await loadProjectView(OWNER, fakeDb(tables).db, 'nope')).toEqual({ ok: true, view: null })
  })

  it('does not flag a list of exactly the cap as cut', async () => {
    expect((await load({ projects: [project()], items: Array.from({ length: ROW_CAP }, (_, n) => item({ id: id(n) })) })).truncated).toBe(false)
  })

  it('does not say "waiting on you" once the client has asked for changes and the team owes the next step', async () => {
    const { db } = fakeDb({ projects: [project()], items: [
      item({ id: 'c1', state: 'clarification_required', waiting_on: 'unite' }),
      item({ id: 'c2', state: 'clarification_required', waiting_on: 'client', decision_needed: 'Which one?' }),
    ] })
    const r = await loadProjectView(OWNER, db, undefined, NOW)
    if (!r.ok || !r.view) throw new Error('expected a view')
    expect(r.view.waitingOnYou.map((i) => i.id)).toEqual(['c2'])
    expect(r.view.items.find((i) => i.id === 'c1')?.group).toBe('in_progress')
    expect(r.view.items.find((i) => i.id === 'c1')?.actions).toEqual([])
    expect(r.view.items.find((i) => i.id === 'c2')?.actions).toEqual(['answer'])
  })
})

describe('client project view', () => {
  it('refuses a signed-out or aal1 visitor without touching the database', async () => {
    const { db, eqs } = fakeDb({})
    expect(await loadProjectView({ kind: 'sign_in' }, db)).toMatchObject({ ok: false, code: 'sign_in' })
    expect(await loadProjectView({ kind: 'verify_second_factor' }, db)).toMatchObject({ ok: false, code: 'verify_second_factor' })
    expect(eqs).toEqual([])
  })

  it("never counts another client's row, even one filed under this client's project", async () => {
    const view = await load({
      projects: [project(), project({ id: 'p2', slug: 'growth', name: 'Growth' })],
      items: [item({ id: 'x1', project_id: 'p2' }), item({ id: 'x2', project_id: 'p2', tenant_slug: 'other-co' })],
    })
    expect(view.otherProjects).toEqual([{ slug: 'growth', name: 'Growth', waiting: 1 }])
  })

  it('scopes reads to the owner tenant and drops any row from another tenant or project', async () => {
    const { db, eqs } = fakeDb({
      projects: [project(), project({ id: 'p9', tenant_slug: 'other-co', slug: 'demo-erp' })],
      items: [item(), item({ id: 'x2', tenant_slug: 'other-co' }), item({ id: 'x3', project_id: 'p9' })],
    })
    const r = await loadProjectView(OWNER, db, undefined, NOW)
    expect(eqs).toEqual(['portal_projects:acme-demo', 'portal_project_items:acme-demo', 'portal_project_items:client', 'portal_project_items:acme-demo', 'portal_project_items:p1'])
    expect(r.ok && r.view?.items.map((i) => i.id)).toEqual([ITEM_ID])
  })

  it('treats a failed read as an error, never as an empty project', async () => {
    expect(await loadProjectView(OWNER, fakeDb({ error: 'projects' }).db)).toMatchObject({ ok: false, code: 'failed' })
    expect(await loadProjectView(OWNER, fakeDb({ projects: [project()], error: 'items' }).db)).toMatchObject({ ok: false, code: 'failed' })
    expect(await loadProjectView(OWNER, fakeDb({ projects: [] }).db)).toEqual({ ok: true, view: null })
  })

  it('groups waiting-on-you, blockers and this week, and never invents a forecast', async () => {
    const { db } = fakeDb({
      projects: [project()],
      items: [
        item(),
        item({ id: 'b1', state: 'blocked', waiting_on: 'third_party', blocker_reason: 'Waiting on access', evidence_count: 0, updated_at: '2026-10-01T00:00:00Z' }),
        item({ id: 'f1', state: 'in_development', forecast_window: 'Week of 1 Dec', forecast_confidence: 'medium', forecast_basis: 'Estimate', forecast_updated_at: '2026-11-18T00:00:00Z' }),
        item({ id: 'bad', state: 'shipped_maybe' }),
      ],
    })
    const r = await loadProjectView(OWNER, db, undefined, NOW)
    if (!r.ok || !r.view) throw new Error('expected a view')
    expect(r.view.items.map((i) => i.id)).toEqual([ITEM_ID, 'f1', 'b1'])
    expect(r.view.waitingOnYou.map((i) => i.id)).toEqual([ITEM_ID])
    expect(r.view.blockers.map((i) => i.id)).toEqual(['b1'])
    expect(r.view.changedThisWeek.map((i) => i.id)).toEqual([ITEM_ID, 'f1'])
    expect(r.view.nextForecast?.id).toBe('f1')
    expect(r.view.items[0].forecast).toEqual({ kind: 'unverified', text: ESTIMATE_NOT_VERIFIED })
    expect(r.view.project.productionHold).toBe(true)
  })
})

describe('client submit and respond', () => {
  it('submits through the database function with the idempotency key, after checking input', async () => {
    const rpc = vi.fn(async () => ({ data: ITEM_ID, error: null }))
    const { db } = fakeDb({}, rpc)
    expect(await submitProjectRequest(OWNER, db, { projectSlug: 'demo-erp', text: 'hi', idempotencyKey: 'key-0000001' })).toMatchObject({ ok: false, code: 'invalid' })
    expect(await submitProjectRequest(OWNER, db, { projectSlug: 'demo-erp', text: 'Long enough', idempotencyKey: 'bad key' })).toMatchObject({ ok: false, code: 'invalid' })
    expect(rpc).not.toHaveBeenCalled()
    expect(await submitProjectRequest(OWNER, db, { projectSlug: 'demo-erp', text: '  Show stock by branch ', idempotencyKey: 'key-0000001' })).toEqual({ ok: true, id: ITEM_ID })
    expect(rpc).toHaveBeenCalledWith('portal_submit_project_request', { p_project_slug: 'demo-erp', p_text: 'Show stock by branch', p_idempotency_key: 'key-0000001' })
  })

  it('answers a team question only when the team asked the client, with a note, through the database', async () => {
    const rpc = vi.fn(async () => ({ data: 'proposed', error: null }))
    const { db } = fakeDb({}, rpc)
    const base = { itemId: ITEM_ID, verdict: 'answer', currentState: 'clarification_required' }
    expect(await respondToProjectItem(OWNER, db, { ...base, note: ' ', waitingOn: 'client' })).toMatchObject({ ok: false, code: 'invalid' })
    expect(await respondToProjectItem(OWNER, db, { ...base, note: 'Branch 3 only', waitingOn: 'unite' })).toMatchObject({ ok: false, code: 'not_allowed' })
    expect(rpc).not.toHaveBeenCalled()
    expect(await respondToProjectItem(OWNER, db, { ...base, note: 'Branch 3 only', waitingOn: 'client', askId: ASK })).toEqual({ ok: true, state: 'proposed' })
    expect(rpc).toHaveBeenLastCalledWith('portal_respond_to_project_item', { p_item_id: ITEM_ID, p_verdict: 'answer', p_note: 'Branch 3 only', p_ask_id: ASK })
  })

  it('accepts or asks for changes only through the database, and needs a note to ask for changes', async () => {
    const rpc = vi.fn(async (_fn: string, args: Record<string, unknown>) => ({
      data: args.p_verdict === 'accept' ? 'client_accepted' : 'clarification_required', error: null,
    }))
    const { db } = fakeDb({}, rpc)
    expect(await respondToProjectItem(OWNER, db, { itemId: ITEM_ID, verdict: 'request_changes', note: ' ', currentState: 'awaiting_client_review' })).toMatchObject({ ok: false, code: 'invalid' })
    expect(await respondToProjectItem(OWNER, db, { itemId: ITEM_ID, verdict: 'approve_release', note: '', currentState: 'awaiting_client_review' })).toMatchObject({ ok: false, code: 'invalid' })
    expect(await respondToProjectItem(OWNER, db, { itemId: ITEM_ID, verdict: 'accept', note: '', currentState: 'in_development' })).toMatchObject({ ok: false, code: 'not_allowed' })
    expect(rpc).not.toHaveBeenCalled()
    expect(await respondToProjectItem(OWNER, db, { itemId: ITEM_ID, verdict: 'accept', note: '', currentState: 'awaiting_client_review', askId: ASK })).toEqual({ ok: true, state: 'client_accepted' })
    expect(rpc).toHaveBeenLastCalledWith('portal_respond_to_project_item', { p_item_id: ITEM_ID, p_verdict: 'accept', p_note: null, p_ask_id: ASK })
  })

  it('sends back the number of the ask on their screen, and says so when that ask has changed', async () => {
    const view = await load({ projects: [project()], items: [item({ ask_id: ASK })] }); expect(view.waitingOnYou[0]!.askId).toBe(ASK)
    const base = { itemId: ITEM_ID, verdict: 'answer', note: 'The red one', currentState: 'clarification_required', waitingOn: 'client' }
    const { db, rpc } = fakeDb({}, vi.fn(async () => ({ data: null, error: { message: 'portal_out_of_date' } })))
    expect(await respondToProjectItem(OWNER, db, { ...base, askId: 'not a number of ours' })).toMatchObject({ ok: false, message: expect.stringContaining('nothing was saved') }); expect(rpc).not.toHaveBeenCalled()
    expect(await respondToProjectItem(OWNER, db, { ...base, askId: ASK })).toMatchObject({ ok: false, message: expect.stringContaining('refresh the page') })
    await respondToProjectItem(OWNER, db, base); expect(rpc).toHaveBeenLastCalledWith('portal_respond_to_project_item', expect.objectContaining({ p_ask_id: null }))
  })

  it('maps database refusals to plain messages and never reports success on a mismatched answer', async () => {
    for (const [msg, code] of [['portal_wrong_status', 'not_allowed'], ['portal_not_found', 'not_found'], ['portal_not_owner', 'verify_second_factor'], ['other', 'failed']] as const) {
      const { db } = fakeDb({}, vi.fn(async () => ({ data: null, error: { message: msg } })))
      expect(await respondToProjectItem(OWNER, db, { itemId: ITEM_ID, verdict: 'accept', note: '', currentState: 'awaiting_client_review' })).toMatchObject({ ok: false, code })
    }
    const { db } = fakeDb({}, vi.fn(async () => ({ data: 'approved_for_release', error: null })))
    expect(await respondToProjectItem(OWNER, db, { itemId: ITEM_ID, verdict: 'accept', note: '', currentState: 'awaiting_client_review' })).toMatchObject({ ok: false, code: 'failed' })
  })
})
