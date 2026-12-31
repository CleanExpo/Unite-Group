'use client'

import s from './card-orders.module.css'

export default function CardOrdersError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div role="alert" className={s.notice}>
      <p>Card orders could not load. Nothing was changed.</p>
      <button type="button" onClick={reset}>Try again</button>
    </div>
  )
}
