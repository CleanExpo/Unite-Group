import type { Metadata } from 'next'

import '@/styles/public-tokens.css'

import s from '../order/order.module.css'
import r from './thanks.module.css'
import { ThanksFilm } from './thanks-film'
import { IntakeForm } from './intake-form'
import { checkoutSessionId } from './session-id'
import { noIndexPageMetadata } from '@/lib/page-metadata'
import { readReturnSession } from '@/lib/cards/checkout'

export const metadata: Metadata = noIndexPageMetadata({
  path: '/cards/thanks',
  title: 'Thank you | Unite Group',
  description: 'Send the details for your living business card.',
})

type SearchParams = Record<string, string | string[] | undefined>

/**
 * Where the payment links send a buyer after paying (see docs/guides/card-payment-links.md). Stripe puts the
 * checkout session id in the URL; the form posts it with the details so they land on the right order.
 */
export default async function CardThanksPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const reference = checkoutSessionId(await searchParams)
  // UNI-3855: what was bought and whether it is paid come from Stripe's session, never from the URL. A staff-card
  // payment gets its own confirmation (the intake form would attach a film brief to the add-on order). A delayed
  // payment still processing gets no form: its order is written only when the payment settles. If Stripe cannot be
  // read, the page behaves as it always has (the intake route still refuses an order that does not exist).
  const session = reference ? await readReturnSession(reference) : null
  const staffCards = session?.tier === 'extra'
  const processing = session?.payment === 'processing'
  return (
    <div className={`${s.page} ${r.page}`}>
      <header className={s.header}>
        <div className={`${s.wrap} ${s.headerRow}`}>
          <span className={s.wordmark}>UNITE GROUP</span>
        </div>
      </header>
      <main className={`${s.wrap} ${r.layout}`}>
        <section className={r.receipt}>
          <div className={r.check} aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22"><path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </div>
          <p className={s.eyebrow}>LIVING BUSINESS CARD</p>
          <h1 className={s.title}>Thank you</h1>
          {processing ? (
            <div data-state="payment-processing">
              <p className={s.lead}>Your payment is still being processed by your bank.</p>
              <p className={s.buyLine}>
                {staffCards
                  ? 'Once it clears, the staff cards are added to the Business Pack account that uses the email you paid with.'
                  : 'Once it clears, we email you to ask for the details for your card. There is nothing more to do now.'}
              </p>
              <p className={`${s.buyLine} ${r.reference}`}>Order reference: {reference}</p>
            </div>
          ) : staffCards ? (
            <div data-state="staff-cards-paid">
              <p className={s.lead}>Your staff card payment came through.</p>
              <p className={s.buyLine}>
                Staff cards are added to the Business Pack account that uses the email you paid with. You then send each staff
                member their own link, and they add their own name, photo and mobile.
              </p>
              <p className={s.buyLine}>
                If you paid with a different email, reply to your payment receipt email and we will link them for you.
              </p>
            </div>
          ) : reference ? (
            <>
              <p className={s.lead}>Thank you. Once your payment is confirmed, tell us what goes on your card. We will take it from here.</p>
              <p className={`${s.buyLine} ${r.reference}`}>Order reference: {reference}</p>
              <div className={r.panel}>
                <IntakeForm reference={reference} />
              </div>
            </>
          ) : (
            <p className={s.lead}>
              This page did not get your order reference. If you have paid, please reply to your payment receipt email and we will
              sort it out.
            </p>
          )}
        </section>
        <aside className={r.stage} aria-hidden="true">
          <div className={r.card}>
            <ThanksFilm className={r.video} />
            <span className={r.sheen} />
          </div>
        </aside>
      </main>
    </div>
  )
}
