// src/components/founder/contacts/__tests__/ContactsPageClient.test.tsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { ContactsPageClient } from '../ContactsPageClient'

beforeEach(() => {
  vi.clearAllMocks()
  vi.restoreAllMocks()
})

const ONE_CONTACT = {
  id: 'c1', founder_id: 'f1', business_id: null,
  first_name: 'Jane', last_name: 'Doe', email: null, phone: null,
  company: null, role: null, status: 'lead', tags: [], metadata: {},
  created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z',
}

// GET /api/contacts returns one contact; DELETE resolves/rejects per `del`.
function fetchWithDelete(del: { ok: boolean; status?: number } | Error) {
  return vi.fn((_url: string, init?: RequestInit) => {
    if (init?.method === 'DELETE') {
      return del instanceof Error ? Promise.reject(del) : Promise.resolve(del)
    }
    return Promise.resolve({ ok: true, json: async () => ({ contacts: [ONE_CONTACT] }) })
  })
}

describe('ContactsPageClient', () => {
  it('takes its totals from the count of every contact, not from the page listed, and labels a test payment', async () => {
    const test = { ...ONE_CONTACT, id: 'c3', first_name: 'Testbuyer', status: 'client', source: 'card_order_test' }
    global.fetch = vi.fn(async (url: string) => ({ ok: true, json: async () => (url === '/api/contacts/counts' ? { lead: 4, prospect: 0, client: 140 } : [{ ...test, id: 'c2', first_name: 'Real', source: 'card_order' }, test]) })) as unknown as typeof fetch
    render(<ContactsPageClient />)
    expect(await screen.findByText('Clients: 140')).toBeInTheDocument()
    expect(screen.getByText('Leads: 4')).toBeInTheDocument()
    expect(screen.getByText('Prospects: 0')).toBeInTheDocument()
    expect(await screen.findByText(/Testbuyer/)).toBeInTheDocument()
    expect(screen.getAllByText('Test payment, not counted')).toHaveLength(1)
  })

  it('finds an old contact that is not on the first page, and says when nothing matches', async () => {
    const all = Array.from({ length: 501 }, (_, i) => ({ ...ONE_CONTACT, id: `n${i}`, first_name: `New${i}` }))
    all[500] = { ...ONE_CONTACT, id: 'old', first_name: 'Olive', email: 'olive@example.com', status: 'client' } as never
    global.fetch = vi.fn(async (url: string) => {
      const q = new URL(url, 'https://app.test').searchParams
      const from = Number(q.get('offset'))
      return { ok: true, json: async () => (url === '/api/contacts/counts' ? { lead: 500, prospect: 0, client: 1 } : all.slice(from, from + Number(q.get('limit') ?? 100))) }
    }) as unknown as typeof fetch
    render(<ContactsPageClient />)
    const search = await screen.findByLabelText('Search contacts')
    fireEvent.change(search, { target: { value: 'olive@example.com' } })
    expect(await screen.findByText('Olive Doe', {}, { timeout: 5000 })).toBeInTheDocument()
    fireEvent.change(search, { target: { value: 'nobody' } })
    expect(screen.getByText('No contacts match')).toBeInTheDocument()
  })

  it('shows an error, not a short list, when a later page fails', async () => {
    const page = Array.from({ length: 500 }, (_, i) => ({ ...ONE_CONTACT, id: `n${i}` }))
    global.fetch = vi.fn(async (url: string) => (url.includes('offset=500') ? { ok: false, status: 500 } : { ok: true, json: async () => page })) as unknown as typeof fetch
    render(<ContactsPageClient />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Contacts unavailable')
  })

  it('keeps the newest totals when an older answer arrives last', async () => {
    const answers: ((client: number) => void)[] = []
    global.fetch = vi.fn((url: string, init?: RequestInit) => {
      if (init?.method === 'DELETE') return Promise.resolve({ ok: true })
      if (url !== '/api/contacts/counts') return Promise.resolve({ ok: true, json: async () => [ONE_CONTACT, { ...ONE_CONTACT, id: 'c2', first_name: 'Kept' }] })
      return new Promise((resolve) => answers.push((client) => resolve({ ok: true, json: async () => ({ lead: 0, prospect: 0, client }) })))
    }) as unknown as typeof fetch
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<ContactsPageClient />)
    await screen.findByText('Jane Doe')
    fireEvent.click(screen.getAllByRole('button', { name: /delete/i })[0])
    await waitFor(() => expect(answers).toHaveLength(2))
    await act(async () => answers[1](1))
    await act(async () => answers[0](2))
    expect(screen.getByText('Clients: 1')).toBeInTheDocument()
  })

  it('never shows the old totals while it recounts after a delete', async () => {
    let asked = 0
    global.fetch = vi.fn((url: string, init?: RequestInit) => {
      if (init?.method === 'DELETE') return Promise.resolve({ ok: true })
      if (url !== '/api/contacts/counts') return Promise.resolve({ ok: true, json: async () => [ONE_CONTACT, { ...ONE_CONTACT, id: 'c2', first_name: 'Kept' }] })
      return ++asked === 1 ? Promise.resolve({ ok: true, json: async () => ({ lead: 2, prospect: 0, client: 0 }) }) : new Promise(() => {})
    }) as unknown as typeof fetch
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<ContactsPageClient />)
    expect(await screen.findByText('Leads: 2')).toBeInTheDocument()
    await screen.findByText('Jane Doe')
    fireEvent.click(screen.getAllByRole('button', { name: /delete/i })[0])
    expect(await screen.findByText('Leads: counting')).toBeInTheDocument()
    expect(screen.queryByText('Leads: 2')).toBeNull()
  })

  it('says the totals are not available when they cannot be counted, and still lists the contacts', async () => {
    global.fetch = vi.fn(async (url: string) => (url === '/api/contacts/counts' ? { ok: false, status: 500 } : { ok: true, json: async () => [ONE_CONTACT] })) as unknown as typeof fetch
    render(<ContactsPageClient />)
    expect(await screen.findByText('Clients: not available')).toBeInTheDocument()
    expect(screen.getByText('Jane Doe')).toBeInTheDocument()
  })

  it('renders the legitimate empty state when the fetch SUCCEEDS but returns no contacts', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ contacts: [] }),
    })

    render(<ContactsPageClient />)

    await waitFor(() => {
      expect(screen.getByText('No contacts yet')).toBeInTheDocument()
    })
    // A genuine empty success must NOT show the error alert.
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('renders an honest error state on fetch FAILURE — never a fabricated empty CRM', async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error('network down'))

    render(<ContactsPageClient />)

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument()
    })
    expect(screen.getByText(/contacts unavailable/i)).toBeInTheDocument()
    // No-Invaders #1: a broken backend must NOT look like a real empty CRM.
    expect(screen.queryByText('No contacts yet')).toBeNull()
    // No fabricated zero stat badges either.
    expect(screen.queryByText('Leads: 0')).toBeNull()
    expect(screen.queryByText('Prospects: 0')).toBeNull()
    expect(screen.queryByText('Clients: 0')).toBeNull()
  })

  it('renders an honest error state on a non-ok response — never a fabricated empty CRM', async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 500 })

    render(<ContactsPageClient />)

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument()
    })
    expect(screen.getByText(/couldn’t load/i)).toBeInTheDocument()
    expect(screen.queryByText('No contacts yet')).toBeNull()
  })

  // UNI-2221 accessibility: the filter controls must have accessible names.
  it('gives the search and status filters programmatic labels', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        contacts: [{
          id: 'c1', founder_id: 'f1', business_id: null,
          first_name: 'Jane', last_name: 'Doe', email: null, phone: null,
          company: null, role: null, status: 'lead', tags: [], metadata: {},
          created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z',
        }],
      }),
    })

    render(<ContactsPageClient />)

    await waitFor(() => {
      expect(screen.getByLabelText('Search contacts')).toBeInTheDocument()
    })
    expect(screen.getByLabelText('Filter by status')).toBeInTheDocument()
  })
})

describe('ContactsPageClient — delete contact (UNI-2220)', () => {
  it('requires confirmation: a dismissed confirm fires no DELETE and keeps the row', async () => {
    const fetchMock = fetchWithDelete({ ok: true })
    global.fetch = fetchMock as unknown as typeof fetch
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false)

    render(<ContactsPageClient />)
    await waitFor(() => expect(screen.getByText('Jane Doe')).toBeInTheDocument())

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))

    expect(confirmSpy).toHaveBeenCalled()
    // Destructive action must not fire without confirmation.
    expect(fetchMock).not.toHaveBeenCalledWith(
      expect.stringContaining('/api/contacts/c1'),
      expect.objectContaining({ method: 'DELETE' }),
    )
    expect(screen.getByText('Jane Doe')).toBeInTheDocument()
  })

  it('surfaces an error and KEEPS the row when the DELETE fails (no silent swallow)', async () => {
    global.fetch = fetchWithDelete({ ok: false, status: 500 }) as unknown as typeof fetch
    vi.spyOn(window, 'confirm').mockReturnValue(true)

    render(<ContactsPageClient />)
    await waitFor(() => expect(screen.getByText('Jane Doe')).toBeInTheDocument())

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))

    // Failure is surfaced (not swallowed) and the contact is not falsely removed.
    await waitFor(() => expect(screen.getByText(/could not delete/i)).toBeInTheDocument())
    expect(screen.getByText('Jane Doe')).toBeInTheDocument()
  })

  it('removes the row on a confirmed, successful delete', async () => {
    global.fetch = fetchWithDelete({ ok: true }) as unknown as typeof fetch
    vi.spyOn(window, 'confirm').mockReturnValue(true)

    render(<ContactsPageClient />)
    await waitFor(() => expect(screen.getByText('Jane Doe')).toBeInTheDocument())

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))

    await waitFor(() => expect(screen.queryByText('Jane Doe')).toBeNull())
    expect(screen.queryByText(/could not delete/i)).toBeNull()
  })
})
