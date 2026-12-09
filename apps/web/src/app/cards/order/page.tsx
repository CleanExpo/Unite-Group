import type { Metadata } from 'next'

import { loadPreferredEdition } from '@/lib/design-feedback/preferred'
import { publicPageMetadata } from '@/lib/page-metadata'

import { cleanRef, ORDER_HERO_POSTER, resolveEdition } from '../editions'
import { OrderView } from './order-view'

export const revalidate = 300

export const metadata: Metadata = publicPageMetadata({
  path: '/cards/order',
  title: 'Order a video business card | Unite-Group Nexus',
  description:
    'Order a living video business card for Australia and New Zealand. Pick an edition, send your logo and contact details, approve a private proof, then share by QR or link.',
})

type SearchParams = Record<string, string | string[] | undefined>

export default async function CardOrderPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams
  // Any ?edition= present is the caller's choice (unknown values still mean nothing chosen).
  // Only with no ?edition= do we start on the film past clients approved most (design-lessons
  // loop, UNI-3017); null keeps the old default when the loop is dormant.
  const asked = Array.isArray(params.edition) ? params.edition.length > 0 : Boolean(params.edition)
  const edition = asked ? (resolveEdition(params.edition)?.name ?? null) : await loadPreferredEdition()
  return (
    <>
      <link rel="preload" as="image" href={ORDER_HERO_POSTER} fetchPriority="high" />
      <OrderView edition={edition} referrer={cleanRef(params.ref)} />
    </>
  )
}
