'use client'

export default function CardOrdersError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div role="alert" style={{ padding: 24 }}>
      <p>Card orders could not load. Nothing was changed.</p>
      <button type="button" onClick={reset}>Try again</button>
    </div>
  )
}
