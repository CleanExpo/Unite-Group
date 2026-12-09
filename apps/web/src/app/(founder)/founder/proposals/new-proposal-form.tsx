'use client'

import { useActionState, useId } from 'react'

import { createProposalAction, type FounderFormState } from './actions'
import s from './proposals.module.css'

export function NewProposalForm() {
  const id = useId()
  const [state, action, pending] = useActionState<FounderFormState, FormData>(createProposalAction, null)
  return (
    <section className={s.panel} aria-labelledby={`${id}-t`}>
      <h2 id={`${id}-t`}>New proposal</h2>
      <form action={action} className={s.form}>
        <div className={s.grid2}>
          <label className={s.field} htmlFor={`${id}-tenant`}>
            Client portal name
            <span className={s.hint}>The tenant name from their invite code, for example acme-demo.</span>
            <input id={`${id}-tenant`} name="tenantSlug" required pattern="[a-z0-9-]{1,64}" maxLength={64} />
          </label>
          <label className={s.field} htmlFor={`${id}-slug`}>
            Proposal short name
            <span className={s.hint}>Lower-case letters, numbers and dashes, for example quote-speed.</span>
            <input id={`${id}-slug`} name="slug" required pattern="[a-z0-9-]{1,64}" maxLength={64} />
          </label>
        </div>
        <div className={s.row}>
          <button type="submit" className={s.button} disabled={pending}>{pending ? 'Creating…' : 'Create draft'}</button>
          {state?.ok && state.id && <a className={s.secondary} href={`/founder/proposals/${state.id}`}>Open the draft</a>}
        </div>
        {state && <p role={state.ok ? 'status' : 'alert'} className={state.ok ? s.ok : s.error}>{state.message}</p>}
      </form>
    </section>
  )
}
