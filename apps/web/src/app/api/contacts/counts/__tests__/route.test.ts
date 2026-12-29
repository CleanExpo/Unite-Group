import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/server', () => ({ getUser: vi.fn(), createClient: vi.fn() }))

import { createClient, getUser } from '@/lib/supabase/server'
import { GET } from '../route'

type Row = { founder_id: string; status: string; source: string | null }
/** Counts real rows through the filters the route asks for. */
function db(rows: Row[], error: unknown = null) {
  return {
    from: () => {
      let kept = rows
      const chain = {
        select: () => chain,
        eq: (column: 'founder_id' | 'status', value: string) => ((kept = kept.filter((r) => r[column] === value)), chain),
        or: async (filter: string) => {
          if (filter !== 'source.is.null,source.neq.card_order_test') throw new Error(`unexpected filter ${filter}`)
          return { count: error ? null : kept.filter((r) => r.source === null || r.source !== 'card_order_test').length, error }
        },
      }
      return chain
    },
  } as never
}
const rows = (n: number, r: Partial<Row>) => Array.from({ length: n }, () => ({ founder_id: 'f', status: 'client', source: null, ...r }))

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.mocked(getUser).mockResolvedValue({ id: 'f' } as never)
})

describe('GET /api/contacts/counts', () => {
  it('refuses a visitor who is not signed in', async () => {
    vi.mocked(getUser).mockResolvedValue(null)
    expect((await GET()).status).toBe(401)
  })

  it('counts every contact of this founder, more than one page of them, and no test payment', async () => {
    vi.mocked(createClient).mockResolvedValue(db([
      ...rows(140, {}), ...rows(1, { source: 'card_order' }), ...rows(3, { source: 'card_order_test' }),
      ...rows(2, { status: 'lead' }), ...rows(5, { status: 'archived' }), ...rows(9, { founder_id: 'someone-else' }),
    ]))
    expect(await (await GET()).json()).toEqual({ lead: 2, prospect: 0, client: 141 })
  })

  it('answers with an error, never a zero, when a count fails', async () => {
    vi.mocked(createClient).mockResolvedValue(db([], { code: '57014', message: 'timeout' }))
    const res = await GET()
    expect(res.status).toBe(500)
    expect(await res.json()).not.toHaveProperty('client')
  })
})
