'use client'

import { useEffect } from 'react'

import { captureClientError } from '@/lib/error-reporting'

import s from './page.module.css'

export default function PortalProposalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    captureClientError(error, { errorBoundary: 'portal-proposal', level: 'error' })
  }, [error])
  return (
    <main id="main" className={s.page}>
      <div className={s.wrap}>
        <section className={s.empty} role="alert">
          <h1>We could not open your proposal.</h1>
          <p>Please try again in a minute. Nothing was changed, and nothing was accepted.</p>
          <button type="button" className={s.retry} onClick={reset}>Try again</button>
        </section>
      </div>
    </main>
  )
}
