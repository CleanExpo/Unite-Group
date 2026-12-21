'use client'

import { useEffect, useRef, useState } from 'react'

import { LockedForm } from '@/components/public/locked-form'
import { reveal } from '@/lib/ui/reveal'
import { CollectionNotice } from '@/public/collection-notice'
import { submitEnquiryAction } from './actions'
import styles from './card.module.css'

export interface FallbackContact {
  phone: string | null
  email: string | null
}

type View =
  | { kind: 'idle' }
  | { kind: 'sending' }
  | { kind: 'error'; message: string; unconfirmed?: boolean }
  | { kind: 'received'; reference: string; ownerNotified: boolean }

export const RECIPIENT_LINE = 'Unite Group stores your message. The card owner is not notified yet.'
export const RECIPIENT_LINE_EMAILED = 'Unite Group stores your message and emails a copy to the card owner.'

/**
 * One enquiry. The reference number is shown only from a stored-row result; a failed or thrown call keeps what the
 * visitor typed and shows an error, never a receipt.
 */
export function EnquiryForm({
  slug, fallback, ownerAlerts = false,
}: { slug: string; fallback?: FallbackContact; ownerAlerts?: boolean }) {
  const [view, setView] = useState<View>({ kind: 'idle' })
  const [firstName, setFirstName] = useState('')
  const [ask, setAsk] = useState('')
  const [replyEmail, setReplyEmail] = useState('')
  const [consent, setConsent] = useState(false)
  const [website, setWebsite] = useState('') // honeypot: hidden from people, so only a script fills it
  const startedAt = useRef(0)
  useEffect(() => { startedAt.current = Date.now() }, [])

  async function onSubmit() {
    setView({ kind: 'sending' })
    try {
      const r = await submitEnquiryAction(slug, {
        firstName, ask, replyEmail: replyEmail || null, consent, website, startedAt: startedAt.current,
      })
      setView(r.ok
        ? { kind: 'received', reference: r.receipt.reference, ownerNotified: r.receipt.ownerNotified === true }
        : { kind: 'error', message: r.error, unconfirmed: r.unconfirmed })
    } catch {
      // The enquiry can be stored and only its answer lost (UNI-4176).
      setView({
        kind: 'error',
        message: 'The connection dropped, so we cannot be sure your enquiry was saved. Check your connection and try again.',
        unconfirmed: true,
      })
    }
  }

  if (view.kind === 'received') {
    return (
      <div className={styles.receipt} ref={reveal} role="status">
        <p>Saved. Reference: {view.reference}</p>
        {view.ownerNotified ? (
          <p>
            Next step: your enquiry is stored and we have emailed a copy to the card owner. For a faster answer use Call
            or Email above and quote this reference; use the same way to correct anything you sent.
          </p>
        ) : (
          <p>
            Next step: your enquiry is stored, but the business is not notified yet. For a faster answer use Call or
            Email above and quote this reference; use the same way to correct anything you sent.
          </p>
        )}
      </div>
    )
  }
  const telHref = fallback?.phone ? `tel:${fallback.phone.replace(/[^+\d]/g, '')}` : null
  return (
    <LockedForm className={styles.enquiry} busy={view.kind === 'sending'} onSubmit={onSubmit}>
      <label>
        Your first name
        <input name="firstName" value={firstName} onChange={(e) => setFirstName(e.target.value)} maxLength={60} required />
      </label>
      <label>
        What do you need?
        <textarea name="ask" value={ask} onChange={(e) => setAsk(e.target.value)} maxLength={2000} required />
      </label>
      <label>
        Reply email (optional)
        <input name="replyEmail" type="email" value={replyEmail} onChange={(e) => setReplyEmail(e.target.value)} maxLength={254} />
      </label>
      <div className={styles.trap} aria-hidden="true">
        {/* a non-semantic name, so browser and password-manager autofill leave it empty for real visitors */}
        <label>
          Leave this empty
          <input name="lc_extra" value={website} onChange={(e) => setWebsite(e.target.value)} tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      {/* UNI-3021: an owner email is promised only when the server can attempt one (ownerAlerts); the receipt then says
          whether it went. Fixed copy: the card's display name is free text, so it is never interpolated here. */}
      <p className={styles.recipient}>{ownerAlerts ? RECIPIENT_LINE_EMAILED : RECIPIENT_LINE}</p>
      <CollectionNotice form="card-profile-enquiry" tone="dark" />
      <label className={styles.consent}>
        <input type="checkbox" name="consent" checked={consent} onChange={(e) => setConsent(e.target.checked)} required />
        I agree to my details being used to reply to this enquiry
      </label>
      {view.kind === 'sending' ? <p role="status">Sending…</p> : null}
      {view.kind === 'error' ? (
        <div ref={reveal} role="alert">
          <p>{view.message}</p>
          {telHref || fallback?.email ? (
            <p>
              {view.unconfirmed ? 'You can also' : 'Your enquiry was not saved. You can still'} reach the business directly:{' '}
              {telHref ? <a href={telHref}>Call</a> : null}
              {telHref && fallback?.email ? ' or ' : null}
              {fallback?.email ? <a href={`mailto:${fallback.email}`}>Email</a> : null}
            </p>
          ) : null}
        </div>
      ) : null}
      <button type="submit">Send enquiry</button>
    </LockedForm>
  )
}
