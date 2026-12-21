'use client'

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react'

import { INVALID_LINK, isManageRefusal } from '@/lib/card/manage-refusals'
import { BUSINESS_FIELDS, STAFF_FIELDS } from '@/lib/card/staff-permissions'

import m from './manage.module.css'

type Staff = {
  id: string
  card_slug: string
  staff_name: string | null
  photo_url: string | null
  mobile: string | null
  status: 'active' | 'deactivated'
  rounds_included: number
  has_link: boolean
}
type OwnerView = { role: 'owner'; rounds_included: number; business: Values; staff: Staff[]; issued_link?: string; issued_for?: string }
type StaffView = { role: 'staff'; business_name: string | null; card: Staff }
type View = OwnerView | StaffView

const BUSINESS_LABELS: Array<[string, string]> = [
  ['business_name', 'Business name'],
  ['logo_url', 'Logo link (https)'],
  ['phone', 'Phone'],
  ['email', 'Email'],
  ['website', 'Website (https)'],
  ['address', 'Address'],
  ['offer', 'Offer'],
]
const STAFF_LABELS: Array<[string, string]> = [
  ['staff_name', 'Your name'],
  ['photo_url', 'Photo link (https)'],
  ['mobile', 'Mobile'],
]

type Values = Record<string, string | null>
type Extra = { staff_id?: string; fields?: Record<string, string>; previous?: Values }
/** saved: the reply proves the change. now: the saved value of each field that someone else had changed. */
type Outcome = { saved: boolean; now?: Values }
type Call = (action: string, extra: Extra) => Promise<Outcome>

/**
 * The boxes a person can change. Only what they changed is kept here and sent, each with the saved value they changed it
 * from (UNI-4177), so a box they left alone always shows, and never replaces, the latest saved value.
 */
function DetailsForm({ labels, saved, button, onSave, ...form }: {
  labels: Array<[string, string]>
  saved: Values
  button: string
  onSave: (fields: Record<string, string>, previous: Values) => Promise<Outcome>
} & Record<`data-${string}`, boolean>) {
  const [draft, setDraft] = useState<Record<string, { from: string | null; to: string }>>({})

  function type(name: string, to: string) {
    setDraft(({ [name]: before, ...others }) =>
      to === (saved[name] ?? '') ? others : { ...others, [name]: { from: before ? before.from : saved[name], to } })
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const changes = Object.entries(draft)
    const { saved: done, now = {} } = await onSave(
      Object.fromEntries(changes.map(([name, c]) => [name, c.to])),
      Object.fromEntries(changes.map(([name, c]) => [name, c.from])),
    )
    // The person has now been shown the newer values, so saving again replaces them on purpose.
    if (done) setDraft({})
    else setDraft((d) => Object.fromEntries(Object.entries(d).map(([name, c]) => [name, name in now ? { ...c, from: now[name] } : c])))
  }

  return (
    <form className={m.form} {...form} onSubmit={(e) => void save(e)}>
      {labels.map(([name, label]) => (
        <label key={name} className={m.field}>
          {label}
          <input name={name} value={draft[name]?.to ?? saved[name] ?? ''} onChange={(e) => type(name, e.target.value)} className={m.input} />
        </label>
      ))}
      <button type="submit" className={m.primary}>{button}</button>
    </form>
  )
}

/** What an owner sees: the business details, then every staff card with its link and deactivate buttons. */
function OwnerPanel({ view, call }: { view: OwnerView; call: Call }) {
  return (
    <>
      <h1 className={m.title}>Your Business Pack account</h1>
      <p className={m.note}>Includes {view.rounds_included} rounds of changes on your film. A change here reaches every staff card.</p>
      <DetailsForm
        data-owner-form
        labels={BUSINESS_LABELS}
        saved={view.business}
        button="Save business details"
        onSave={(fields, previous) => call('update_business', { fields, previous })}
      />
      <h2 className={m.heading}>Staff cards</h2>
      {view.staff.length === 0 ? <p className={m.note}>No staff cards yet. Buy them on the order page with this account&rsquo;s email address.</p> : null}
      <ul className={m.list}>
        {view.staff.map((card) => (
          <li key={card.id} className={m.row} data-staff-card={card.status}>
            <div>
              <p className={m.rowName}>{card.staff_name ?? 'Not set up yet'}</p>
              <p className={m.note}>
                {card.status === 'active' ? `Active. Includes ${card.rounds_included} rounds of changes.` : 'Deactivated. A new staff member needs a new card.'}
                {card.status === 'active' && card.staff_name ? <> <a href={`/c/${card.card_slug}`}>View card</a></> : null}
              </p>
              {view.issued_for === card.id && view.issued_link ? (
                <p className={m.issued} data-issued-link>
                  Send this link to your staff member. It is shown only now: <code>{view.issued_link}</code>
                </p>
              ) : null}
            </div>
            {card.status === 'active' ? (
              <div className={m.rowActions}>
                <button type="button" className={m.secondary} onClick={() => void call('issue_staff_link', { staff_id: card.id })}>
                  {card.has_link ? 'Replace link' : 'Make link'}
                </button>
                <button type="button" className={m.secondary} onClick={() => {
                  if (window.confirm('Deactivate this card? This cannot be undone. A new staff member needs a new card.')) void call('deactivate_staff', { staff_id: card.id })
                }}>
                  Deactivate
                </button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </>
  )
}

/** What a staff member sees: only their own three fields. The business details are shown, not editable. */
function StaffPanel({ view, call }: { view: StaffView; call: Call }) {
  return (
    <>
      <h1 className={m.title}>Your staff card{view.business_name ? ` at ${view.business_name}` : ''}</h1>
      <p className={m.note}>Includes {view.card.rounds_included} rounds of changes. Your business details are set by the account owner.</p>
      <DetailsForm
        data-staff-form
        labels={STAFF_LABELS}
        saved={staffValues(view.card)}
        button="Save my details"
        onSave={(fields, previous) => call('update_staff', { staff_id: view.card.id, fields, previous })}
      />
      {view.card.staff_name ? <p className={m.note}><a href={`/c/${view.card.card_slug}`}>View your card</a></p> : null}
    </>
  )
}

/** The private link can change in an open tab: a new link pasted over an old one only changes the fragment. */
const subscribeToFragment = (changed: () => void) => {
  window.addEventListener('hashchange', changed)
  return () => window.removeEventListener('hashchange', changed)
}
const tokenFromFragment = () => new URLSearchParams(window.location.hash.slice(1)).get('k') || null

const TRY_AGAIN = 'Something went wrong. Please try again.'
const TOO_MANY = 'Too many tries from your connection. Please wait a minute and try again.'

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const isText = (value: unknown) => value === null || typeof value === 'string'
const isStaff = (value: unknown) =>
  isRecord(value) && typeof value.id === 'string' && value.id !== '' && typeof value.card_slug === 'string' && value.card_slug !== ''
  && (value.status === 'active' || value.status === 'deactivated') && typeof value.rounds_included === 'number'
  && typeof value.has_link === 'boolean' && STAFF_FIELDS.every((f) => isText(value[f]))
const staffValues = (card: Staff): Values => ({ staff_name: card.staff_name, photo_url: card.photo_url, mobile: card.mobile })

/** The whole account in a reply, or null. A success status with anything less in it is not proof of anything. */
function readView(data: unknown): View | null {
  if (!isRecord(data)) return null
  const { business } = data
  if (data.role === 'owner' && typeof data.rounds_included === 'number' && isRecord(business) && BUSINESS_FIELDS.every((f) => isText(business[f]))
    && Array.isArray(data.staff) && data.staff.every(isStaff)) return data as OwnerView
  if (data.role === 'staff' && isText(data.business_name) && isStaff(data.card)) return data as StaffView
  return null
}

/** Is this the same account as before, and does it show the change that was asked for? */
function provesChange(action: string, extra: Extra, before: View, after: View): boolean {
  const has = (values: Values) => Object.entries(extra.fields ?? {}).every(([name, value]) => values[name] === (value.trim() || null))
  if (before.role === 'staff') return after.role === 'staff' && after.card.id === before.card.id && has(staffValues(after.card))
  if (after.role !== 'owner') return false
  if (action === 'issue_staff_link') return after.issued_for === extra.staff_id && typeof after.issued_link === 'string' && after.issued_link !== ''
  if (action === 'deactivate_staff') return after.staff.some((card) => card.id === extra.staff_id && card.status === 'deactivated')
  return has(after.business)
}

const DONE: Record<string, string> = {
  issue_staff_link: 'New link made. Any earlier link for this card has stopped working.',
  deactivate_staff: 'The card is deactivated.',
}
/** The change can be stored and only its answer lost, so none of these says that it was not saved. */
const UNCONFIRMED: Record<string, string> = {
  issue_staff_link: 'Something went wrong, so we cannot be sure a new link was made, and any earlier link may no longer work. Please try again for a new link.',
  deactivate_staff: 'Something went wrong, so we cannot be sure the card was deactivated. Please reload this page to check.',
}
const SAVE_UNCONFIRMED = 'Something went wrong, so we cannot be sure your change was saved. Please try again.'

/** Names each newer value a save would have replaced. */
function changedText(now: Values): string {
  const labels = new Map([...BUSINESS_LABELS, ...STAFF_LABELS])
  const list = Object.entries(now).map(([name, value]) => `${labels.get(name)} is now ${value ? `"${value}"` : 'blank'}`)
  return `Not saved. Someone changed these details after you opened this page: ${list.join('; ')}. What you typed is still here. Save again to replace them, or reload this page to keep them.`
}

/** The newer values in a 409 reply, or null when it does not name any. */
function readConflict(data: unknown, view: View): Values | null {
  const names = isRecord(data) && Array.isArray(data.conflicts) ? data.conflicts : []
  const values: Values = view.role === 'owner' ? view.business : staffValues(view.card)
  if (names.length === 0 || !names.every((name) => typeof name === 'string' && Object.hasOwn(values, name))) return null
  return Object.fromEntries((names as string[]).map((name) => [name, values[name]]))
}

export function ManageView() {
  const token = useSyncExternalStore(subscribeToFragment, tokenFromFragment, () => undefined)
  if (token === null) return <p className={m.note} role="alert">This page opens from your private link. Check your email, or ask the account owner for a new one.</p>
  // One account per link: the key starts again for a new link, so one account's details never meet another's token.
  return <ManageAccount key={token ?? ''} token={token} />
}

/** token is undefined only while the page is rendered on the server. */
function ManageAccount({ token }: { token: string | undefined }) {
  const [view, setView] = useState<View | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [canRetry, setCanRetry] = useState(false)
  const messageRef = useRef<HTMLParagraphElement>(null)
  const [saving, setSaving] = useState(false)
  const busy = useRef(false)

  const call = useCallback(async (action: string, extra: Extra, before: View | null): Promise<Outcome> => {
    const failed: Outcome = { saved: false }
    // One request at a time, with the forms locked: a second save, or typing during one, could be lost.
    if (!token || busy.current) return failed
    busy.current = true
    setSaving(true)
    setMessage(null)
    const unconfirmed = () => {
      setMessage(before ? UNCONFIRMED[action] ?? SAVE_UNCONFIRMED : TRY_AGAIN)
      // The link on screen may have just been ended, so it is no longer one to send.
      if (UNCONFIRMED[action] && before?.role === 'owner' && before.issued_for === extra.staff_id) {
        setView({ ...before, issued_link: undefined, issued_for: undefined })
      }
      return failed
    }
    try {
      const res = await fetch('/api/cards/manage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, action, ...extra }),
      })
      const data: unknown = await res.json().catch(() => null)
      const next = res.status === 200 || res.status === 409 ? readView(data) : null
      if (res.status === 200 && next && (!before || provesChange(action, extra, before, next))) {
        setView(next)
        if (before) setMessage(DONE[action] ?? 'Saved.')
        return { saved: true }
      }
      const now = res.status === 409 && next && next.role === before?.role ? readConflict(data, next) : null
      if (now) {
        setView(next)
        setMessage(changedText(now))
        return { saved: false, now }
      }
      // Only a temporary failure: pressing again cannot help a link that is not valid.
      setCanRetry(res.ok || res.status === 429 || res.status >= 500)
      const error = isRecord(data) ? data.error : undefined
      if (res.status === 429) setMessage(TOO_MANY)
      else if ([400, 403, 404].includes(res.status) && isManageRefusal(error)) {
        setMessage(error)
        // The link has been ended or replaced: nothing on this page can be saved any more.
        if (res.status === 404 && error === INVALID_LINK) setView(null)
      } else return unconfirmed()
      return failed
    } catch {
      setCanRetry(true)
      if (before) return unconfirmed()
      setMessage('Could not reach us. Check your connection and try again.')
      return failed
    } finally {
      busy.current = false
      setSaving(false)
    }
  }, [token])

  useEffect(() => {
    void call('load', {}, null)
  }, [call])

  // The buttons sit below the message, so on a phone the answer to a save would appear off screen. A new staff link is
  // the exception: it appears beside its button and is shown only once, so the page stays there.
  const answered = view !== null && message !== null
  const showsNewLink = message === DONE.issue_staff_link && view?.role === 'owner' && Boolean(view.issued_link)
  useEffect(() => {
    if (answered && !showsNewLink) messageRef.current?.scrollIntoView({ block: 'center' })
  }, [answered, showsNewLink])

  const act: Call = (action, extra) => call(action, extra, view)
  return (
    <div className={m.panel} aria-busy={saving}>
      {message ? <p ref={messageRef} className={m.message} role="status">{message}</p> : null}
      {!view && message && canRetry ? (
        <button type="button" className={m.primary} disabled={saving} onClick={() => void act('load', {})}>Try again</button>
      ) : null}
      {view ? (
        <fieldset className={m.lock} disabled={saving}>
          {view.role === 'owner'
            ? <OwnerPanel view={view} call={act} />
            : <StaffPanel view={view} call={act} />}
        </fieldset>
      ) : null}
      {!view && !message ? <p className={m.note}>Opening your card&hellip;</p> : null}
    </div>
  )
}
