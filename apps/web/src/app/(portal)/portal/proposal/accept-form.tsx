'use client'

import { useActionState, useId } from 'react'

import s from '@/components/portal/proposal/proposal.module.css'

import { acceptProposalAction, type AcceptState } from './actions'

/** The one button on the page. Records the signer's name, role and the date; the revision ties it to what was shown. */
export function AcceptForm({ proposalId, revision }: { proposalId: string; revision: number }) {
  const id = useId()
  const [state, action, pending] = useActionState<AcceptState, FormData>(acceptProposalAction, null)
  if (state?.ok) return <p role="status" className={s.ok}>{state.message}</p>
  return (
    <form action={action} className={s.form}>
      <p className={s.body}>
        Accepting confirms the scope, the acceptance tests and the investment above on behalf of your business. We record
        your name, your role and today&apos;s date with this version of the proposal.
      </p>
      <input type="hidden" name="proposalId" value={proposalId} />
      <input type="hidden" name="revision" value={revision} />
      <label className={s.field} htmlFor={`${id}-name`}>
        Your full name
        <input id={`${id}-name`} name="name" autoComplete="name" required minLength={2} maxLength={120} />
      </label>
      <label className={s.field} htmlFor={`${id}-role`}>
        Your role
        <input id={`${id}-role`} name="role" autoComplete="organization-title" required minLength={2} maxLength={120} />
      </label>
      <label className={s.check}>
        <input type="checkbox" name="confirm" value="yes" required />
        <span>I am authorised to accept this proposal for my business.</span>
      </label>
      <button type="submit" className={s.button} disabled={pending}>{pending ? 'Recording…' : 'Approve and sign'}</button>
      {state && !state.ok && <p role="alert" className={s.error}>{state.message}</p>}
    </form>
  )
}
