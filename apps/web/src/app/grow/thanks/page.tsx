import type { Metadata } from 'next'

import '@/styles/public-tokens.css'

import s from '@/app/cards/order/order.module.css'
import { noIndexPageMetadata } from '@/lib/page-metadata'

export const metadata: Metadata = noIndexPageMetadata({ path: '/grow/thanks', title: 'Thank you | Unite Group', description: 'What happens after you buy a package.' })

/** Fixed words only. Anyone can open this address, so it never says a payment was received: the welcome email does. */
export default function GrowThanksPage() {
  return (
    <div className={s.page}>
      <header className={s.header}><div className={`${s.wrap} ${s.headerRow}`}><span className={s.wordmark}>UNITE GROUP</span></div></header>
      <main className={s.wrap}>
        <h1 className={s.title}>Thank you</h1>
        <p className={s.lead}>Once Stripe confirms your payment, we email you a code that opens your portal. Look for it in the inbox of the address you paid with.</p>
        <p className={s.lead}>In your portal you tell us what you need and see where the work is up to. Nothing goes live until you have accepted it.</p>
        <p className={s.lead}>No email within an hour? Check your junk folder, then <a href="/contact">send us a message</a> and a person will sort it out.</p>
      </main>
    </div>
  )
}
