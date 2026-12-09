'use client'

import { useId, useState, useTransition } from 'react'

import { recordInvoiceAction, recordSowAction, withdrawProposalAction, type FounderFormState } from '../actions'
import s from '../proposals.module.css'

/** Controls once a proposal has left draft: withdraw a sent one; record the SOW and first invoice after acceptance. */
export function AfterSend({ id, status, sowUrl, invoiceRef }: {
  id: string; status: 'sent' | 'accepted' | 'withdrawn'; sowUrl: string | null; invoiceRef: string | null
}) {
  const uid = useId()
  const [sow, setSow] = useState(sowUrl ?? '')
  const [invoice, setInvoice] = useState(invoiceRef ?? '')
  const [state, setState] = useState<FounderFormState>(null)
  const [pending, start] = useTransition()
  const run = (fn: () => Promise<FounderFormState>) => start(async () => setState(await fn()))

  return (
    <section className={s.panel} aria-labelledby={`${uid}-t`}>
      <h2 id={`${uid}-t`}>{status === 'accepted' ? 'After acceptance' : 'This proposal is with the client'}</h2>
      {status === 'sent' && (
        <>
          <p className={s.note}>A sent proposal cannot be edited. Take it back to draft to change it: that makes a new version, and the client must accept the new one.</p>
          <div className={s.row}>
            <button type="button" className={s.button} disabled={pending} onClick={() => run(() => withdrawProposalAction(id, 'draft'))}>Back to draft to edit</button>
            <button type="button" className={s.secondary} disabled={pending} onClick={() => run(() => withdrawProposalAction(id, 'withdrawn'))}>Withdraw for good</button>
          </div>
        </>
      )}
      {status === 'accepted' && (
        <div className={s.grid2}>
          <div className={s.form}>
            <label className={s.field} htmlFor={`${uid}-sow`}>
              Statement of work link
              <span className={s.hint}>The https link to the SOW drafted from this scope (sow-draft standard terms).</span>
              <input id={`${uid}-sow`} type="url" value={sow} onChange={(e) => setSow(e.target.value)} />
            </label>
            <button type="button" className={s.button} disabled={pending} onClick={() => run(() => recordSowAction(id, sow))}>Record SOW</button>
          </div>
          <div className={s.form}>
            <label className={s.field} htmlFor={`${uid}-inv`}>
              First milestone invoice number
              <span className={s.hint}>Founder-only. The client never sees this field.</span>
              <input id={`${uid}-inv`} value={invoice} onChange={(e) => setInvoice(e.target.value)} />
            </label>
            <button type="button" className={s.button} disabled={pending} onClick={() => run(() => recordInvoiceAction(id, invoice))}>Record invoice</button>
          </div>
        </div>
      )}
      {status === 'withdrawn' && <p className={s.note}>Withdrawn. The client no longer sees it. Create a new proposal to start again.</p>}
      {state && <p role={state.ok ? 'status' : 'alert'} className={state.ok ? s.ok : s.error}>{state.message}</p>}
    </section>
  )
}
