'use client'

import type { MouseEvent, ReactNode } from 'react'

/** A plain link that works without JavaScript. A visitor who came through a client's own link keeps that code. */
export function BuyLink({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  function keepReferral(event: MouseEvent<HTMLAnchorElement>) {
    const ref = new URLSearchParams(window.location.search).get('ref')
    if (!href.startsWith('/') || !ref || !/^[a-z0-9]{8,20}$/.test(ref)) return
    event.currentTarget.href = `${href}&ref=${ref}`
  }
  return <a href={href} onClick={keepReferral} className={className}>{children}</a>
}
