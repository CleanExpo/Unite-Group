import { deniedResult, type ActionDenied, type PortalAccess } from '../changes/access'

import { brisbaneToday, isExpired } from './format'
import { CHANGE_PROCESS_DEFAULT, HUMAN_REVIEW_LINE, type ClientProposal, type FounderProposal } from './types'
import { isHttpsUrl, readPresentation, readScope, sendProblems, text } from './validate'

// Proposal reads and writes for both sides (UNI-3828).
//   Client: her own session (row rules apply), refused below aal2, accepts only through portal_accept_proposal(),
//           which re-checks tenant, aal2, status, expiry and revision and writes the history.
//   Founder: the service-role client, called only after the founder check in the server action; every query is
//           scoped .eq('founder_id', founderId) on top of that, and the database guard decides which columns move.
// A failed read is an error, never "no proposal yet".

type DbError = { message: string; code?: string } | null
type DbResult = { data: unknown; error: DbError }

/** The chainable slice of a Supabase query this file uses. Structural so tests can pass a fake. */
export interface Query extends PromiseLike<DbResult> {
  select(columns: string): Query
  eq(column: string, value: string | number): Query
  in(column: string, values: readonly string[]): Query
  order(column: string, options: { ascending: boolean }): Query
  limit(n: number): Query
}
export interface ProposalsDb {
  rpc(fn: string, args: Record<string, unknown>): PromiseLike<DbResult>
  from(table: 'portal_proposals' | 'portal_tenant_members' | 'portal_invite_codes'): {
    select(columns: string): Query
    insert(row: Record<string, unknown>): Query
    update(row: Record<string, unknown>): Query
  }
}

export type ActionFailed = { ok: false; code: 'invalid' | 'not_allowed' | 'not_found' | 'failed'; message: string }
export type ActionResult<T> = ({ ok: true } & T) | ActionDenied | ActionFailed

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const SLUG_RE = /^[a-z0-9-]{1,64}$/
const CLIENT_COLUMNS = 'id, slug, status, revision, scope, presentation, valid_until, sent_at, accepted_name, accepted_role, '
  + 'accepted_at, sow_url'
const FOUNDER_COLUMNS = `${CLIENT_COLUMNS}, tenant_slug, first_viewed_at, first_invoice_ref, created_at, updated_at`
export const FOUNDER_LIST_CAP = 200

const READ_FAILED = 'We could not load your proposal just now. Please try again in a minute.'
const MISSING_TABLE = /42P01|PGRST205|does not exist|schema cache/i

function readFailed(error: DbError): ActionFailed {
  // A missing table means the migration is not applied yet: an error, never an empty page.
  const missing = error && (MISSING_TABLE.test(error.code ?? '') || MISSING_TABLE.test(error.message))
  return { ok: false, code: 'failed', message: missing ? 'Proposals are not switched on yet.' : READ_FAILED }
}

type Row = Record<string, unknown>
const str = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null)

function toClient(row: Row, today: string): ClientProposal | null {
  if (row.status !== 'sent' && row.status !== 'accepted') return null
  if (typeof row.id !== 'string' || typeof row.revision !== 'number') return null
  const validUntil = str(row.valid_until)
  return {
    id: row.id, slug: String(row.slug ?? ''), status: row.status, revision: row.revision,
    scope: readScope(row.scope), presentation: readPresentation(row.presentation),
    validUntil, sentAt: str(row.sent_at), acceptedName: str(row.accepted_name), acceptedRole: str(row.accepted_role),
    acceptedAt: str(row.accepted_at), sowUrl: isHttpsUrl(row.sow_url) ? String(row.sow_url) : null,
    expired: row.status === 'sent' && isExpired(validUntil, today),
  }
}

function toFounder(row: Row, today: string): FounderProposal | null {
  const status = row.status
  if (status !== 'draft' && status !== 'sent' && status !== 'accepted' && status !== 'withdrawn') return null
  if (typeof row.id !== 'string' || typeof row.revision !== 'number') return null
  const validUntil = str(row.valid_until)
  return {
    id: row.id, slug: String(row.slug ?? ''), tenantSlug: String(row.tenant_slug ?? ''), status, revision: row.revision,
    scope: readScope(row.scope), presentation: readPresentation(row.presentation), validUntil, sentAt: str(row.sent_at),
    acceptedName: str(row.accepted_name), acceptedRole: str(row.accepted_role), acceptedAt: str(row.accepted_at),
    sowUrl: isHttpsUrl(row.sow_url) ? String(row.sow_url) : null, firstViewedAt: str(row.first_viewed_at),
    firstInvoiceRef: str(row.first_invoice_ref), createdAt: String(row.created_at ?? ''), updatedAt: String(row.updated_at ?? ''),
    expired: (status === 'sent' || status === 'draft') && isExpired(validUntil, today),
  }
}

// ===================================================================== client

/** The most recently sent proposal (open or accepted) for the owner's tenant, or null when there is none. Ordered by
 * sent_at, which is frozen once sent: recording a SOW or invoice on an older accepted proposal moves its updated_at and
 * must not hide a newer one (Codex discovery 09/12/2026). */
export async function loadClientProposal(
  access: PortalAccess, db: ProposalsDb, now: Date = new Date(),
): Promise<ActionResult<{ proposal: ClientProposal | null }>> {
  if (access.kind !== 'ok') return deniedResult(access)
  const { data, error } = await db.from('portal_proposals').select(CLIENT_COLUMNS)
    .eq('tenant_slug', access.owner.tenantSlug).in('status', ['sent', 'accepted'])
    .order('sent_at', { ascending: false }).limit(1)
  if (error || !Array.isArray(data)) return readFailed(error)
  const row = data[0] as Row | undefined
  return { ok: true, proposal: row ? toClient(row, brisbaneToday(now)) : null }
}

/** Records that the client opened this revision. Best effort: a failure never blocks the page. */
export async function markProposalViewed(access: PortalAccess, db: ProposalsDb, proposalId: string): Promise<boolean> {
  if (access.kind !== 'ok' || !UUID_RE.test(proposalId)) return false
  const { error } = await db.rpc('portal_mark_proposal_viewed', { p_proposal_id: proposalId })
  return !error
}

const ACCEPT_MESSAGES: Record<string, ActionFailed> = {
  already_accepted: { ok: false, code: 'not_allowed', message: 'This proposal is already accepted.' },
  changed: { ok: false, code: 'not_allowed', message: 'This proposal was updated after you opened it. Please read the current version before accepting.' },
  expired: { ok: false, code: 'not_allowed', message: 'This proposal has passed its valid-until date. Please ask us for a current one.' },
  not_open: { ok: false, code: 'not_allowed', message: 'This proposal is not open for acceptance.' },
  not_found: { ok: false, code: 'not_found', message: 'We could not find that proposal.' },
  bad_input: { ok: false, code: 'invalid', message: 'Please enter your full name and your role.' },
  not_owner: { ok: false, code: 'not_allowed', message: 'Please confirm it is you with your second sign-in step first.' },
}

export interface AcceptInput { proposalId: string; revision: number; name: string; role: string; confirmed: boolean }

export async function acceptProposal(
  access: PortalAccess, db: ProposalsDb, input: AcceptInput,
): Promise<ActionResult<{ acceptedName: string }>> {
  if (access.kind !== 'ok') return deniedResult(access)
  const name = text(input.name, 120)
  const role = text(input.role, 120)
  if (!UUID_RE.test(input.proposalId) || !Number.isInteger(input.revision) || input.revision < 1) {
    return { ok: false, code: 'invalid', message: 'This page is out of date. Please reload it.' }
  }
  if (name.length < 2 || role.length < 2) return ACCEPT_MESSAGES.bad_input
  if (!input.confirmed) return { ok: false, code: 'invalid', message: 'Please tick the box to confirm you accept on behalf of your business.' }
  const { data, error } = await db.rpc('portal_accept_proposal', {
    p_proposal_id: input.proposalId, p_revision: input.revision, p_name: name, p_role: role,
  })
  if (error) return { ok: false, code: 'failed', message: 'We could not record your acceptance. Nothing was saved. Please try again.' }
  if (data === 'ok') return { ok: true, acceptedName: name }
  return ACCEPT_MESSAGES[String(data)] ?? { ok: false, code: 'failed', message: 'We could not record your acceptance. Please try again.' }
}

// ===================================================================== founder

export async function listFounderProposals(
  db: ProposalsDb, founderId: string, now: Date = new Date(),
): Promise<ActionResult<{ proposals: FounderProposal[]; truncated: boolean }>> {
  const { data, error } = await db.from('portal_proposals').select(FOUNDER_COLUMNS)
    .eq('founder_id', founderId).order('updated_at', { ascending: false }).limit(FOUNDER_LIST_CAP + 1)
  if (error || !Array.isArray(data)) return readFailed(error)
  const today = brisbaneToday(now)
  const proposals = (data as Row[]).slice(0, FOUNDER_LIST_CAP).map((r) => toFounder(r, today))
    .filter((p): p is FounderProposal => p !== null)
  return { ok: true, proposals, truncated: data.length > FOUNDER_LIST_CAP }
}

export async function getFounderProposal(
  db: ProposalsDb, founderId: string, id: string, now: Date = new Date(),
): Promise<ActionResult<{ proposal: FounderProposal | null }>> {
  if (!UUID_RE.test(id)) return { ok: true, proposal: null }
  const { data, error } = await db.from('portal_proposals').select(FOUNDER_COLUMNS)
    .eq('founder_id', founderId).eq('id', id).limit(1)
  if (error || !Array.isArray(data)) return readFailed(error)
  const row = data[0] as Row | undefined
  return { ok: true, proposal: row ? toFounder(row, brisbaneToday(now)) : null }
}

/** A tenant exists when it has a member or an invite code. Anything else is refused: a typo must not send a proposal nowhere. */
async function tenantKnown(db: ProposalsDb, tenantSlug: string): Promise<boolean | null> {
  for (const table of ['portal_tenant_members', 'portal_invite_codes'] as const) {
    const { data, error } = await db.from(table).select('tenant_slug').eq('tenant_slug', tenantSlug).limit(1)
    if (error || !Array.isArray(data)) return null
    if (data.length > 0) return true
  }
  return false
}

export async function createProposal(
  db: ProposalsDb, founderId: string, input: { tenantSlug: string; slug: string },
): Promise<ActionResult<{ id: string }>> {
  const tenantSlug = text(input.tenantSlug, 64).toLowerCase()
  const slug = text(input.slug, 64).toLowerCase()
  if (!SLUG_RE.test(tenantSlug) || !SLUG_RE.test(slug)) {
    return { ok: false, code: 'invalid', message: 'Use lower-case letters, numbers and dashes for the client and the proposal name.' }
  }
  const known = await tenantKnown(db, tenantSlug)
  if (known === null) return { ok: false, code: 'failed', message: 'Could not check the client. Nothing was created.' }
  if (!known) return { ok: false, code: 'not_found', message: `No portal client "${tenantSlug}". Invite them first, then write the proposal.` }
  const { data, error } = await db.from('portal_proposals').insert({
    tenant_slug: tenantSlug, slug, founder_id: founderId,
    scope: { outOfScope: [HUMAN_REVIEW_LINE], changeProcess: CHANGE_PROCESS_DEFAULT }, presentation: {},
  }).select('id')
  if (error) {
    if (error.code === '23505') return { ok: false, code: 'invalid', message: 'That client already has a proposal with this name.' }
    return { ok: false, code: 'failed', message: 'Could not create the proposal.' }
  }
  const id = Array.isArray(data) && typeof (data[0] as Row | undefined)?.id === 'string' ? String((data[0] as Row).id) : null
  return id ? { ok: true, id } : { ok: false, code: 'failed', message: 'Could not create the proposal.' }
}

/**
 * Runs one guarded update and reports whether exactly the expected row changed. `unchangedSince` makes the update
 * conditional on the row still carrying that updated_at, so a check made on what was read cannot be outrun by another
 * save landing between the read and this write (every write here moves updated_at).
 */
async function guardedUpdate(
  db: ProposalsDb, founderId: string, id: string, fromStatus: readonly string[], patch: Record<string, unknown>,
  unchangedSince?: string,
): Promise<ActionResult<object>> {
  if (!UUID_RE.test(id)) return { ok: false, code: 'not_found', message: 'Proposal not found.' }
  let query = db.from('portal_proposals').update({ ...patch, updated_at: new Date().toISOString() })
    .eq('founder_id', founderId).eq('id', id).in('status', fromStatus)
  if (unchangedSince !== undefined) query = query.eq('updated_at', unchangedSince)
  const { data, error } = await query.select('id')
  if (error) {
    if (/portal_proposal_expired_on_send/.test(error.message)) return { ok: false, code: 'invalid', message: 'The valid-until date has passed. Set a new date before sending.' }
    if (/portal_proposal_locked_column|portal_proposal_bad_status_change/.test(error.message)) {
      return { ok: false, code: 'not_allowed', message: 'This proposal can no longer be changed that way.' }
    }
    return { ok: false, code: 'failed', message: 'Could not save. Nothing was changed.' }
  }
  if (!Array.isArray(data) || data.length !== 1) {
    return { ok: false, code: 'not_allowed', message: 'This proposal has moved on since you opened it. Reload to see its current state.' }
  }
  return { ok: true }
}

export async function saveDraft(
  db: ProposalsDb, founderId: string, id: string, input: { scope: unknown; presentation: unknown; validUntil: string },
): Promise<ActionResult<object>> {
  const validUntil = /^\d{4}-\d{2}-\d{2}$/.test(input.validUntil) ? input.validUntil : null
  return guardedUpdate(db, founderId, id, ['draft'], {
    scope: readScope(input.scope), presentation: readPresentation(input.presentation), valid_until: validUntil,
  })
}

export async function sendProposal(
  db: ProposalsDb, founderId: string, id: string, now: Date = new Date(),
): Promise<ActionResult<object> | { ok: false; code: 'invalid'; message: string; problems: string[] }> {
  const current = await getFounderProposal(db, founderId, id, now)
  if (!current.ok) return current
  if (!current.proposal) return { ok: false, code: 'not_found', message: 'Proposal not found.' }
  const p = current.proposal
  const problems = sendProblems(p.scope, p.presentation, p.validUntil, brisbaneToday(now))
  if (problems.length > 0) return { ok: false, code: 'invalid', message: 'Not ready to send yet.', problems }
  // Sent only if the draft is still exactly the one just checked (Codex discovery 09/12/2026: a save from another tab
  // between the check and this write could otherwise send content that never passed it).
  if (!p.updatedAt) return { ok: false, code: 'failed', message: 'Could not read when this draft last changed. Nothing was sent.' }
  return guardedUpdate(db, founderId, id, ['draft'], { status: 'sent' }, p.updatedAt)
}

/** Back to draft (a new revision the client has not seen) or withdrawn for good. */
export async function withdrawProposal(
  db: ProposalsDb, founderId: string, id: string, to: 'draft' | 'withdrawn',
): Promise<ActionResult<object>> {
  return guardedUpdate(db, founderId, id, to === 'draft' ? ['sent'] : ['draft', 'sent'], { status: to })
}

export async function recordSow(db: ProposalsDb, founderId: string, id: string, url: string): Promise<ActionResult<object>> {
  if (!isHttpsUrl(url)) return { ok: false, code: 'invalid', message: 'Paste the https link to the statement of work.' }
  return guardedUpdate(db, founderId, id, ['accepted'], { sow_url: url.trim(), sow_recorded_at: new Date().toISOString() })
}

export async function recordFirstInvoice(db: ProposalsDb, founderId: string, id: string, ref: string): Promise<ActionResult<object>> {
  const value = text(ref, 200)
  if (!value) return { ok: false, code: 'invalid', message: 'Enter the invoice number.' }
  return guardedUpdate(db, founderId, id, ['accepted'], { first_invoice_ref: value, first_invoice_recorded_at: new Date().toISOString() })
}
