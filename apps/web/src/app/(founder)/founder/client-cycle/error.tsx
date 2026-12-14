'use client'

export default function CycleError({
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <section role="alert">
      <h2>We couldn’t confirm the latest review.</h2>
      <p>Reload and check the recorded decisions before trying again.</p>
      <button type="button" onClick={reset}>
        Reload review
      </button>
    </section>
  )
}
