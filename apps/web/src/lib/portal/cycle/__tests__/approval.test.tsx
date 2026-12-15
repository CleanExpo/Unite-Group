import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
const mocks = vi.hoisted(() => ({ getUser: vi.fn(), createServiceClient: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({ getUser: mocks.getUser }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: mocks.createServiceClient }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw Error('Not found')
  },
}))
import { CycleScreen } from '@/app/(founder)/founder/client-cycle/CycleScreen'
import { calendar, project, type Cycle } from '../cycle'
import { ClientCycleLedger, type GoalInput } from '../ledger'
import { record } from '../pilot'

const client = {
  id: 'a',
  legalEntity: 'Example Shop',
  authorisedApprovers: ['Avery'],
  agreementVersion: '1',
  monthlyFeeCents: 40000,
  engineeringCapacity: 3,
}
const goal: GoalInput = {
  id: 'g',
  clientId: 'a',
  month: '2026-12',
  businessResult: 'Buyers can reserve a notebook',
  decisionMaker: 'Avery',
  staffTester: 'Taylor',
  acceptanceChecks: ['Reserve one'],
  privateCostEstimateCents: 2000,
  spentCents: 0,
  committedCents: 0,
  expectedToFinishCents: 2000,
  clientNeeds: 'Samples',
  releaseRoute: 'Test',
  outOfScope: ['Shipping'],
  engineer: 'Sky',
}
const costs = (committedCents: number, expectedToFinishCents = 2000) => ({
  spentCents: 0,
  committedCents,
  expectedToFinishCents,
})
beforeEach(() => {
  vi.stubEnv('FOUNDER_USER_ID', 'owner')
  vi.stubEnv('FOUNDER_ALLOWED_USER_IDS', 'owner')
  vi.stubEnv('VERCEL_GIT_COMMIT_REF', 'feat/uni-4015-monthly-evidence')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://jhqjxomxlvvmjslgzqhd.supabase.co')
  vi.stubEnv('VERCEL_ENV', 'preview')
  mocks.getUser.mockResolvedValue({ id: 'owner' })
})
afterEach(() => vi.unstubAllEnvs())

describe('ledger approval', () => {
  const start = (extra: Partial<GoalInput> = {}) => {
    const l = new ClientCycleLedger([client])
    l.addGoal({ ...goal, ...extra }, 'owner')
    return l
  }
  const committed = (l: ClientCycleLedger) => l.snapshot('a', goal.month).privateBudgetCents.committed

  it('refuses a smaller amount than the approved one, even well below 80%', () => {
    const l = start()
    l.approveCost(l.quoteCosts('g', costs(5000)), 'owner')
    expect(() => l.updateCosts('g', 'owner', costs(4999))).toThrow(/approval/)
    expect(committed(l)).toBe(0)
    l.updateCosts('g', 'owner', costs(5000))
    expect(committed(l)).toBe(5000)
  })
  it('requires approval to create a goal that already carries a commitment', () => {
    const l = start()
    const next = { ...goal, id: 'n', engineer: 'Dev', ...costs(1, 0) }
    expect(() => l.addGoal(next, 'owner')).toThrow(/approval/)
    l.approveCost(l.quoteGoal(next), 'owner')
    l.addGoal(next, 'owner')
    expect(committed(l)).toBe(1)
  })
  const accessor = <T extends object>(base: T, key: string, get: () => unknown): T =>
    Object.defineProperty({ ...base }, key, { enumerable: true, get })
  const hidden = <T extends object>(base: T, key: string, value: unknown): T =>
    Object.defineProperty({ ...base }, key, { enumerable: false, value })

  it('refuses any input that is not plain data, so nothing can change between reads', () => {
    class Prototype {
      spentCents = 0
      expectedToFinishCents = 2000
      get committedCents() {
        return 1
      }
    }
    const l = start()
    const next = { ...goal, id: 'n', engineer: 'Dev' }
    const bad = [
      new Prototype(),
      accessor(costs(1), 'committedCents', () => 1),
      hidden(costs(1), 'committedCents', 1),
    ]
    for (const value of bad) {
      expect(() => l.quoteCosts('g', value)).toThrow(/Invalid/)
      expect(() => l.updateCosts('g', 'owner', value)).toThrow(/Invalid/)
    }
    for (const value of [
      accessor(next, 'committedCents', () => 1),
      hidden(next, 'list', 'disputedWork'),
      { ...next, acceptanceChecks: new Array<string>(1) },
      { ...next, outOfScope: new Array<string>(1) },
      { ...next, month: ['2026-12'] as unknown as string },
    ]) {
      expect(() => l.quoteGoal(value)).toThrow(/Invalid/)
      expect(() => l.addGoal(value, 'owner')).toThrow(/Invalid/)
    }
    expect(() => l.addClient(hidden({ ...client, id: 'b' }, 'costCeilingCents', 1000))).toThrow(
      /Invalid/,
    )
    expect(() => l.addClient({ ...client, id: 'b', authorisedApprovers: new Array(1) })).toThrow(
      /Invalid/,
    )
    expect(() => l.approveCost(hidden(l.quoteCosts('g', costs(1)), 'total', 1), 'owner')).toThrow(
      /Invalid/,
    )
  })
  it.each(['updateCosts', 'quoteCosts'])(
    'retires an open ledger for good once %s sees that the founder changed',
    (method) => {
      const l = start()
      l.approveCost(l.quoteCosts('g', costs(6000)), 'owner')
      vi.stubEnv('FOUNDER_USER_ID', 'new')
      if (method === 'quoteCosts') expect(() => l.quoteCosts('g', costs(6000))).toThrow()
      else {
        expect(() => l.updateCosts('g', 'owner', costs(6000))).toThrow()
        expect(() => l.updateCosts('g', 'new', costs(6000))).toThrow()
      }
      vi.stubEnv('FOUNDER_USER_ID', 'owner')
      expect(() => l.updateCosts('g', 'owner', costs(6000))).toThrow()
      expect(() => l.quoteCosts('g', costs(6000))).toThrow()
      expect(committed(l)).toBe(0)
    },
  )
  it('clears an approval after any other change to the ledger', () => {
    const accepted = {
      approver: 'Avery',
      decision: 'accept' as const,
      agreementVersion: '1',
      evidence: 'Yes',
    }
    const l = start()
    l.addGoal({ ...goal, id: 'h', engineer: 'Dev', expectedToFinishCents: 1000 }, 'owner')
    const changes: (() => void)[] = [
      () => l.addClient({ ...client, id: 'b' }),
      () => l.transitionGoal('h', 'built', 'x'),
      () => l.transitionGoal('h', 'tested', 'x'),
      () => l.transitionGoal('h', 'staffApproved', 'x', 'Taylor'),
      () => l.transitionGoal('h', 'released', 'x'),
      () => l.transitionGoal('h', 'checkedLive', 'x'),
      () => l.requestClientReview('h'),
      () => l.acceptGoal('h', accepted),
      () => l.updateCosts('h', 'owner', costs(0, 500)),
    ]
    for (const change of changes) {
      l.approveCost(l.quoteCosts('g', costs(1)), 'owner')
      const unused = l.quoteCosts('g', costs(2))
      change()
      expect(() => l.updateCosts('g', 'owner', costs(1))).toThrow(/approval/)
      expect(() => l.approveCost(unused, 'owner')).toThrow(/Stale/)
    }
    expect(committed(l)).toBe(0)
  })
  it('keeps work disputed until the client accepts it', () => {
    const l = start({ list: 'disputedWork' })
    const refused = () => expect(() => l.quoteCosts('g', costs(1))).toThrow(/refused/)
    l.transitionGoal('g', 'built', 'x')
    l.transitionGoal('g', 'tested', 'x')
    l.transitionGoal('g', 'staffApproved', 'x', 'Taylor')
    refused()
    expect(l.snapshot('a', goal.month).queues.disputedWork).toHaveLength(1)
    l.transitionGoal('g', 'released', 'x')
    l.transitionGoal('g', 'checkedLive', 'x')
    const answer = (decision: 'accept' | 'request_changes') => ({
      approver: 'Avery',
      decision,
      agreementVersion: '1',
      evidence: 'Noted',
    })
    l.requestClientReview('g')
    l.acceptGoal('g', answer('request_changes'))
    refused()
    l.requestClientReview('g')
    let reads = 0
    const moving = accessor(answer('accept'), 'decision', () =>
      ++reads < 3 ? 'accept' : 'request_changes',
    )
    expect(() => l.acceptGoal('g', moving)).toThrow(/Invalid/)
    const failing = accessor(answer('accept'), 'evidence', () => {
      if (++reads > 4) throw Error('lost')
      return 'yes'
    })
    expect(() => l.acceptGoal('g', failing)).toThrow()
    refused()
    l.acceptGoal('g', answer('accept'))
    expect(l.quoteCosts('g', costs(1)).total).toBe(2001)
  })
  it('refuses month totals that are too large to add exactly', () => {
    const l = start()
    l.addGoal({ ...goal, id: 'h', engineer: 'Dev' }, 'owner')
    expect(() => l.updateCosts('g', 'owner', costs(0, Number.MAX_SAFE_INTEGER))).toThrow(/Invalid/)
    expect(l.snapshot('a', goal.month).privateBudgetCents.expected).toBe(4000)
  })
  it('refuses negative amounts when the quote is made', () => {
    const l = start()
    expect(() => l.quoteCosts('g', costs(3000, -1))).toThrow(/Invalid/)
    expect(() => l.quoteGoal({ ...goal, id: 'n', ...costs(3000, -1) })).toThrow(/Invalid/)
  })
  it('refuses new commitments on disputed work but still records its forecast', () => {
    const l = start({ list: 'disputedWork' })
    expect(() => l.quoteCosts('g', costs(1))).toThrow(/refused/)
    expect(() => l.updateCosts('g', 'owner', costs(1))).toThrow(/refused/)
    l.updateCosts('g', 'owner', costs(0, 2500))
    expect(l.snapshot('a', goal.month).privateBudgetCents.expected).toBe(2500)
  })
})

function cycleFor(extra: Partial<GoalInput> = {}): Cycle {
  return {
    clientId: 'a',
    month: goal.month,
    internalTitles: [],
    decisions: [],
    runs: calendar(goal.month),
    events: [
      { method: 'addClient', args: [structuredClone(client)] },
      { method: 'addGoal', args: [structuredClone({ ...goal, ...extra }), 'Phill McGurk'] },
    ],
  }
}
async function send(payload: Cycle, revision: number, fields: [string, string][]) {
  const saved: { payload?: Cycle } = {}
  const query = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    update: vi.fn((row: { payload: Cycle }) => {
      saved.payload = JSON.parse(JSON.stringify(row.payload))
      return query
    }),
    single: vi
      .fn()
      .mockResolvedValueOnce({ data: { revision, payload: structuredClone(payload) } })
      .mockResolvedValueOnce({ data: { revision: revision + 1 } }),
  }
  mocks.createServiceClient.mockReturnValue({ from: () => query })
  const form = new FormData()
  form.append('revision', String(revision))
  for (const [k, v] of fields) form.append(k, v)
  await record(form)
  if (!saved.payload) throw Error('Nothing saved')
  return saved.payload
}
const preview = (cycle: Cycle, id = 'g') =>
  send(cycle, 7, [
    ['goal', id],
    ['amount', '60'],
    ['action', 'cost-preview'],
  ])
/** The hidden fields of the confirmation form, exactly as the founder's browser would send them. */
function confirmation(cycle: Cycle, revision = 8): [string, string][] {
  const html = renderToStaticMarkup(
    <CycleScreen cycle={cycle} revision={revision} submit={async () => {}} />,
  )
  const form = html.split('<form').find((x) => x.includes('value="cost-confirm"'))
  if (!form) throw Error('No confirmation shown')
  const fields = [...form.matchAll(/<input type="hidden" name="([^"]+)" value="([^"]*)"/g)]
    .map((m): [string, string] => [m[1], m[2]])
    .filter(([name]) => name !== 'revision')
  return [...fields, ['action', 'cost-confirm']]
}

describe('founder confirmation', () => {
  it('confirms the request shown on the screen', async () => {
    const pending = await preview(cycleFor())
    const saved = await send(pending, 8, confirmation(pending))
    expect(project(saved).privateBudgetCents.committed).toBe(6000)
  })
  it.each(['cost-confirm', 'cost-cancel'])(
    'refuses %s from a form shown for different work at the same revision and amount',
    async (action) => {
      const shown = await preview(cycleFor())
      const replaced = await preview(cycleFor({ businessResult: 'Buyers can return a notebook' }))
      const fields = confirmation(shown).map(([k, v]): [string, string] => [
        k,
        k === 'action' ? action : v,
      ])
      await expect(send(replaced, 8, fields)).rejects.toThrow('Stale')
    },
  )
  it('refuses a form that does not say which request it confirms', async () => {
    const pending = await preview(cycleFor())
    await expect(
      send(pending, 8, [
        ['goal', 'g'],
        ['extra', '6000'],
        ['action', 'cost-confirm'],
      ]),
    ).rejects.toThrow()
  })
  it('never treats a missing goal as the goal called null', async () => {
    const cycle = cycleFor({ id: 'null' })
    await expect(
      send(cycle, 7, [
        ['amount', '60'],
        ['action', 'cost-preview'],
      ]),
    ).rejects.toThrow()
  })
  it('refuses repeated values instead of picking one by position', async () => {
    const pending = await preview(cycleFor())
    const good = confirmation(pending)
    for (const [name] of good)
      await expect(send(pending, 8, [...good, [name, 'other']])).rejects.toThrow()
    await expect(send(pending, 8, [...good, ['revision', '9']])).rejects.toThrow()
    await expect(
      send(cycleFor(), 7, [
        ['goal', 'g'],
        ['amount', '60'],
        ['amount', '10'],
        ['action', 'cost-preview'],
      ]),
    ).rejects.toThrow()
  })
  it('shows the original result and goal id even when client wording is unavailable', async () => {
    const pending = await preview(cycleFor({ businessResult: 'Fix API' }))
    const html = renderToStaticMarkup(
      <CycleScreen cycle={pending} revision={8} submit={async () => {}} />,
    )
    const form = html.split('<form').find((x) => x.includes('value="cost-confirm"'))
    expect(form).toContain('Fix API')
    expect(form).toContain('Goal g')
  })
})
