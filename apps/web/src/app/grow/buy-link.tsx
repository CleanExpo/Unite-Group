'use client'

import { useEffect, useState, type ReactNode } from 'react'

/** A plain link that works without JavaScript. A visitor who came through a client's own link keeps that code, however
 *  they open it: a click, a new tab, or a copied address. */
export function BuyLink({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  const [ref, setRef] = useState<string | null>(null)
  useEffect(() => { setRef(new URLSearchParams(window.location.search).get('ref')) }, [])
  const keep = href.startsWith('/') && ref !== null && /^[a-z0-9]{8,20}$/.test(ref)
  return <a href={keep ? `${href}&ref=${ref}` : href} className={className}>{children}</a>
}
