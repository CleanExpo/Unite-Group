import { describe, expect, it, vi } from 'vitest'

import type { PortalAccess } from '../../changes/access'
import { fieldsToDocuments } from '../editor-codec'
import {
  acceptProposal, createProposal, getFounderProposal, listFounderProposals, loadClientProposal, recordSow, saveDraft,
  sendProposal, type ProposalsDb, type Query,
} from '../service'

const OWNER: PortalAccess = { kind: 'ok', owner: { userId: 'u1', tenantSlug: 'acme-demo', aal: 'aal2' } as never }
const AAL1: PortalAccess = { kind: 'verify_second_factor' }
const ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const FOUNDER = 'ffffffff-ffff-4fff-8fff-ffffffffffff'
const NOW = new Date('2027-01-05T00:00:00Z')

type Reply = { data: unknown; error: { message: string; code?: string } | null }

/** A recording fake: every call is written to `calls`, and each table answers from `replies` in order. */
function fakeDb(replies: Partial<Record<string, Reply[]>>, rpcReply: Reply = { data: 'ok', error: null }) {
  const calls: string[] = []
  const rpc = vi.fn(async (fn: string, args: Record<string, unknown>) => {
    calls.push(`rpc:${fn}:${JSON.stringify(args)}`)
    return rpcReply
  })
  const db: ProposalsDb = {
    rpc,
    from(table) {
      const q = (op: string): Query => {
        calls.push(`${table}.${op}`)
        const query: Query = {
          select: (c) => { calls.push(`select(${c.split(',')[0]})`); return query },
          eq: (c, v) => { calls.push(`eq(${c},${v})`); return query },
          in: (c, v) => { calls.push(`in(${c},${v.join('|')})`); return query },
          order: (c) => { calls.push(`order(${c})`); return query },
          limit: (n) => { calls.push(`limit(${n})`); return query },
          then: (ok, bad) => Promise.resolve(replies[table]?.shift() ?? { data: [], error: null }).then(ok, bad),
        }
        return query
      }
      return {
        select: (c: string) => q(`select(${c.split(',')[0]})`),
        insert: () => q('insert'),
        update: (r: Record<string, unknown>) => q(`update(${Object.keys(r).join('|')})`),
      }
    },
  }
  return { db, calls, rpc }
}

const row = (over: Record<string, unknown> = {}) => ({
  id: ID, slug: 'p1', tenant_slug: 'acme-demo', status: 'sent', revision: 2, scope: { objective: 'From 5 days to 2' }, presentation: {},
  valid_until: '2027-01-10', sent_at: '2027-01-01T00:00:00Z', accepted_name: null, accepted_role: null, accepted_at: null,
  sow_url: null, first_viewed_at: null, first_invoice_ref: null, created_at: '2027-01-01T00:00:00Z', updated_at: '2027-01-02T00:00:00Z', ...over,
})

describe('client reads', () => {
  it('refuses below aal2 without touching the database', async () => {
    const { db, calls } = fakeDb({})
    const r = await loadClientProposal(AAL1, db, NOW)
    expect(r).toMatchObject({ ok: false, code: 'verify_second_factor' })
    expect(calls).toEqual([])
  })
  it('scopes to the session tenant and sent or accepted only', async () => {
    const { db, calls } = fakeDb({ portal_proposals: [{ data: [row()], error: null }] })
    const r = await loadClientProposal(OWNER, db, NOW)
    expect(r).toMatchObject({ ok: true, proposal: { id: ID, revision: 2, expired: false } })
    expect(calls).toContain('eq(tenant_slug,acme-demo)')
    expect(calls).toContain('in(status,sent|accepted)')
  })
  it('shows the most recently sent proposal, not the most recently touched one', async () => {
    // Codex discovery 09/12/2026: recording a SOW on an older accepted proposal moves its updated_at; ordering by that
    // hid a newer proposal the client still had to read and accept.
    const { db, calls } = fakeDb({ portal_proposals: [{ data: [row()], error: null }] })
    await loadClientProposal(OWNER, db, NOW)
    expect(calls).toContain('order(sent_at)')
    expect(calls).not.toContain('order(updated_at)')
  })
  it('a failed read is an error, never "no proposal"', async () => {
    const { db } = fakeDb({ portal_proposals: [{ data: null, error: { message: 'boom' } }] })
    expect(await loadClientProposal(OWNER, db, NOW)).toMatchObject({ ok: false, code: 'failed' })
  })
  it('a missing table says proposals are not switched on, as an error', async () => {
    const { db } = fakeDb({ portal_proposals: [{ data: null, error: { message: 'relation does not exist', code: '42P01' } }] })
    expect(await loadClientProposal(OWNER, db, NOW)).toMatchObject({ ok: false, message: 'Proposals are not switched on yet.' })
  })
  it('works out expiry on the server with the Brisbane date', async () => {
    const { db } = fakeDb({ portal_proposals: [{ data: [row({ valid_until: '2027-01-04' })], error: null }] })
    expect(await loadClientProposal(OWNER, db, NOW)).toMatchObject({ ok: true, proposal: { expired: true } })
  })
  it('drops a row in a status the client should never see', async () => {
    const { db } = fakeDb({ portal_proposals: [{ data: [row({ status: 'draft' })], error: null }] })
    expect(await loadClientProposal(OWNER, db, NOW)).toEqual({ ok: true, proposal: null })
  })
})

describe('client accepts', () => {
  const input = { proposalId: ID, revision: 2, name: '  Alex   Demo ', role: 'Director', confirmed: true }
  it('sends the trimmed name and the revision the page showed', async () => {
    const { db, rpc } = fakeDb({})
    expect(await acceptProposal(OWNER, db, input)).toEqual({ ok: true, acceptedName: 'Alex Demo' })
    expect(rpc).toHaveBeenCalledWith('portal_accept_proposal', { p_proposal_id: ID, p_revision: 2, p_name: 'Alex Demo', p_role: 'Director' })
  })
  it.each([
    ['not confirmed', { confirmed: false }], ['short name', { name: 'A' }], ['blank role', { role: '  ' }],
    ['bad id', { proposalId: 'x' }], ['bad revision', { revision: 0 }],
  ])('refuses %s without calling the database', async (_l, over) => {
    const { db, rpc } = fakeDb({})
    expect(await acceptProposal(OWNER, db, { ...input, ...over })).toMatchObject({ ok: false })
    expect(rpc).not.toHaveBeenCalled()
  })
  it.each([
    ['changed', /updated after you opened it/], ['expired', /valid-until/], ['already_accepted', /already accepted/], ['surprise', /could not record/],
  ])('explains the database answer %s', async (code, msg) => {
    const { db } = fakeDb({}, { data: code, error: null })
    expect(await acceptProposal(OWNER, db, input)).toMatchObject({ ok: false, message: expect.stringMatching(msg) })
  })
  it('a database error is a failure, never an acceptance', async () => {
    const { db } = fakeDb({}, { data: null, error: { message: 'boom' } })
    expect(await acceptProposal(OWNER, db, input)).toMatchObject({ ok: false, code: 'failed' })
  })
})

describe('founder', () => {
  it('scopes the list and one proposal to the founder', async () => {
    const { db, calls } = fakeDb({ portal_proposals: [{ data: [row()], error: null }, { data: [row()], error: null }] })
    await listFounderProposals(db, FOUNDER, NOW)
    await getFounderProposal(db, FOUNDER, ID, NOW)
    expect(calls.filter((c) => c === `eq(founder_id,${FOUNDER})`)).toHaveLength(2)
  })
  it('refuses a client with no member and no invite', async () => {
    const { db, calls } = fakeDb({ portal_tenant_members: [{ data: [], error: null }], portal_invite_codes: [{ data: [], error: null }] })
    expect(await createProposal(db, FOUNDER, { tenantSlug: 'acme-typo', slug: 'p1' })).toMatchObject({ ok: false, code: 'not_found' })
    expect(calls.some((c) => c.startsWith('portal_proposals.insert'))).toBe(false)
  })
  it('creates a draft for a client with an invite', async () => {
    const { db } = fakeDb({
      portal_tenant_members: [{ data: [], error: null }], portal_invite_codes: [{ data: [{ tenant_slug: 'acme' }], error: null }],
      portal_proposals: [{ data: [{ id: ID }], error: null }],
    })
    expect(await createProposal(db, FOUNDER, { tenantSlug: 'acme', slug: 'p1' })).toEqual({ ok: true, id: ID })
  })
  it('a check that cannot read the tenant list creates nothing', async () => {
    const { db } = fakeDb({ portal_tenant_members: [{ data: null, error: { message: 'boom' } }] })
    expect(await createProposal(db, FOUNDER, { tenantSlug: 'acme', slug: 'p1' })).toMatchObject({ ok: false, code: 'failed' })
  })
  it('saves drafts only, scoped to the founder, and reports a row that moved on', async () => {
    const { db, calls } = fakeDb({ portal_proposals: [{ data: [], error: null }] })
    const r = await saveDraft(db, FOUNDER, ID, { scope: {}, presentation: {}, validUntil: '2027-02-01' })
    expect(r).toMatchObject({ ok: false, code: 'not_allowed' })
    expect(calls).toEqual(expect.arrayContaining([`eq(founder_id,${FOUNDER})`, `eq(id,${ID})`, 'in(status,draft)']))
  })
  it('will not send an unready draft', async () => {
    const { db, calls } = fakeDb({ portal_proposals: [{ data: [row({ status: 'draft', scope: { objective: 'Improve it' } })], error: null }] })
    const r = await sendProposal(db, FOUNDER, ID, NOW)
    expect(r).toMatchObject({ ok: false, code: 'invalid', problems: expect.arrayContaining([expect.stringMatching(/"Improve"/)]) })
    expect(calls.some((c) => c.startsWith('portal_proposals.update'))).toBe(false)
  })
  it('sends only the draft it checked: a save in between makes the send miss, and nothing is sent', async () => {
    const ready = fieldsToDocuments({
      projectName: 'P', objective: 'Cut turnaround from 5 days to 2',
      baselineMeasure: 'median days', baselineMethod: 'CRM timestamps', baselineTakenOn: '2026-12-20',
      inScope: 'Intake', deliverables: 'Form | submit a test', assumptions: 'Price list is current',
      testSet: '40 enquiries', passMark: '36 of 40', mustPass: 'No quote without approval', signOffName: 'Sam', signOffRole: 'Owner',
      dependencies: 'Inbox access | Client IT | 2027-01-05', risks: 'Old records | use complete ones', milestones: 'M1 | 2027-01-01 | x',
      handoverName: 'Kim', handoverRole: 'Office manager', clientContactName: 'Sam', uniteContactName: 'Lee', reportingCadence: 'Fridays',
      privacyData: 'Names', privacyHandling: 'Stored in Australia', supportPeriod: '30 days', supportCovers: 'fixes',
      brandAssets: 'Logo', consent: 'Written', title: 'T', amountAud: '18500',
    })
    const draft = row({ status: 'draft', scope: ready.scope, presentation: ready.presentation, updated_at: '2027-01-04T01:02:03.456789+00:00' })
    // the read finds the checked draft; the conditional update matches no row, as when another save landed first
    const { db, calls } = fakeDb({ portal_proposals: [{ data: [draft], error: null }, { data: [], error: null }] })
    const r = await sendProposal(db, FOUNDER, ID, NOW)
    expect(r).toMatchObject({ ok: false, code: 'not_allowed' })
    expect(calls).toContain('eq(updated_at,2027-01-04T01:02:03.456789+00:00)')
    expect(calls).toContain('portal_proposals.update(status|updated_at)')
  })
  it('records the SOW only as an https link, on an accepted proposal', async () => {
    const { db, calls } = fakeDb({ portal_proposals: [{ data: [{ id: ID }], error: null }] })
    expect(await recordSow(db, FOUNDER, ID, 'http://x.example/sow')).toMatchObject({ ok: false, code: 'invalid' })
    expect(await recordSow(db, FOUNDER, ID, 'https://x.example/sow')).toEqual({ ok: true })
    expect(calls).toContain('in(status,accepted)')
  })
  it('turns the database guard refusal into a plain message', async () => {
    const { db } = fakeDb({ portal_proposals: [{ data: null, error: { message: 'portal_proposal_locked_column' } }] })
    expect(await recordSow(db, FOUNDER, ID, 'https://x.example/sow')).toMatchObject({ ok: false, message: expect.stringMatching(/can no longer be changed/) })
  })
})
