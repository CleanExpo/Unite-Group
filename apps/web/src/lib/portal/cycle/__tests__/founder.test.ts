import { afterEach, it, expect, vi } from 'vitest'
const mocks = vi.hoisted(() => ({ getUser: vi.fn(), createServiceClient: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({ getUser: mocks.getUser }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: mocks.createServiceClient }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw Error('Not found')
  },
}))
import { calendar, draft, decide, project, proposal, requestId, type Cycle } from '../cycle'
import { founder, pilotOwner, record } from '../pilot'

it('rejects production, another branch, a different database, unsigned and non-founder decisions', async () => {
  try {
    vi.stubEnv('FOUNDER_USER_ID', 'owner')
    vi.stubEnv('FOUNDER_ALLOWED_USER_IDS', 'owner')
    vi.stubEnv('VERCEL_GIT_COMMIT_REF', 'feat/uni-4015-monthly-evidence')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://jhqjxomxlvvmjslgzqhd.supabase.co')
    vi.stubEnv('VERCEL_ENV', 'production')
    expect(pilotOwner()).toBeNull()
    vi.stubEnv('VERCEL_ENV', 'preview')
    vi.stubEnv('VERCEL_GIT_COMMIT_REF', 'main')
    expect(pilotOwner()).toBeNull()
    vi.stubEnv('VERCEL_GIT_COMMIT_REF', 'feat/uni-4015-monthly-evidence')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://other.invalid')
    expect(pilotOwner()).toBeNull()
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://jhqjxomxlvvmjslgzqhd.supabase.co')
    for (const user of [null, { id: 'another' }]) {
      mocks.getUser.mockResolvedValue(user)
      await expect(record(new FormData())).rejects.toThrow('Not found')
    }
    expect(mocks.createServiceClient).not.toHaveBeenCalled()
    mocks.getUser.mockResolvedValue({ id: 'owner' })
    await expect(founder()).resolves.toBe('owner')
  } finally {
    vi.unstubAllEnvs()
  }
})

function database() {
  vi.stubEnv('FOUNDER_USER_ID', 'owner')
  vi.stubEnv('FOUNDER_ALLOWED_USER_IDS', 'owner')
  vi.stubEnv('VERCEL_GIT_COMMIT_REF', 'feat/uni-4015-monthly-evidence')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://jhqjxomxlvvmjslgzqhd.supabase.co')
  vi.stubEnv('VERCEL_ENV', 'preview')
  mocks.getUser.mockResolvedValue({ id: 'owner' })
  const month = '2026-12'
  const payload: Cycle = {
    clientId: 'a',
    month,
    internalTitles: [],
    decisions: [],
    runs: calendar(month),
    events: [
      {
        method: 'addClient',
        args: [
          {
            id: 'a',
            legalEntity: 'Example Shop',
            authorisedApprovers: ['Avery'],
            agreementVersion: '1',
            monthlyFeeCents: 40000,
            engineeringCapacity: 1,
          },
        ],
      },
      {
        method: 'addGoal',
        args: [
          {
            id: 'g',
            clientId: 'a',
            month,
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
          },
          'Phill McGurk',
        ],
      },
    ],
  }
  const p = proposal(payload, project(payload).goals[0])
  const form = new FormData()
  form.set('revision', '7')
  form.set('target', p.target)
  form.set('hash', p.hash)
  form.set('action', 'approve')
  const query = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    update: vi.fn().mockReturnThis(),
    single: vi.fn().mockResolvedValueOnce({
      data: { revision: 7, payload, alerts_enabled: false },
    }),
  }
  mocks.createServiceClient.mockReturnValue({ from: () => query })
  return { query, form, payload }
}

afterEach(() => {
  vi.unstubAllEnvs()
  vi.useRealTimers()
})

it('stores an incomplete monthly outline privately under the signed-in owner without changing reports', async () => {
  const { form, query, payload } = database()
  const before = JSON.stringify(payload)
  form.set('action', 'outline-save')
  form.set('month', '2027-01')
  form.set('kind', 'decision')
  form.set('objective', 'Decide whether to offer collection')
  form.set('actor', 'someone-else')
  query.single.mockResolvedValueOnce({ data: { revision: 8 } })
  await record(form)
  const saved = JSON.parse(JSON.stringify(query.update.mock.calls[0][0]))
  expect(saved.revision).toBe(8)
  expect(saved.payload.outlines[0].actor).toBe('owner')
  expect(saved.payload.outlines[0].draft.revision).toBeNull()
  delete saved.payload.outlines
  expect(saved.payload).toEqual(JSON.parse(before))
  expect(query.eq).toHaveBeenLastCalledWith('revision', 7)
})
it('rejects a stale monthly outline before writing any evidence', async () => {
  const { form, query } = database()
  form.set('action', 'outline-evidence')
  form.set('revision', '6')
  await expect(record(form)).rejects.toThrow('Review changed')
  expect(query.update).not.toHaveBeenCalled()
})
it('refuses a stale form before writing', async () => {
  const { form, query } = database()
  form.set('revision', '6')
  await expect(record(form)).rejects.toThrow('Review changed')
  expect(query.update).not.toHaveBeenCalled()
})
it('refuses a concurrent revision change even after a successful read', async () => {
  const { form, query } = database()
  query.single.mockResolvedValueOnce({ data: null, error: null })
  await expect(record(form)).rejects.toThrow('Review changed')
  expect(query.eq).toHaveBeenLastCalledWith('revision', 7)
  expect(query.update).toHaveBeenCalledWith(expect.objectContaining({ revision: 8 }))
})
it('includes a sentence approved inside the active window before evaluating the run', async () => {
  const { form, query, payload } = database()
  vi.useFakeTimers()
  vi.setSystemTime(new Date(payload.runs[0].start + 60000))
  query.single.mockResolvedValueOnce({ data: { revision: 8 } })
  await record(form)
  expect(payload.runs[0].status).toBe('ready')
  expect(payload.runs[0].draft?.lines[0]).toContain('Buyers can reserve a notebook.')
})

it('uses the authenticated owner and saves a one-use approval with the cost in one revision', async () => {
  const { query, form, payload } = database()
  form.set('goal', 'g')
  form.set('amount', '60.00')
  form.set('action', 'cost-preview')
  query.single.mockResolvedValueOnce({ data: { revision: 8 } })
  await record(form)
  expect(payload.pendingCost?.total).toBe(8000)
  expect(payload.pendingCost).toMatchObject({
    requestedBy: 'owner',
    requestedRevision: 8,
    requestedAt: expect.any(String),
  })
  expect(project(payload).privateBudgetCents.committed).toBe(0)
  const restored: Cycle = JSON.parse(JSON.stringify(payload))
  const fresh = () =>
    query.single.mockResolvedValueOnce({ data: { revision: 8, payload: restored } })
  form.set('revision', '8')
  form.set('action', 'cost-confirm')
  form.set('request', 'another-request')
  fresh()
  await expect(record(form)).rejects.toThrow('Stale')
  expect(query.update).toHaveBeenCalledTimes(1)
  form.set('request', requestId(restored.pendingCost!))
  fresh().mockResolvedValueOnce({ data: { revision: 9 } })
  await record(form)
  const saved: Cycle = JSON.parse(JSON.stringify(query.update.mock.calls[1][0].payload))
  expect(project(saved).privateBudgetCents.committed).toBe(6000)
  expect(saved.costLog?.[0]).toMatchObject({
    actor: 'owner',
    decision: 'approved',
    extra: 6000,
    total: 8000,
  })
  const baseline = JSON.parse(JSON.stringify(payload)) as Cycle
  delete baseline.pendingCost
  const packs = (cycle: Cycle) => {
    const p = proposal(cycle, project(cycle).goals[0])
    decide(cycle, 'invented-owner', p.target, p.hash, 'approve')
    return [draft(cycle, 'mid'), draft(cycle, 'end')]
  }
  expect(packs(structuredClone(saved))).toEqual(packs(baseline))
  expect(saved.costLog?.[0].recordedRevision).toBe(9)
  expect(saved.events.at(-1)?.args[1]).toBe('owner')
  expect(saved.pendingCost).toBeUndefined()
  expect(saved.decisions).toEqual([])
  form.set('revision', '9')
  query.single.mockResolvedValueOnce({ data: { revision: 9, payload: saved } })
  await expect(record(form)).rejects.toThrow('No matching')
  expect(query.update).toHaveBeenCalledTimes(2)
})
it('refuses 100% but saves the true overrun without a new commitment', async () => {
  const { query, form, payload } = database()
  form.set('goal', 'g')
  form.set('action', 'cost-preview')
  form.set('amount', '80')
  await expect(record(form)).rejects.toThrow(/ceiling/)
  expect(query.update).not.toHaveBeenCalled()
  form.set('amount', '102.01')
  form.set('action', 'cost-forecast')
  query.single
    .mockResolvedValueOnce({ data: { revision: 7, payload } })
    .mockResolvedValueOnce({ data: { revision: 8 } })
  await record(form)
  expect(project(payload).privateBudgetCents).toMatchObject({ expected: 10201, committed: 0 })
  expect(payload.costLog?.[0].decision).toBe('forecast')
  expect(payload.runs.some((x) => x.draft)).toBe(false)
})

it('refuses a change to the agreed result even if the same amount and revision are presented', async () => {
  const { form, payload, query } = database()
  form.set('action', 'cost-preview')
  form.set('goal', 'g')
  form.set('amount', '60')
  query.single.mockResolvedValueOnce({ data: { revision: 8 } })
  await record(form)
  const event = payload.events[1]
  if (event.method !== 'addGoal') throw Error('Missing goal')
  event.args[0].businessResult = 'A different agreed result'
  form.set('revision', '8')
  form.set('action', 'cost-confirm')
  form.set('request', requestId(payload.pendingCost!))
  query.single.mockResolvedValueOnce({ data: { revision: 8, payload } })
  await expect(record(form)).rejects.toThrow('Stale commitment')
  expect(query.update).toHaveBeenCalledTimes(1)
  expect(payload.costLog).toBeUndefined()
})
