import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import { ContactFormModal, readTags, showTags } from '../ContactFormModal'
import type { Contact } from '@/types/database'

const mockContact: Contact = {
  id: 'c1',
  founder_id: 'f1',
  business_id: 'dr',
  first_name: 'Jane',
  last_name: 'Smith',
  email: 'jane@example.com',
  phone: '0400111222',
  company: 'Acme Pty Ltd',
  role: 'Director',
  status: 'client',
  tags: ['vip', 'priority'],
  metadata: {},
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
}

// Mock fetch globally
vi.stubGlobal('fetch', vi.fn())

describe('ContactFormModal', () => {
  const defaultProps = {
    contact: null,
    onClose: vi.fn(),
    onSave: vi.fn(),
  }

  it('renders create mode with "Add Contact" title', () => {
    render(<ContactFormModal {...defaultProps} />)
    expect(screen.getByText('Add Contact')).toBeInTheDocument()
  })

  it('renders edit mode with pre-filled values', () => {
    render(<ContactFormModal {...defaultProps} contact={mockContact} />)
    expect(screen.getByText('Edit Contact')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Jane')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Smith')).toBeInTheDocument()
    expect(screen.getByDisplayValue('jane@example.com')).toBeInTheDocument()
    expect(screen.getByDisplayValue('0400111222')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Acme Pty Ltd')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Director')).toBeInTheDocument()
    expect(screen.getByDisplayValue('vip, priority')).toBeInTheDocument()
  })

  it('calls onClose when backdrop is clicked', () => {
    const onClose = vi.fn()
    render(<ContactFormModal {...defaultProps} onClose={onClose} />)
    fireEvent.click(screen.getByTestId('modal-backdrop'))
    expect(onClose).toHaveBeenCalledOnce()
  })

  // UNI-2221 accessibility: every field label must be programmatically associated
  // with its control (htmlFor/id) so it is reachable by accessible name.
  it('associates each label with its input (getByLabelText resolves)', () => {
    render(<ContactFormModal {...defaultProps} />)
    expect(screen.getByLabelText('First Name *')).toBeInTheDocument()
    expect(screen.getByLabelText('Last Name')).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toBeInTheDocument()
    expect(screen.getByLabelText('Phone')).toBeInTheDocument()
    expect(screen.getByLabelText('Company')).toBeInTheDocument()
    expect(screen.getByLabelText('Role')).toBeInTheDocument()
    expect(screen.getByLabelText('Status')).toBeInTheDocument()
    expect(screen.getByLabelText('Business')).toBeInTheDocument()
    expect(screen.getByLabelText('Tags (comma-separated)')).toBeInTheDocument()
  })

  it('leaves an untouched tag alone, even one that holds a comma', async () => {
    const onSave = vi.fn()
    vi.mocked(fetch).mockResolvedValue({ ok: true } as Response)
    render(<ContactFormModal {...defaultProps} onSave={onSave} contact={{ ...mockContact, tags: ['Sydney, NSW'] }} />)
    fireEvent.change(screen.getByLabelText('Company'), { target: { value: 'New Co' } })
    fireEvent.submit(screen.getByLabelText('Company').closest('form')!)
    await waitFor(() => expect(onSave).toHaveBeenCalledOnce())
    expect(JSON.parse(String(vi.mocked(fetch).mock.calls.at(-1)![1]?.body))).toEqual({ company: 'New Co' })
  })

  it('keeps a tag that holds a comma whole when another is added', async () => {
    const onSave = vi.fn()
    vi.mocked(fetch).mockResolvedValue({ ok: true } as Response)
    render(<ContactFormModal {...defaultProps} onSave={onSave} contact={{ ...mockContact, tags: ['Sydney, NSW'] }} />)
    fireEvent.change(screen.getByLabelText('Tags (comma-separated)'), { target: { value: '"Sydney, NSW", vip' } })
    fireEvent.submit(screen.getByLabelText('Company').closest('form')!)
    await waitFor(() => expect(onSave).toHaveBeenCalledOnce())
    expect(JSON.parse(String(vi.mocked(fetch).mock.calls.at(-1)![1]?.body))).toEqual({ tags: ['Sydney, NSW', 'vip'] })
  })

  it.each([
    [['Sydney', 'Sydney, NSW']],
    [['Sydney, NSW', 'Sydney', 'NSW', 'Auckland']],
    [[' East ', 'West']],
    [['the "big", one', '"', 'a"b', ',']],
    [[]],
  ])('shows %j so that it reads back the same, and so does what is left when any one is removed', (tags) => {
    expect(readTags(showTags(tags))).toEqual(tags)
    tags.forEach((_, i) => {
      const left = tags.filter((_, j) => j !== i)
      expect(readTags(showTags(left))).toEqual(left)
    })
  })

  it.each([
    [' a ,, b,', ['a', 'b']],
    ['', []],
    ['"half, open', ['"half', 'open']],
    ['5" pipe, b', ['5" pipe', 'b']],
    ['"a" b, c', ['"a" b', 'c']],
  ])('reads %j', (typed, tags) => {
    expect(readTags(typed)).toEqual(tags)
  })

  it('sends only what was changed, so a form left open cannot undo a purchase made meanwhile', async () => {
    const onSave = vi.fn()
    vi.mocked(fetch).mockResolvedValue({ ok: true } as Response)
    render(<ContactFormModal {...defaultProps} onSave={onSave} contact={{ ...mockContact, status: 'lead', role: null }} />)
    fireEvent.change(screen.getByLabelText('Company'), { target: { value: 'New Co' } })
    fireEvent.submit(screen.getByLabelText('Company').closest('form')!)
    await waitFor(() => expect(onSave).toHaveBeenCalledOnce())
    const [url, init] = vi.mocked(fetch).mock.calls.at(-1)!
    expect([url, init?.method, JSON.parse(String(init?.body))]).toEqual(['/api/contacts/c1', 'PATCH', { company: 'New Co' }])
  })

  it('can still clear a field, change tags and set the status', async () => {
    const onSave = vi.fn()
    vi.mocked(fetch).mockResolvedValue({ ok: true } as Response)
    render(<ContactFormModal {...defaultProps} onSave={onSave} contact={mockContact} />)
    fireEvent.change(screen.getByLabelText('Phone'), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText('Tags (comma-separated)'), { target: { value: 'vip' } })
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'archived' } })
    fireEvent.submit(screen.getByLabelText('Phone').closest('form')!)
    await waitFor(() => expect(onSave).toHaveBeenCalledOnce())
    expect(JSON.parse(String(vi.mocked(fetch).mock.calls.at(-1)![1]?.body))).toEqual({ phone: null, tags: ['vip'], status: 'archived' })
  })

  it('closes without saving when nothing was changed', () => {
    vi.mocked(fetch).mockClear()
    const onClose = vi.fn()
    render(<ContactFormModal {...defaultProps} onClose={onClose} contact={mockContact} />)
    fireEvent.submit(screen.getByLabelText('Phone').closest('form')!)
    expect(onClose).toHaveBeenCalledOnce()
    expect(fetch).not.toHaveBeenCalled()
  })
})
