'use client'

import s from '../proposals.module.css'

export default function FounderProposalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className={s.page}>
      <h1 className={s.title}>Proposal</h1>
      <p role="alert" className={s.error}>Could not load this proposal. Nothing was changed.</p>
      <div className={s.row}><button type="button" className={s.button} onClick={reset}>Try again</button></div>
    </main>
  )
}
