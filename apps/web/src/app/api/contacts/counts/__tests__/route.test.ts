import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/server', () => ({ getUser: vi.fn(), createClient: vi.fn() }))

import { createClient, getUser } from '@/lib/supabase/server'
import { GET } from '../route'

// what is counted is proven against a real database: scripts/__tests__/card-intake-client-contract.sql, section 10
const rpc = vi.fn()
const answer = (data: unknown, error: unknown = null) => rpc.mockReturnValue({ single: async () => ({ data, error }) })

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.mocked(getUser).mockResolvedValue({ id: 'f' } as never)
  vi.mocked(createClient).mockResolvedValue({ rpc } as never)
})

describe('GET /api/contacts/counts', () => {
  it('refuses a visitor who is not signed in, before asking the database', async () => {
    vi.mocked(getUser).mockResolvedValue(null)
    expect((await GET()).status).toBe(401)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('takes all three totals from one database statement', async () => {
    answer({ lead: 2, prospect: 0, client: 141 })
    expect(await (await GET()).json()).toEqual({ lead: 2, prospect: 0, client: 141 })
    expect(rpc.mock.calls).toEqual([['contact_status_counts']])
  })

  it.each([[null, { code: '57014', message: 'timeout' }], [null, null]])('answers with an error, never a zero, when the count fails (%j, %j)', async (data, error) => {
    answer(data, error)
    const res = await GET()
    expect(res.status).toBe(500)
    expect(await res.json()).not.toHaveProperty('client')
  })
})
