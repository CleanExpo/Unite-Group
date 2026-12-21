'use client'

import { useEffect, useRef, useSyncExternalStore, type ComponentProps, type FormEvent } from 'react'

const never = () => () => {}

type Props = Omit<ComponentProps<'form'>, 'method' | 'onSubmit' | 'ref'> & {
  /** True while the form is being sent. */
  busy: boolean
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}

/**
 * The form every public page uses (UNI-4176). Its boxes and buttons are locked until React has attached, and again while
 * it is being sent: anything typed then would be lost, because a sent form is replaced by its receipt. The lock has no
 * box of its own on the page (display: contents), so a form's layout does not change.
 *
 * Read the form's values in onSubmit BEFORE setting the state that makes it busy: a locked box is left out of FormData.
 */
export function LockedForm({ busy, onSubmit, children, ...form }: Props) {
  // False in the page the server sends and until React has attached; true from then on.
  const ready = useSyncExternalStore(never, () => true, () => false)
  const formRef = useRef<HTMLFormElement>(null)
  const lockRef = useRef<HTMLFieldSetElement>(null)
  const focused = useRef<Element | null>(null)

  useEffect(() => {
    if (!busy) return
    // Boxes that join the form by its id sit outside the lock: the film choice on /cards/order.
    const outside = [...(formRef.current?.elements ?? [])].filter(
      (el): el is HTMLInputElement => 'disabled' in el && !el.disabled && !lockRef.current?.contains(el),
    )
    for (const el of outside) el.disabled = true
    return () => {
      for (const el of outside) el.disabled = false
      // A locked box loses the focus, so a refused form gives it back.
      const before = focused.current
      if (before instanceof HTMLElement && before.isConnected && document.activeElement === document.body) {
        before.focus({ preventScroll: true })
      }
    }
  }, [busy])

  return (
    <form
      {...form}
      ref={formRef}
      method="post"
      onSubmit={(event) => {
        event.preventDefault()
        if (busy) return
        focused.current = document.activeElement
        onSubmit(event)
      }}
    >
      <fieldset ref={lockRef} className="contents" disabled={!ready || busy}>{children}</fieldset>
    </form>
  )
}
