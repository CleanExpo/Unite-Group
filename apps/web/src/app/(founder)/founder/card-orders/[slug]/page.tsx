import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'

import { CardView } from '@/app/c/[slug]/card-view'
import { getOwnedCard } from '@/lib/card/published'
import { noIndexPageMetadata } from '@/lib/page-metadata'
import { createClient, getUser } from '@/lib/supabase/server'

import styles from '../card-orders.module.css'

export const dynamic = 'force-dynamic'

export const metadata = noIndexPageMetadata({
  title: 'Card preview | Unite Group',
  description: 'Private founder workspace: Card preview.',
  canonical: null,
})

/** The founder's preview of a card before it is public. Row level security returns only cards this founder owns. */
export default async function DraftCardPage({ params }: { params: Promise<{ slug: string }> }) {
  const user = await getUser()
  if (!user) redirect('/auth/login')
  const { slug } = await params
  const owned = await getOwnedCard(slug, await createClient(), user.id)
  if (!owned) notFound()
  return (
    <>
      <p className={styles.draft} data-card-state={owned.published ? 'published' : 'draft'}>
        <Link href="/founder/card-orders">Card orders</Link>
        {owned.published ? ' · Published' : ' · Draft: only you can see this. Its public address, QR code and Save contact do not work until it is published.'}
      </p>
      <div data-card-draft>
        <CardView card={owned.card} />
      </div>
    </>
  )
}
