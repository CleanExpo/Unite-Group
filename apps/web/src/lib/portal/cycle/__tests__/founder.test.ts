import { it, expect, vi } from 'vitest'
const mocks = vi.hoisted(() => ({ getUser: vi.fn(), createServiceClient: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({ getUser: mocks.getUser }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: mocks.createServiceClient }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw Error('Not found')
  },
}))
import { founder, pilotOwner, record } from '../pilot'

it('rejects production, another branch, a different database, unsigned and non-founder decisions', async () => {
  try {
    vi.stubEnv('FOUNDER_USER_ID', 'owner')
    vi.stubEnv('FOUNDER_ALLOWED_USER_IDS', 'owner')
    vi.stubEnv('VERCEL_GIT_COMMIT_REF', 'feat/client-cycle-core-01')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://jhqjxomxlvvmjslgzqhd.supabase.co')
    vi.stubEnv('VERCEL_ENV', 'production')
    expect(pilotOwner()).toBeNull()
    vi.stubEnv('VERCEL_ENV', 'preview')
    vi.stubEnv('VERCEL_GIT_COMMIT_REF', 'main')
    expect(pilotOwner()).toBeNull()
    vi.stubEnv('VERCEL_GIT_COMMIT_REF', 'feat/client-cycle-core-01')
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
