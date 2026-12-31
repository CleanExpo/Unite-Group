'use client'

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Users } from 'lucide-react'
import type { Contact } from '@/types/database'
import { ContactsTable } from './ContactsTable'
import { ContactFormModal } from './ContactFormModal'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'

const PAGE = 500 // the most /api/contacts gives at once

/**
 * Every contact, newest first: search and the status filter run here, so one left out would look like it does not exist.
 * Each page starts after the last id read, so a contact added or deleted while the pages load cannot make another be skipped.
 */
async function loadAll(): Promise<Contact[]> {
  const all: Contact[] = []
  for (let after = '00000000-0000-0000-0000-000000000000'; ; after = all[all.length - 1].id) {
    const res = await fetch(`/api/contacts?limit=${PAGE}&after=${after}`)
    if (!res.ok) throw new Error('Failed to load contacts')
    const data = await res.json()
    const page: Contact[] = data.contacts ?? data
    all.push(...page)
    if (page.length < PAGE) return all.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
  }
}

const STATUS_OPTIONS = ['all', 'lead', 'prospect', 'client', 'churned', 'archived'] as const

export function ContactsPageClient() {
  const [contacts, setContacts] = useState<Contact[]>([])
  // undefined while they are being counted, null when they could not be
  const [stats, setStats] = useState<{ lead: number; prospect: number; client: number } | null | undefined>(undefined)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [showModal, setShowModal] = useState(false)
  const [editingContact, setEditingContact] = useState<Contact | null>(null)
  const deletingRef = useRef<Set<string>>(new Set())
  const searchId = useId()
  const statusFilterId = useId()

  const countsAsked = useRef(0)
  const fetchCounts = useCallback(async () => {
    const asked = ++countsAsked.current // only the newest request may set the totals: an older answer can arrive last
    setStats(undefined) // the old totals are out of date the moment a recount is needed
    try {
      const res = await fetch('/api/contacts/counts')
      const counts = res.ok ? await res.json() : null
      if (asked === countsAsked.current) setStats(typeof counts?.client === 'number' ? counts : null)
    } catch {
      if (asked === countsAsked.current) setStats(null)
    }
  }, [])

  const listsAsked = useRef(0)
  const deleted = useRef<Set<string>>(new Set())
  const fetchContacts = useCallback(async () => {
    const asked = ++listsAsked.current // as with the totals: an older list arriving last must not hide a contact just saved
    setLoading(true)
    void fetchCounts()
    try {
      const all = await loadAll()
      if (asked !== listsAsked.current) return
      setContacts(all.filter((c) => !deleted.current.has(c.id))) // one deleted here while the list was being read
      setError(false)
    } catch {
      // Honest hard-error state — never fabricate an empty CRM (No-Invaders #1).
      // Do NOT reset contacts to []: a failed fetch must not masquerade as "no contacts yet".
      if (asked === listsAsked.current) setError(true)
    } finally {
      if (asked === listsAsked.current) setLoading(false)
    }
  }, [fetchCounts])

  useEffect(() => {
    fetchContacts()
  }, [fetchContacts])

  const filtered = useMemo(() => {
    let result = contacts

    if (statusFilter !== 'all') {
      result = result.filter((c) => c.status === statusFilter)
    }

    if (search.trim()) {
      const q = search.toLowerCase()
      result = result.filter((c) => {
        const name = [c.first_name, c.last_name].filter(Boolean).join(' ').toLowerCase()
        const email = (c.email ?? '').toLowerCase()
        const company = (c.company ?? '').toLowerCase()
        return name.includes(q) || email.includes(q) || company.includes(q)
      })
    }

    return result
  }, [contacts, statusFilter, search])

  function handleEdit(contact: Contact) {
    setEditingContact(contact)
    setShowModal(true)
  }

  async function handleDelete(id: string) {
    // In-flight guard (audit 4.3): a fast double-click must not fire duplicate
    // DELETE requests for the same contact.
    if (deletingRef.current.has(id)) return
    // Destructive CRM action — confirm before delete (matches ContactDetailClient / VaultEntry).
    if (!window.confirm('Delete this contact? This cannot be undone.')) return
    deletingRef.current.add(id)
    setDeleteError(null)
    try {
      const res = await fetch(`/api/contacts/${id}`, { method: 'DELETE' })
      if (res.ok) {
        deleted.current.add(id)
        setContacts((prev) => prev.filter((c) => c.id !== id))
        void fetchCounts()
      } else {
        // Never present a failed destructive action as success — keep the row, surface the error.
        setDeleteError('Could not delete contact — please try again.')
      }
    } catch {
      setDeleteError('Could not delete contact — please try again.')
    } finally {
      deletingRef.current.delete(id)
    }
  }

  function handleModalClose() {
    setShowModal(false)
    setEditingContact(null)
  }

  function handleSave() {
    handleModalClose()
    fetchContacts()
  }

  const inputClass =
    'rounded-sm border border-border bg-(--surface-elevated) px-3 py-2 text-sm text-(--color-text-primary) placeholder:text-(--color-text-muted) focus:border-[#16a34a] focus:outline-hidden'

  return (
    <div className="space-y-6">
      {/* Header */}
      <PageHeader
        title="Contacts"
        subtitle="Your CRM contacts across all businesses"
        actions={
          <button
            onClick={() => {
              setEditingContact(null)
              setShowModal(true)
            }}
            className="rounded-sm px-4 py-2 text-sm font-medium transition-colors"
            style={{
              background: '#16a34a18',
              color: '#15803d',
              border: '1px solid #16a34a30',
            }}
          >
            Add Contact
          </button>
        }
      />

      {!loading && error ? (
        <div
          className="rounded-sm p-4"
          style={{ background: 'var(--surface-card)', border: '1px solid var(--color-border)' }}
          role="alert"
        >
          <span className="text-[13px]" style={{ color: 'var(--color-danger, #ef4444)' }}>
            Contacts unavailable — couldn’t load. Refresh to try again.
          </span>
        </div>
      ) : !loading && contacts.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No contacts yet"
          description="Add your first contact to start building your CRM across all businesses."
          action={{
            label: 'Add Contact',
            href: '#',
            onClick: () => {
              setEditingContact(null)
              setShowModal(true)
            },
          }}
        />
      ) : (
        <>
          {deleteError && (
            <div
              className="rounded-sm p-4"
              style={{ background: 'var(--surface-card)', border: '1px solid var(--color-border)' }}
              role="alert"
            >
              <span className="text-[13px]" style={{ color: 'var(--color-danger, #ef4444)' }}>
                {deleteError}
              </span>
            </div>
          )}
          {/* Summary stat badges */}
          <div className="flex gap-3">
            {([
              { label: 'Leads', count: stats?.lead, colour: '#3b82f6' },
              { label: 'Prospects', count: stats?.prospect, colour: '#f97316' },
              { label: 'Clients', count: stats?.client, colour: '#22c55e' },
            ] as const).map(({ label, count, colour }) => (
              <div
                key={label}
                className="rounded-sm px-3 py-1.5 text-xs font-medium"
                style={{
                  background: `${colour}15`,
                  color: colour,
                  border: `1px solid ${colour}30`,
                }}
              >
                {label}: {count ?? (stats === undefined ? 'counting' : 'not available')}
              </div>
            ))}
          </div>

          {/* Filters */}
          <div className="flex gap-3">
            <label htmlFor={searchId} className="sr-only">Search contacts</label>
            <input
              id={searchId}
              type="text"
              placeholder="Search by name, email, or company..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className={`${inputClass} flex-1`}
            />
            <label htmlFor={statusFilterId} className="sr-only">Filter by status</label>
            <select
              id={statusFilterId}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className={inputClass}
            >
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s === 'all' ? 'All statuses' : s.charAt(0).toUpperCase() + s.slice(1)}
                </option>
              ))}
            </select>
          </div>

          {/* Table */}
          <div className="rounded-sm border border-border bg-(--surface-card)">
            <ContactsTable
              contacts={filtered}
              loading={loading}
              onEdit={handleEdit}
              onDelete={handleDelete}
            />
          </div>
        </>
      )}

      {/* Modal */}
      {showModal && (
        <ContactFormModal
          contact={editingContact}
          onClose={handleModalClose}
          onSave={handleSave}
        />
      )}
    </div>
  )
}
