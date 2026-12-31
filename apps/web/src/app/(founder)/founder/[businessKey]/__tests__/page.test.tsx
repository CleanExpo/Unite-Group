import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import BusinessHubPage from '@/app/(founder)/founder/[businessKey]/page'

const { loadXeroTokens, state } = vi.hoisted(() => ({
  loadXeroTokens: vi.fn(),
  state: {
    businessRecord: { id: 'business-id' } as { id: string } | null,
    vaultRowCount: 1,
    businessError: null as { code: string } | null,
    countError: null as { code: string } | null,
  },
}))

vi.mock('@/lib/integrations/xero', () => ({ loadXeroTokens }))
vi.mock('@/lib/supabase/server', () => ({
  getUser: vi.fn().mockResolvedValue({ id: 'founder-id' }),
}))
vi.mock('next/navigation', () => ({ redirect: vi.fn() }))
vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
    <a href={href} {...props}>{children}</a>
  ),
}))

function queryResult(data: unknown = [], count: number | null = 0, error: { code: string } | null = null) {
  const chain = {
    select: vi.fn(() => chain),
    eq: vi.fn(() => chain),
    in: vi.fn(() => chain),
    // counts only through the filter that leaves test payments out
    or: vi.fn((filter: string) => queryResult(data, state.countError ? null : filter === 'source.is.null,source.neq.card_order_test' ? 7 : count, state.countError)),
    order: vi.fn(() => chain),
    limit: vi.fn(() => chain),
    maybeSingle: vi.fn(() => Promise.resolve({ data: state.businessRecord, error: state.businessError })),
    then: (resolve: (value: { data: unknown; count: number | null; error: unknown }) => unknown) =>
      Promise.resolve({ data, count, error }).then(resolve),
  }
  return chain
}

vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: () => ({
    from: (table: string) => table === 'businesses'
      ? queryResult()
      : table === 'contacts'
        ? queryResult([], 8)
      : table === 'nexus_pages'
        ? queryResult([])
        : table === 'credentials_vault'
          ? queryResult([], state.vaultRowCount)
        : queryResult([]),
  }),
}))

describe('business hub Xero status', () => {
  beforeEach(() => {
    loadXeroTokens.mockReset()
    state.businessRecord = { id: 'business-id' }
    state.vaultRowCount = 1
    state.businessError = null
    state.countError = null
  })

  it('does not show Connected when a matching vault row cannot be decrypted', async () => {
    loadXeroTokens.mockResolvedValue(null)

    render(await BusinessHubPage({ params: Promise.resolve({ businessKey: 'dr' }) }))

    expect(screen.getByText('Not connected')).toBeInTheDocument()
    expect(screen.queryByText('Connected')).not.toBeInTheDocument()
    expect(loadXeroTokens).toHaveBeenCalledWith('founder-id', 'dr')
  })

  it('shows Connected when the matching vault row loads a valid token payload', async () => {
    loadXeroTokens.mockResolvedValue({ access_token: 'opaque', expires_at: Date.now() + 60_000 })

    render(await BusinessHubPage({ params: Promise.resolve({ businessKey: 'dr' }) }))

    expect(screen.getByText('Connected')).toBeInTheDocument()
    expect(loadXeroTokens).toHaveBeenCalledWith('founder-id', 'dr')
  })

  it('leaves test payments out of the contact count', async () => {
    loadXeroTokens.mockResolvedValue(null)
    render(await BusinessHubPage({ params: Promise.resolve({ businessKey: 'dr' }) }))
    expect(screen.getByText('Contacts').parentElement).toHaveTextContent('Contacts7')
  })

  it.each(['the count', 'the business'])('says the contact count is not available when %s cannot be read, never zero', async (broken) => {
    loadXeroTokens.mockResolvedValue(null)
    if (broken === 'the count') state.countError = { code: '57014' }
    else Object.assign(state, { businessRecord: null, businessError: { code: '57014' } })
    render(await BusinessHubPage({ params: Promise.resolve({ businessKey: 'dr' }) }))
    expect(screen.getByText('Contacts').parentElement).toHaveTextContent('ContactsNot available')
  })

  it('does not attempt Xero loading when the founder has no matching business record', async () => {
    state.businessRecord = null

    render(await BusinessHubPage({ params: Promise.resolve({ businessKey: 'dr' }) }))

    expect(screen.getByText('Not connected')).toBeInTheDocument()
    expect(screen.getByText('Contacts').parentElement).toHaveTextContent('Contacts0')
    expect(loadXeroTokens).not.toHaveBeenCalled()
  })
})
