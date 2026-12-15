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
  it('binds approval to amounts supplied by prototype getters', () => {
    class Costs {
      #n: number
      constructor(n: number) {
        this.#n = n
      }
      get spentCents() {
        return 0
      }
      get committedCents() {
        return this.#n
      }
      get expectedToFinishCents() {
        return 8000 - this.#n
      }
    }
    const l = start()
    l.approveCost(l.quoteCosts('g', new Costs(6000)), 'owner')
    expect(() => l.updateCosts('g', 'owner', new Costs(7000))).toThrow(/approval/)
    expect(committed(l)).toBe(0)
  })
  it('reads each amount once, so a later read cannot change what is stored', () => {
    const l = start()
    let reads = 0
    const moving = {
      spentCents: 0,
      expectedToFinishCents: 2000,
      get committedCents() {
        return ++reads === 1 ? 1 : 8000
      },
    }
    l.approveCost(l.quoteCosts('g', costs(1)), 'owner')
    l.updateCosts('g', 'owner', moving)
    expect(reads).toBe(1)
    expect(committed(l)).toBe(1)
    let goalReads = 0
    const movingGoal = {
      ...goal,
      id: 'n',
      engineer: 'Dev',
      expectedToFinishCents: 1,
    }
    Object.defineProperty(movingGoal, 'committedCents', {
      enumerable: true,
      get: () => (++goalReads === 1 ? 0 : 7000),
    })
    l.addGoal(movingGoal, 'owner')
    expect(goalReads).toBe(1)
    expect(committed(l)).toBe(1)
  })
  it('refuses the previous founder after the configured founder changes', () => {
    const l = start()
    l.approveCost(l.quoteCosts('g', costs(6000)), 'owner')
    vi.stubEnv('FOUNDER_USER_ID', 'new')
    expect(() => l.updateCosts('g', 'owner', costs(6000))).toThrow()
    expect(() => l.updateCosts('g', 'new', costs(6000))).toThrow()
    vi.stubEnv('FOUNDER_USER_ID', 'owner')
    expect(() => l.updateCosts('g', 'owner', costs(6000))).toThrow(/approval/)
    expect(committed(l)).toBe(0)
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
