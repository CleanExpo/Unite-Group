import { afterEach, it, expect, vi } from 'vitest'
const mocks = vi.hoisted(() => ({ getUser: vi.fn(), createServiceClient: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({ getUser: mocks.getUser }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: mocks.createServiceClient }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw Error('Not found')
  },
}))
import { calendar, project, proposal, type Cycle } from '../cycle'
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
