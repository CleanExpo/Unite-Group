'use client'

import { useSyncExternalStore } from 'react'

const none = () => () => {}

/** Shown when Stripe could not open, so a buyer sent back here knows why and that nothing was charged. */
export function CheckoutNotice({ className }: { className?: string }) {
  const failed = useSyncExternalStore(none, () => new URLSearchParams(window.location.search).get('checkout') === 'unavailable', () => false)
  return failed ? <p role="status" className={className}>We could not open the payment page just now. You have not been charged. Please try again in a few minutes, or send us your details here.</p> : null
}
