import Link from 'next/link'
import { redirect } from 'next/navigation'

import { CARD_TIERS } from '@/app/cards/order/order-view'
import { loadCardOrders, type CardOrderState } from '@/lib/card/order-list'
import { noIndexPageMetadata } from '@/lib/page-metadata'
import { createClient, getUser } from '@/lib/supabase/server'

import styles from './card-orders.module.css'

export const dynamic = 'force-dynamic'

export const metadata = noIndexPageMetadata({
  path: '/founder/card-orders',
  title: 'Card orders | Unite Group',
  description: 'Private founder workspace: Card orders.',
})

const STATE_LABEL: Record<CardOrderState, string> = {
  awaiting_details: 'Waiting for the buyer’s details',
  building: 'Details in, card not made yet. The system keeps trying',
  not_retried: 'Details in, no card. This is an old test order, so it is no longer retried',
  not_switched_on: 'Details in, no card. Making cards is not switched on yet',
  no_client: 'Draft ready, but no client is linked. The contact was deleted, or someone already has this email and Stripe did not confirm it',
  draft_ready: 'Draft ready',
}

export default async function CardOrdersPage() {
  const user = await getUser()
  if (!user) redirect('/auth/login')
  const orders = await loadCardOrders(await createClient(), user.id)
  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Card orders</h1>
      {orders.length === 0 ? (
        <p>No card has been ordered yet.</p>
      ) : (
        <ul className={styles.list}>
          {orders.map((o) => (
            <li key={o.id} className={styles.order} data-card-order={o.id} data-state={o.state}>
              <div>
                <p className={styles.name}>
                  {o.name}
                  {o.test ? <span className={styles.test}>Test payment</span> : null}
                </p>
                <p className={styles.meta}>
                  {[o.business, CARD_TIERS.find((t) => t.id === o.tier)?.name ?? o.tier, new Date(o.paidAt).toLocaleDateString('en-AU', { timeZone: 'Australia/Brisbane' })]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                <p className={styles.meta}>{STATE_LABEL[o.state]}</p>
              </div>
              <div className={styles.links}>
                {o.contactId ? <Link href={`/founder/contacts/${o.contactId}`}>Contact</Link> : null}
                {o.slug ? <Link href={`/founder/card-orders/${o.slug}`}>Draft card</Link> : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
