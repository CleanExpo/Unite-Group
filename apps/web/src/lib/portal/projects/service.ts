import { deniedResult, type ActionDenied, type PortalAccess } from '../changes/access'

import { forecastView, type ForecastView } from './forecast'
import {
  clientActions, isItemKind, isItemState, stateGroup, VERDICT_RESULT,
  type AuthorKind, type ClientVerdict, type ItemKind, type ItemState, type StateGroup, type WaitingOn,
} from './state'

// Owner actions on the client project page. Same shape as lib/portal/changes/service.ts:
//   1. refuse unless the session is a signed-in owner at aal2 (decidePortalAccess);
//   2. scope every read to her tenant in code, on top of the row rules;
//   3. write only through a database function, which re-checks tenant, aal2 and state and writes the audit event.

type DbError = { message: string; code?: string } | null
type Result<T> = PromiseLike<{ data: T; error: DbError }>

/** The slice of the Supabase client these functions use. Structural so tests can pass a fake. */
export interface PortalProjectsDb {
  rpc(fn: string, args: Record<string, unknown>): Result<unknown>
  from(table: 'portal_projects' | 'portal_project_items'): {
    select(columns: string): {
      eq(column: 'tenant_slug', value: string): {
        gt(column: 'id', value: string): { order(column: 'id', options: { ascending: boolean }): { limit(n: number): Result<unknown> } }
        eq(column: 'project_id' | 'waiting_on', value: string): {
          order(column: 'updated_at', options: { ascending: boolean }): { limit(n: number): Result<unknown> }
          gt(column: 'id', value: string): { order(column: 'id', options: { ascending: boolean }): { limit(n: number): Result<unknown> } }
        }
      }
    }
  }
}

export type ActionFailed = { ok: false; code: 'invalid' | 'not_allowed' | 'not_found' | 'failed'; message: string }
export type ActionResult<T> = ({ ok: true } & T) | ActionDenied | ActionFailed

export type ProjectHealth = 'on_track' | 'at_risk' | 'blocked' | 'on_hold' | 'unknown'

export interface ProjectSummary {
  id: string; slug: string; name: string; objective: string | null; health: ProjectHealth; healthReason: string | null
  productionHold: boolean; holdReason: string | null; currentMilestone: string | null; updatedAt: string
}

export interface ProjectItem {
  id: string; projectId: string; kind: ItemKind; title: string; clientText: string | null; plainSummary: string | null
  summaryIsAiProposal: boolean; state: ItemState; group: StateGroup; waitingOn: WaitingOn; actions: readonly ClientVerdict[]
  authorKind: AuthorKind; source: string; evidenceCount: number; blockerReason: string | null
  decisionNeeded: string | null; clientNote: string | null; forecast: ForecastView;
  /** The number of what the client is being asked right now. It goes back with the reply, so a reply never lands on a newer ask. */
  askId: string | null; createdAt: string; updatedAt: string
}

export interface ProjectView {
  project: ProjectSummary
  items: ProjectItem[]
  waitingOnYou: ProjectItem[]
  blockers: ProjectItem[]
  changedThisWeek: ProjectItem[]
  nextForecast: ProjectItem | null
  /** True when the project has more than ROW_CAP items: only the newest ROW_CAP and everything waiting on the client are shown, and the page says so. */
  truncated: boolean
  /** Every other project this client has, with how many things need them there, so nothing waits on a page they cannot see. */
  otherProjects: { slug: string; name: string; waiting: number }[]
}

const PROJECT_COLUMNS = 'id, tenant_slug, slug, name, objective, health, health_reason, production_hold, hold_reason, current_milestone, created_at, updated_at'
const ITEM_COLUMNS = 'id, project_id, tenant_slug, kind, title, client_text, plain_summary, summary_is_ai_proposal, state, waiting_on, '
  + 'source, author_kind, evidence_count, blocker_reason, decision_needed, client_note, forecast_window, forecast_confidence, '
  + 'forecast_basis, forecast_updated_at, ask_id, created_at, updated_at'
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const KEY_RE = /^[A-Za-z0-9_-]{8,64}$/
const SLUG_RE = /^[a-z0-9-]{1,64}$/
const HEALTH: readonly ProjectHealth[] = ['on_track', 'at_risk', 'blocked', 'on_hold', 'unknown']
const AUTHORS: readonly AuthorKind[] = ['client_human', 'client_bot', 'staff', 'agent']
const WEEK_MS = 7 * 24 * 60 * 60 * 1000
/** Below PostgREST's default max-rows (1000), so our own cap, not the server's, decides when a list is incomplete. */
export const ROW_CAP = 500
/** Projects, and everything waiting on the client, are read page by page to the end. This many pages (10,000 rows) means
 *  something is wrong, and the page then says it could not load, never a smaller number. */
const MAX_PAGES = 20
const FIRST_ID = '00000000-0000-0000-0000-000000000000'

type ProjectRow = {
  id: string; tenant_slug: string; slug: string; name: string; objective: string | null; health: string
  health_reason: string | null; production_hold: boolean; hold_reason: string | null; current_milestone: string | null; created_at: string; updated_at: string
}
type ItemRow = {
  id: string; project_id: string; tenant_slug: string; kind: string; title: string; client_text: string | null
  plain_summary: string | null; summary_is_ai_proposal: boolean; state: string; waiting_on: string; source: string
  author_kind: string; evidence_count: number | null; blocker_reason: string | null; decision_needed: string | null
  client_note: string | null; forecast_window: string | null; forecast_confidence: string | null; forecast_basis: string | null
  forecast_updated_at: string | null; ask_id: string | null; created_at: string; updated_at: string
}

function toProject(row: ProjectRow): ProjectSummary {
  return {
    id: row.id, slug: row.slug, name: row.name, objective: row.objective,
    health: HEALTH.includes(row.health as ProjectHealth) ? (row.health as ProjectHealth) : 'unknown',
    healthReason: row.health_reason, productionHold: row.production_hold === true, holdReason: row.hold_reason,
    currentMilestone: row.current_milestone, updatedAt: row.updated_at,
  }
}

/** Rows with an unknown state, kind or author are dropped, never shown with a guessed label. */
function toItem(row: ItemRow, now: Date): ProjectItem | null {
  if (!isItemState(row.state) || !isItemKind(row.kind) || !AUTHORS.includes(row.author_kind as AuthorKind)) return null
  const waitingOn = (['client', 'unite', 'third_party', 'none'] as const).find((w) => w === row.waiting_on) ?? 'unite'
  const hasQuestion = Boolean(row.decision_needed?.trim())
  const confidence = row.forecast_confidence === 'low' || row.forecast_confidence === 'medium' || row.forecast_confidence === 'high'
    ? row.forecast_confidence : null
  return {
    id: row.id, projectId: row.project_id, kind: row.kind, title: row.title, clientText: row.client_text,
    plainSummary: row.plain_summary, summaryIsAiProposal: row.summary_is_ai_proposal === true, state: row.state,
    group: stateGroup(row.state, waitingOn, hasQuestion),
    waitingOn,
    actions: clientActions(row.state, waitingOn, hasQuestion),
    authorKind: row.author_kind as AuthorKind, source: row.source,
    evidenceCount: typeof row.evidence_count === 'number' ? row.evidence_count : 0, blockerReason: row.blocker_reason,
    decisionNeeded: row.decision_needed, clientNote: row.client_note, askId: row.ask_id ?? null,
    forecast: forecastView({ window: row.forecast_window, basis: row.forecast_basis, confidence, updatedAt: row.forecast_updated_at }, now),
    createdAt: row.created_at, updatedAt: row.updated_at,
  }
}

type Page = { gt(column: 'id', value: string): { order(column: 'id', options: { ascending: boolean }): { limit(n: number): Result<unknown> } } }

/** Every row, page by page to the end, or the reason it could not all be read. Never a part of the list. */
async function readAll<T extends { id: string; tenant_slug: string }>(query: () => Page, tenant: string): Promise<{ rows: T[] } | { rows: null; code?: string }> {
  const all: T[] = []
  let after = FIRST_ID
  for (let page = 0; page < MAX_PAGES; page++) {
    const r = await query().gt('id', after).order('id', { ascending: true }).limit(ROW_CAP)
    if (r.error || !Array.isArray(r.data)) return { rows: null, code: r.error?.code }
    const rows = r.data as T[]
    all.push(...rows)
    if (rows.length < ROW_CAP) return { rows: all.filter((x) => x.tenant_slug === tenant) }
    after = rows[rows.length - 1]!.id
  }
  return { rows: null }
}

/** One row per item, the newest version of each. The later read wins a tie. */
function newestOfEach(earlier: ItemRow[], later: ItemRow[]): ItemRow[] {
  const byId = new Map(earlier.map((r) => [r.id, r]))
  for (const r of later) {
    const had = byId.get(r.id)
    if (!had || Date.parse(r.updated_at) >= Date.parse(had.updated_at)) byId.set(r.id, r)
  }
  return [...byId.values()].sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at))
}

/**
 * The client's project page. A failed read is an error, never an empty project.
 * With no slug, the tenant's oldest project is shown, and otherProjects says what is waiting in the rest.
 */
export async function loadProjectView(
  access: PortalAccess, db: PortalProjectsDb, projectSlug?: string, now: Date = new Date(),
): Promise<ActionResult<{ view: ProjectView | null }>> {
  if (access.kind !== 'ok') return deniedResult(access)
  const tenant = access.owner.tenantSlug
  const failed: ActionFailed = { ok: false, code: 'failed', message: 'We could not load your project. Please refresh.' }
  const p = await readAll<ProjectRow>(() => db.from('portal_projects').select(PROJECT_COLUMNS).eq('tenant_slug', tenant), tenant)
  // The project tables are not in this database yet: there is no project to show, and refreshing will not help.
  if (!p.rows) return p.code === '42P01' || p.code === 'PGRST205' ? { ok: true, view: null } : failed
  const oldestFirst = (x: ProjectRow, y: ProjectRow) => (x.created_at < y.created_at ? -1 : x.created_at > y.created_at ? 1 : 0)
  const projects = p.rows.sort(oldestFirst)
  const row = projectSlug ? projects.find((r) => r.slug === projectSlug) : projects[0]
  if (!row) return { ok: true, view: null }
  // "Nothing needs you" must be true, so everything that can need them is read on its own, to the end. It is read BEFORE the
  // list below: anything asked or finished between the two reads was just updated, so it is at the top of the second one,
  // and the newer version is shown.
  const w = await readAll<ItemRow>(() => db.from('portal_project_items').select(ITEM_COLUMNS).eq('tenant_slug', tenant).eq('waiting_on', 'client'), tenant)
  if (!w.rows) return failed
  const waiting = w.rows
  // Fetch one more than we show. If it arrives, the list is cut, and the page says "older items not shown".
  // Never fail on size and never present a cut list as complete.
  const i = await db.from('portal_project_items').select(ITEM_COLUMNS).eq('tenant_slug', tenant).eq('project_id', row.id)
    .order('updated_at', { ascending: false }).limit(ROW_CAP + 1)
  if (i.error || !Array.isArray(i.data)) return failed
  const truncated = i.data.length > ROW_CAP
  const items = newestOfEach(waiting.filter((r) => r.project_id === row.id), (i.data as ItemRow[]).slice(0, ROW_CAP))
    .filter((r) => r.tenant_slug === tenant && r.project_id === row.id)
    .map((r) => toItem(r, now))
    .filter((x): x is ProjectItem => x !== null)
  const forecasted = items.filter((x) => x.forecast.kind === 'forecast' && x.group !== 'released')
  return {
    ok: true,
    view: {
      project: toProject(row),
      items,
      waitingOnYou: items.filter((x) => x.group === 'waiting_on_you'),
      blockers: items.filter((x) => x.group === 'blocked'),
      changedThisWeek: items.filter((x) => now.getTime() - Date.parse(x.updatedAt) <= WEEK_MS),
      nextForecast: forecasted[0] ?? null,
      truncated,
      otherProjects: projects.filter((r) => r.id !== row.id).map((r) => ({
        slug: r.slug, name: r.name, waiting: waiting.filter((w) => w.project_id === r.id && toItem(w, now)?.group === 'waiting_on_you').length,
      })),
    },
  }
}

export async function submitProjectRequest(
  access: PortalAccess, db: PortalProjectsDb, input: { projectSlug: unknown; text: unknown; idempotencyKey: unknown },
): Promise<ActionResult<{ id: string }>> {
  if (access.kind !== 'ok') return deniedResult(access)
  const text = typeof input.text === 'string' ? input.text.trim() : ''
  if (text.length < 5 || text.length > 4000) return { ok: false, code: 'invalid', message: 'Please describe your request in 5 to 4000 characters.' }
  if (typeof input.projectSlug !== 'string' || !SLUG_RE.test(input.projectSlug)) return { ok: false, code: 'not_found', message: 'We could not find that project.' }
  if (typeof input.idempotencyKey !== 'string' || !KEY_RE.test(input.idempotencyKey)) return { ok: false, code: 'invalid', message: 'Please refresh the page and try again.' }
  const { data, error } = await db.rpc('portal_submit_project_request', {
    p_project_slug: input.projectSlug, p_text: text, p_idempotency_key: input.idempotencyKey,
  })
  if (error || typeof data !== 'string') return fromDbError(error)
  return { ok: true, id: data }
}

export async function respondToProjectItem(
  access: PortalAccess, db: PortalProjectsDb, input: { itemId: unknown; verdict: unknown; note: unknown; currentState: unknown; waitingOn?: unknown; askId?: unknown },
): Promise<ActionResult<{ state: ItemState }>> {
  if (access.kind !== 'ok') return deniedResult(access)
  if (typeof input.itemId !== 'string' || !UUID_RE.test(input.itemId)) return { ok: false, code: 'not_found', message: 'We could not find that item.' }
  const verdict = input.verdict
  if (verdict !== 'accept' && verdict !== 'request_changes' && verdict !== 'answer') {
    return { ok: false, code: 'invalid', message: 'Please choose an answer.' }
  }
  const note = typeof input.note === 'string' ? input.note.trim() : ''
  if (verdict !== 'accept' && note.length < 1) return { ok: false, code: 'invalid', message: 'Please write your answer or what should change.' }
  if (note.length > 1000) return { ok: false, code: 'invalid', message: 'Please keep your note under 1000 characters.' }
  const askId = input.askId ?? null
  if (askId !== null && (typeof askId !== 'string' || !UUID_RE.test(askId))) return OUT_OF_DATE
  // Friendly early answer only; the database function is the real check.
  const waitingOn = (['client', 'unite', 'third_party', 'none'] as const).find((w) => w === input.waitingOn) ?? 'unite'
  if (isItemState(input.currentState) && !clientActions(input.currentState, waitingOn, true).includes(verdict)) {
    return { ok: false, code: 'not_allowed', message: 'This item is not waiting for you.' }
  }
  const want: ItemState = VERDICT_RESULT[verdict]
  const { data, error } = await db.rpc('portal_respond_to_project_item', {
    p_item_id: input.itemId, p_verdict: verdict, p_note: note || null, p_ask_id: askId,
  })
  if (error || data !== want) return fromDbError(error)
  return { ok: true, state: want }
}

/** Nothing was saved. Their words are still on their screen, so they are told to keep them. */
const OUT_OF_DATE: ActionFailed = { ok: false, code: 'not_allowed', message: 'This has changed since you opened the page, so nothing was saved. Please copy anything you wrote, refresh the page and look again.' }

function fromDbError(error: DbError): ActionFailed | ActionDenied {
  const m = error?.message ?? ''
  if (m.includes('portal_not_owner')) return { ok: false, code: 'verify_second_factor', message: 'Please confirm it is you with your second sign-in step first.' }
  if (m.includes('portal_out_of_date')) return OUT_OF_DATE
  if (m.includes('portal_wrong_status')) return { ok: false, code: 'not_allowed', message: 'This item is not waiting for you.' }
  if (m.includes('portal_not_found')) return { ok: false, code: 'not_found', message: 'We could not find that item.' }
  if (m.includes('portal_idempotency_conflict')) return { ok: false, code: 'invalid', message: 'Please refresh the page and send your request again.' }
  if (m.includes('portal_rate_limited')) return { ok: false, code: 'not_allowed', message: 'You have sent a lot of requests today. Please try again tomorrow.' }
  if (m.includes('portal_bad_input')) return { ok: false, code: 'invalid', message: 'Please check what you entered and try again.' }
  return { ok: false, code: 'failed', message: 'Something went wrong. Please try again.' }
}
