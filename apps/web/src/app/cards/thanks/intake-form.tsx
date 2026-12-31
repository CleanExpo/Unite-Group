'use client'

import { useState, type FormEvent } from 'react'

import { LockedForm } from '@/components/public/locked-form'
import { isIntakeRefusal } from '@/lib/card/intake-refusals'
import { LEAD_UNCONFIRMED, TOO_MANY } from '@/lib/leads/lead-reply'
import { reveal } from '@/lib/ui/reveal'
import { CollectionNotice } from '@/public/collection-notice'

import { EDITIONS } from '../editions'
import f from '../order/enquiry-form.module.css'
import s from '../order/order.module.css'

/** The /api/cards/intake body. No file goes with it: the buyer gives a link to their logo or replies to the receipt email. Exported so tests check the wire contract. */
export function buildIntakeBody(form: FormData, sessionId: string) {
  const value = (name: string) => String(form.get(name) ?? '').trim()
  return {
    session_id: sessionId,
    film: value('film'),
    name: value('name'),
    business: value('business'),
    email: value('email'),
    phone: value('phone'),
    contact_details: value('contact_details'),
    logo_link: value('logo_link'),
    brief: value('brief'),
    where_met: value('where_met'),
  }
}

type Status = { kind: 'idle' } | { kind: 'sending' } | { kind: 'sent' } | { kind: 'error'; message: string }

/**
 * UNI-3847. The buyer can land here before Stripe's webhook has written the order, and the intake route answers 404 until
 * it has. A 404 is retried after each of these waits (three retries, about 6 seconds in all); no other answer is retried.
 * The route gives the same 404 when the email is not the one paid with, so the final message covers both causes.
 */
export const INTAKE_RETRY_DELAYS_MS = [1500, 2000, 2500] as const
export const ORDER_NOT_FOUND_MESSAGE =
  'We could not find your payment yet. It may still be confirming, so please try again in a minute. Use the email you paid with, or reply to your payment receipt email with these details.'

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

export function IntakeForm({ reference }: { reference: string }) {
  const [status, setStatus] = useState<Status>({ kind: 'idle' })

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    const body = JSON.stringify(buildIntakeBody(new FormData(event.currentTarget), reference))
    setStatus({ kind: 'sending' })
    try {
      const post = () => fetch('/api/cards/intake', { method: 'POST', headers: { 'content-type': 'application/json' }, body })
      let res = await post()
      for (const delay of INTAKE_RETRY_DELAYS_MS) {
        if (res.status !== 404) break
        await wait(delay)
        res = await post()
      }
      if (res.status === 404) {
        setStatus({ kind: 'error', message: ORDER_NOT_FOUND_MESSAGE })
        return
      }
      const data = (await res.json().catch(() => null)) as { received?: unknown; error?: unknown } | null
      // The route says `received` once the details are stored: 201, or 202 when only its alert email failed. Any other
      // success status is not a receipt (UNI-4176).
      if ((res.status === 201 || res.status === 202) && data?.received === true) {
        setStatus({ kind: 'sent' })
        return
      }
      const refused = (res.status === 400 || res.status === 409) && isIntakeRefusal(data?.error) ? data.error : null
      setStatus({ kind: 'error', message: res.status === 429 ? TOO_MANY : refused ?? LEAD_UNCONFIRMED })
    } catch {
      setStatus({ kind: 'error', message: 'Could not reach us. Check your connection and try again.' })
    }
  }

  if (status.kind === 'sent') {
    return (
      <div ref={reveal} role="status" className={f.sent}>
        <p className={f.sentTitle}>Got it, thank you.</p>
        <p className={f.sentBody}>We will use these to make your card. If you did not give a logo link, please reply to your payment receipt email with your logo attached.</p>
      </div>
    )
  }

  return (
    <LockedForm busy={status.kind === 'sending'} onSubmit={onSubmit} className={f.form}>
      <div className={f.grid}>
        <div>
          <label htmlFor="name" className={f.label}>Your name</label>
          <input id="name" name="name" required maxLength={120} autoComplete="name" className={f.field} />
        </div>
        <div>
          <label htmlFor="business" className={f.label}>Business name</label>
          <input id="business" name="business" maxLength={120} autoComplete="organization" className={f.field} />
          {/* A new tab, so following the link does not lose what the buyer has typed. */}
          <p className={f.hint}>
            One card per person;{' '}
            <a href="/cards/order#extra-business" target="_blank" rel="noopener">staff cards are A$199 each</a>
          </p>
        </div>
        <div className={f.wide}>
          <label htmlFor="email" className={f.label}>Email (the one you paid with)</label>
          <input id="email" name="email" type="email" required maxLength={254} autoComplete="email" className={f.field} />
        </div>
        <div className={f.wide}>
          <label htmlFor="phone" className={f.label}>Phone number for your card (optional)</label>
          {/* No maxLength: it would cut the end off a long number without a word. The route checks the whole number and says if it is too long. */}
          <input id="phone" name="phone" type="tel" autoComplete="tel" className={f.field} />
        </div>
        <div className={f.wide}>
          <label htmlFor="film" className={f.label}>Which film did you choose?</label>
          <select id="film" name="film" required defaultValue="" className={f.field}>
            <option value="" disabled>Choose a film</option>
            {EDITIONS.map((e) => (
              <option key={e.name} value={e.name}>{e.label}</option>
            ))}
            <option value="made-for-you">Business Pack (we make one for your business)</option>
          </select>
        </div>
        <div className={f.wide}>
          <label htmlFor="contact_details" className={f.label}>Contact details to show at the end of the film</label>
          <textarea id="contact_details" name="contact_details" required rows={3} maxLength={500} placeholder="Name, title, phone, email, website" className={f.field} />
        </div>
        <div className={f.wide}>
          <label htmlFor="logo_link" className={f.label}>Link to your logo (optional)</label>
          <input id="logo_link" name="logo_link" type="url" maxLength={500} placeholder="https://" className={f.field} />
          <p className={f.hint}>No link? Leave this blank and reply to your payment receipt email with your logo attached (PNG, SVG or JPEG).</p>
        </div>
        <div className={f.wide}>
          <label htmlFor="brief" className={f.label}>Business Pack only: a short brief (optional)</label>
          <textarea id="brief" name="brief" rows={4} maxLength={1500} placeholder="What your business does, and the feel you want" className={f.field} />
        </div>
        <div className={f.wide}>
          <label htmlFor="where_met" className={f.label}>Where did we meet? (optional)</label>
          <textarea id="where_met" name="where_met" rows={2} maxLength={500} className={f.field} />
        </div>
      </div>

      <CollectionNotice form="card-intake" tone="dark" />

      <div>
        <button type="submit" className={s.primary}>
          {status.kind === 'sending' ? 'Sending…' : 'Send my details'}
        </button>
        {status.kind === 'error' && <p ref={reveal} role="alert" className={f.alert}>{status.message}</p>}
      </div>
    </LockedForm>
  )
}
