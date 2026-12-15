import { recommend } from '../recommend'
import { describe, it, expect, vi } from 'vitest'
import {
  carry,
  calendar,
  decide,
  draft,
  project,
  proposal,
  review,
  tick,
  type Cycle,
} from '../cycle'

import { ClientCycleLedger, type GoalInput } from '../ledger'
import { afterEach, beforeEach } from 'vitest'

const client = {
  id: 'one',
  legalEntity: 'Example Shop',
  authorisedApprovers: ['Avery'],
  agreementVersion: 'v1',
  monthlyFeeCents: 10000,
  engineeringCapacity: 3,
}
const goal: GoalInput = {
  id: 'order',
  clientId: 'one',
  month: '2026-11',
  businessResult: 'Shoppers can reserve an item for collection',
  decisionMaker: 'Avery',
  staffTester: 'Casey',
  acceptanceChecks: ['A reservation appears'],
  privateCostEstimateCents: 2000,
  spentCents: 700,
  committedCents: 300,
  expectedToFinishCents: 1000,
  clientNeeds: 'Sample catalogue',
  releaseRoute: 'Test',
  outOfScope: ['Delivery'],
  engineer: 'Sky',
}
beforeEach(() => {
  vi.stubEnv('FOUNDER_USER_ID', 'invented-founder')
})
afterEach(() => vi.unstubAllEnvs())
it('accepts a historical name only for replay, never for new approvals', () => {
  const l = new ClientCycleLedger([client])
  expect(() => l.approveCost(l.quoteGoal(goal), 'Phill McGurk')).toThrow()
  expect(() => l.addGoal(goal, 'Phill McGurk')).toThrow()
  expect(project(sample()).goals).toHaveLength(1)
  const c = sample()
  c.events.push({
    method: 'updateCosts',
    args: [
      goal.id,
      'unknown',
      { spentCents: 700, committedCents: 300, expectedToFinishCents: 1000 },
    ],
  })
  expect(() => project(c)).toThrow()
})
describe('private commitment decisions', () => {
  const actor = 'invented-founder'
  const below = { ...goal, expectedToFinishCents: 999 }
  const costs = (committedCents: number, expectedToFinishCents = 999) => ({
    spentCents: 700,
    committedCents,
    expectedToFinishCents,
  })
  it('refuses the first commitment at 80% and never accepts at the ceiling', () => {
    const l = new ClientCycleLedger([client])
    expect(() => l.addGoal(goal, actor)).toThrow(/approval/)
    expect(l.snapshot('one', goal.month).goals).toHaveLength(0)
    const request = l.quoteGoal(goal)
    expect(request.total).toBe(2000)
    expect(() => l.approveCost(request, 'Casey')).toThrow()
    l.approveCost(request, actor)
    expect(() => l.addGoal({ ...goal, businessResult: 'Other work' }, actor)).toThrow(/approval/)
    expect(() => l.addGoal({ ...goal, committedCents: 800 }, actor)).toThrow(/ceiling/)
    l.addGoal(goal, actor)
    expect(l.costHistory()).toHaveLength(1)
  })
  it('blocks an increase of one cent, stale approval and replay', () => {
    const l = new ClientCycleLedger([client])
    l.approveCost(l.quoteGoal(below), actor)
    l.addGoal(below, actor)
    expect(() => l.updateCosts(goal.id, actor, costs(301))).toThrow(/approval/)
    const request = l.quoteCosts(goal.id, costs(301))
    l.approveCost(request, actor)
    expect(() => l.updateCosts(goal.id, actor, costs(302))).toThrow(/approval/)
    l.updateCosts(goal.id, actor, costs(301))
    expect(() => l.approveCost(request, actor)).toThrow(/stale/i)
    expect(() => l.updateCosts(goal.id, actor, costs(302))).toThrow(/approval/)
  })
  it('records the overrun and prevents hiding it by simultaneously cutting the forecast', () => {
    const l = new ClientCycleLedger([client])
    l.approveCost(l.quoteGoal(below), actor)
    l.addGoal(below, actor)
    expect(l.updateCosts(goal.id, actor, costs(300, 1600)).warning).toMatch(/defer/)
    expect(l.snapshot('one', goal.month).privateBudgetCents.expected).toBe(1600)
    expect(() => l.updateCosts(goal.id, actor, costs(301, 0))).toThrow(/ceiling/)
    expect(() => l.updateCosts(goal.id, actor, costs(801))).toThrow(/ceiling/)
  })

  it('does not transfer authority between clients, changed amounts or a restarted ledger', () => {
    const clients = [client, { ...client, id: 'two' }]
    const l = new ClientCycleLedger(clients)
    const request = l.quoteGoal(goal)
    expect(() => l.approveCost({ ...request, total: 1999 }, actor)).toThrow()
    expect(() => new ClientCycleLedger(clients).approveCost(request, actor)).toThrow()
    l.approveCost(request, actor)
    expect(() => l.addGoal({ ...goal, clientId: 'two' }, actor)).toThrow(/approval/)
    expect(() => l.addGoal({ ...goal, month: '2026-12' }, actor)).toThrow(/approval/)
    l.addGoal(goal, actor)
  })
  it('counts all goals, and treats a switch from expected to committed as new work', () => {
    const l = new ClientCycleLedger([client])
    l.approveCost(l.quoteGoal(below), actor)
    l.addGoal(below, actor)
    const extra = {
      ...goal,
      id: 'next',
      engineer: 'Someone else',
      spentCents: 0,
      committedCents: 1,
      expectedToFinishCents: 0,
    }
    expect(() => l.addGoal(extra, actor)).toThrow(/approval/)
    l.approveCost(l.quoteGoal(extra), actor)
    l.addGoal(extra, actor)
    expect(() => l.updateCosts(goal.id, actor, costs(301, 998))).toThrow(/approval/)
  })
})

function sample(): Cycle {
  return {
    clientId: 'one',
    month: goal.month,
    internalTitles: ['Fix checkout retry queue'],
    events: [
      { method: 'addClient', args: [client] },
      { method: 'addGoal', args: [goal, 'Phill McGurk'] },
    ],
    runs: calendar(goal.month),
    decisions: [],
  }
}
function approve(c: Cycle) {
  const p = proposal(c, project(c).goals[0])
  decide(c, 'owner', p.target, p.hash, 'approve')
}
describe('private cycle', () => {
  it('warns on 80%, refuses at and over 100%, records actuals and protects other clients', () => {
    const l = new ClientCycleLedger([client, { ...client, id: 'two' }])
    l.approveCost(l.quoteGoal(goal), 'invented-founder')
    expect(l.addGoal(goal, 'invented-founder').warning).toContain('80%')
    for (const amount of [500, 501])
      expect(() =>
        l.addGoal(
          {
            ...goal,
            id: 'over',
            engineer: 'Dev',
            spentCents: 0,
            committedCents: 0,
            expectedToFinishCents: amount,
          },
          'invented-founder',
        ),
      ).toThrow(/ceiling/)
    expect(() =>
      l.addGoal({ ...goal, id: 'busy', clientId: 'two', engineer: ' SKY ' }, 'invented-founder'),
    ).toThrow(/active outcome/)
    l.updateCosts(goal.id, 'invented-founder', {
      spentCents: 2700,
      committedCents: 0,
      expectedToFinishCents: 0,
    })
    expect(l.snapshot('one', goal.month).privateBudgetCents.spent).toBe(2700)
  })
  it('requires the named tester, distinguishes silence, disputes and acceptance from release', () => {
    const l = new ClientCycleLedger([client])
    l.approveCost(l.quoteGoal(goal), 'invented-founder')
    l.addGoal(goal, 'invented-founder')
    for (const stage of ['built', 'tested'] as const) l.transitionGoal(goal.id, stage, 'check')
    expect(() => l.transitionGoal(goal.id, 'staffApproved', 'check', 'unknown')).toThrow()
    l.transitionGoal(goal.id, 'staffApproved', 'check', 'Casey')
    expect(l.snapshot('one', goal.month).queues.awaitingRelease).toHaveLength(1)
    for (const stage of ['released', 'checkedLive'] as const)
      l.transitionGoal(goal.id, stage, 'simulated')
    l.requestClientReview(goal.id)
    const snap = () => l.snapshot('one', goal.month)
    expect(snap().goals[0].met).toBe(false)
    const verdict = {
      approver: 'Avery',
      agreementVersion: 'v1',
      decision: 'accept' as const,
      evidence: 'sample',
    }
    expect(() => l.acceptGoal(goal.id, { ...verdict, approver: 'other' })).toThrow()
    expect(() => l.acceptGoal(goal.id, { ...verdict, agreementVersion: 'v0' })).toThrow()
    l.acceptGoal(goal.id, { ...verdict, decision: 'request_changes' })
    expect(snap().queues.disputedWork).toHaveLength(1)
    l.requestClientReview(goal.id)
    l.acceptGoal(goal.id, verdict)
    expect(snap().queues.disputedWork).toHaveLength(0)
    expect(snap().goals[0].decisions).toHaveLength(2)
  })
  it.each([
    'Fix checkout retry queue',
    'Fix CHECKOUT - retry queue',
    'UNI-9876',
    'Checkout retry queue works for shoppers',
    'Customers use XYZ9876',
    'Customers see retry queue',
    'uni 9876',
    'ABC 456',
    'ABC-123',
    'Allow 2 hours',
    'Margin 2',
    'Pay 12 hours',
    'Add 50 AUD',
    'Increase margin',
    'Track costs',
    'Allow 6hrs',
  ])('rejects %s', (result) => {
    const c = sample()
    expect(() => proposal(c, { ...project(c).goals[0], result })).toThrow()
  })
  it('requires sentence approval and rejects stale or replayed decisions', () => {
    const c = sample()
    expect(() => draft(c, 'mid')).toThrow()
    const p = proposal(c, project(c).goals[0])
    decide(c, 'owner', p.target, p.hash, 'clarify')
    expect(c.decisions[0].sentence).toBeUndefined()
    expect(() => draft(c, 'end')).toThrow()
    approve(c)
    for (const k of ['mid', 'end'] as const) {
      const r = review(c, k)
      expect(JSON.stringify(r.pack)).not.toMatch(/hour|margin|cost|fee|ticket|Sky|Avery/i)
      expect(() => decide(c, 'owner', r.target, 'changed', 'approve')).toThrow()
      decide(c, 'owner', r.target, r.hash, 'approve')
      expect(() => decide(c, 'owner', r.target, r.hash, 'approve')).toThrow()
    }
    const event = c.events[1]
    if (event.method === 'addGoal')
      event.args[0] = {
        ...goal,
        businessResult: 'Customers can choose collection dates',
      }
    expect(() => draft(c, 'mid')).toThrow()
  })
  it('recovers missing runs from persisted calendar and keeps failed jobs visible', () => {
    const c = sample()
    tick(c, c.runs[0].start)
    expect(c.runs[0].status).toBe('failed')
    const restored: Cycle = JSON.parse(JSON.stringify(c))
    tick(restored, restored.runs[1].due)
    expect(restored.runs.map((r) => r.status)).toEqual(['failed', 'missing'])
    const ok = sample()
    approve(ok)
    tick(ok, ok.runs[0].start)
    expect(ok.runs[0].draft?.lines).toHaveLength(1)
  })
  // Outbound refusal tests exercise the real SQL gate in scripts/client-cycle/assertions.sql.
  it('records approval without calling any network transport', () => {
    const send = vi.fn()
    vi.stubGlobal('fetch', send)
    try {
      const c = sample()
      approve(c)
      const r = review(c, 'mid')
      decide(c, 'owner', r.target, r.hash, 'approve')
      expect(send).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
it('detects absent schedule rows and late completion', () => {
  const c = sample()
  approve(c)
  const mid = c.runs[0]
  c.runs = []
  tick(c, mid.start, () => mid.due)
  expect(c.runs[0].status).toBe('missing')
  expect(c.runs[0].draft).toBeUndefined()
  expect(c.runs[1].status).toBe('expected')
})
it('holds unapproved wording out of the durable preparation and rejects ticket fragments without IDs', () => {
  const c = sample()
  c.internalTitles = ['UNI-25 Fix checkout retry queue']
  expect(() =>
    proposal(c, {
      ...goal,
      ...project(c).goals[0],
      result: 'Fix checkout retry queue',
    }),
  ).toThrow()
  const p = proposal(c, project(c).goals[0])
  decide(c, 'owner', p.target, p.hash, 'clarify')
  expect(c.prepared?.mid).toBeUndefined()
  approve(c)
  expect(c.prepared?.mid?.lines[0]).toContain(p.text)
})

it('restores the mid run before an existing end run without losing its receipt', () => {
  const c = sample()
  const [mid, end] = c.runs
  end.status = 'failed'
  end.notified = 'notice'
  c.runs = [end]
  tick(c, mid.start - 1)
  expect(c.runs).toEqual([mid, end])
  expect(c.runs[1].notified).toBe('notice')
})

it('accepts ordinary customer quantities', () => {
  const c = sample()
  expect(
    proposal(c, {
      ...project(c).goals[0],
      result: 'Customers can order 2 items',
    }).text,
  ).toBe('Customers can order 2 items.')
})
it('keeps carry-forward explicit and invalidates an older mid-month approval even after removal', () => {
  const c = sample(),
    g = project(c).goals[0]
  expect(carry(c, g)).toBeNull()
  approve(c)
  const mid = review(c, 'mid'),
    end = review(c, 'end')
  expect(mid.pack.next).toEqual([])
  decide(c, 'owner', mid.target, mid.hash, 'approve')
  const option = carry(c, g)!
  decide(c, 'owner', option.target, option.hash, 'include')
  expect(c.prepared?.mid?.next).toEqual([proposal(c, g).text])
  expect(() => decide(c, 'owner', option.target, option.hash, 'include')).toThrow()
  decide(c, 'owner', option.target, option.hash, 'remove')
  expect(review(c, 'mid').hash).not.toBe(mid.hash)
  expect(review(c, 'end').hash).toBe(end.hash)
  expect(c.prepared?.mid?.next).toEqual([])
  expect(() => decide(c, 'owner', mid.target, mid.hash, 'include')).toThrow()
})

it('replays a multi-client journal once for one review and enforces shared engineering capacity', () => {
  const c = sample()
  const other = { ...client, id: 'two' }
  const second = { ...goal, id: 'second', clientId: other.id }
  c.events.push(
    { method: 'addClient', args: [other] },
    { method: 'addGoal', args: [second, 'Phill McGurk'] },
  )
  expect(() => project(c)).toThrow(/active outcome/)
  second.engineer = 'Sam'
  c.events.push({
    method: 'addGoal',
    args: [
      {
        ...goal,
        id: 'third',
        engineer: 'Terry',
        spentCents: 1,
        committedCents: 1,
        expectedToFinishCents: 1,
      },
      'Phill McGurk',
    ],
  })
  const snapshot = project(c)
  for (const g of snapshot.goals) {
    const p = proposal(c, g, snapshot)
    decide(c, 'owner', p.target, p.hash, 'approve')
  }
  const spy = vi.spyOn(ClientCycleLedger.prototype, 'snapshot')
  try {
    const pack = review(c, 'end').pack
    expect(spy).toHaveBeenCalledTimes(1)
    expect(pack.lines).toHaveLength(2)
    expect(pack.problems).toEqual([
      'Goal 1 — Work is still outstanding.',
      'Goal 2 — Work is still outstanding.',
    ])
  } finally {
    spy.mockRestore()
  }
})
it('retries failed drafts only within the window and retains the alert receipt', () => {
  const c = sample(),
    now = c.runs[0].start
  tick(c, now)
  c.runs[0].notified = 'receipt'
  approve(c)
  tick(c, now + 1)
  expect(c.runs[0]).toMatchObject({ status: 'ready', notified: 'receipt' })
})

describe('private planning advice', () => {
  it('prioritises the first unverified step and keeps selection separate from approval', () => {
    const c = sample()
    const plan = () => recommend(c, project(c))
    expect(plan().items[0].step).toBe('scope')
    for (const [stage, step] of [
      ['built', 'test'],
      ['tested', 'staff'],
      ['staffApproved', 'release'],
      ['released', 'live'],
      ['checkedLive', 'accept'],
    ] as const) {
      c.events.push({
        method: 'transitionGoal',
        args: [goal.id, stage, 'Recorded check', goal.staffTester],
      })
      expect(plan().items[0].step).toBe(step)
    }
    approve(c)
    const option = carry(c, project(c).goals[0])!
    decide(c, 'owner', option.target, option.hash, 'include')
    expect(plan().items[0].selected).toBe(true)
    expect(project(c).goals[0].met).toBe(false)
    c.events.push(
      { method: 'requestClientReview', args: [goal.id] },
      {
        method: 'acceptGoal',
        args: [
          goal.id,
          {
            approver: 'Avery',
            decision: 'accept',
            agreementVersion: 'v1',
            evidence: 'Written approval',
          },
        ],
      },
    )
    expect(plan().items[0]).toMatchObject({ step: 'measure', selected: false })
  })
  it('keeps a dispute ahead of a new request without changing the journal or approved pack', () => {
    const c = sample()
    c.events.push({
      method: 'addGoal',
      args: [
        {
          ...goal,
          id: 'dispute',
          list: 'disputedWork',
          engineer: 'Pat',
          spentCents: 0,
          committedCents: 0,
          expectedToFinishCents: 1,
        },
        'Phill McGurk',
      ],
    })
    const before = JSON.stringify(c)
    const advice = recommend(c, project(c))
    expect(advice.items.map((i) => i.step)).toEqual(['dispute', 'scope'])
    expect(JSON.stringify(c)).toBe(before)
    expect(advice.items[0].selected).toBe(false)
  })
  it('shows budget pressure at the exact boundaries and never creates work or makes a private note client facing', () => {
    const c = sample()
    approve(c)
    const before = draft(c, 'mid')
    expect(recommend(c, project(c)).budget).toBe('approval')
    c.events.push({
      method: 'updateCosts',
      args: [
        goal.id,
        'Phill McGurk',
        { spentCents: 700, committedCents: 300, expectedToFinishCents: 1500 },
      ],
    })
    expect(recommend(c, project(c)).budget).toBe('stop')
    expect(draft(c, 'mid')).toEqual(before)
    expect(c.decisions).toHaveLength(1)
  })
  it('starts with discovery when no work is agreed and rolls the planning label into January', () => {
    const c = sample()
    c.month = '2026-12'
    expect(recommend(c, project(c))).toMatchObject({
      month: 'January 2027',
      items: [],
      budget: 'within',
    })
  })
})
