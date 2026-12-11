'use client'

import s from './proposals.module.css'

export default function FounderProposalsError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className={s.page}>
      <h1 className={s.title}>Proposals</h1>
      <p role="alert" className={s.error}>Could not load proposals. Nothing was changed.</p>
      <div className={s.row}><button type="button" className={s.button} onClick={reset}>Try again</button></div>
    </main>
  )
}
