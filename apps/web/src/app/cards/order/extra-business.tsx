'use client'

import { useEffect, useState } from 'react'

import { CHECKOUT_PATH, MAX_STAFF_CARDS_PER_PAYMENT } from '@/lib/cards/products'

import { PAYMENT_ENTITY_LINE } from '../payment-entity'
import s from './extra-business.module.css'

const plural = (n: number) => `${n} staff ${n === 1 ? 'card' : 'cards'}`

/**
 * A nonce for one purchase attempt, or null when the browser has no Web Crypto at all (the link then goes without one:
 * no double-click protection, but the purchase still works). crypto.randomUUID is missing before Safari 15.4, which the
 * browserslist still supports, so it is feature-checked and getRandomValues (every supported browser) is the fallback.
 */
export function newPurchaseNonce(): string | null {
  if (typeof globalThis.crypto?.randomUUID === 'function') return globalThis.crypto.randomUUID()
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    return Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')
  }
  return null
}

/**
 * The staff-card add-on on the Business Pack tier (one card per staff member, no limit). It is a second payment. Through the
 * checkout route (UNI-3855) the count chosen here goes with the link, plus a nonce per purchase attempt so a double click
 * opens one session. A buyer who comes back through the back-forward cache (after paying, say) gets a fresh nonce, so a
 * second purchase of the same count is a new session, not Stripe's replay of the paid one. Through an old Payment Link
 * (fallback only) a URL takes no quantity, so the buyer sets it again on Stripe. At zero no link renders.
 */
export function ExtraBusiness({ link, priceAud }: { link: string; priceAud: number }) {
  const [quantity, setQuantity] = useState(0)
  const [nonce, setNonce] = useState(newPurchaseNonce)
  useEffect(() => {
    const renew = (e: PageTransitionEvent) => {
      if (e.persisted) setNonce(newPurchaseNonce())
    }
    window.addEventListener('pageshow', renew)
    return () => window.removeEventListener('pageshow', renew)
  }, [])
  const viaCheckout = link.startsWith(`${CHECKOUT_PATH}?`)
  // The checkout route accepts at most this many per payment; the selector stops there so it never builds a link the
  // route refuses. A legacy Payment Link sets its own limit on Stripe, so no cap is applied to it here.
  const atMax = viaCheckout && quantity >= MAX_STAFF_CARDS_PER_PAYMENT
  const query = new URLSearchParams({ quantity: String(quantity) })
  if (nonce) query.set('nonce', nonce)
  const href = viaCheckout ? `${link}&${query}` : link

  return (
    <div id="extra-business" role="group" aria-labelledby="extra-business-label" className={s.box} data-extra-business>
      <p id="extra-business-label" className={s.label}>
        Add staff cards, AUD {priceAud} each, GST included. One card per staff member, no limit, 3 rounds of changes each. You control the business details on every card; each staff member changes only their own name, photo and mobile.
      </p>
      <div className={s.stepper}>
        <button
          type="button"
          className={s.step}
          aria-label="One fewer staff card"
          disabled={quantity <= 0}
          onClick={() => setQuantity((q) => Math.max(0, q - 1))}
        >
          &minus;
        </button>
        <span className={s.count} aria-hidden="true">
          {quantity}
        </span>
        <span className={s.srOnly} aria-live="polite">
          {plural(quantity)} selected
        </span>
        <button
          type="button"
          className={s.step}
          aria-label="One more staff card"
          disabled={atMax}
          onClick={() => setQuantity((q) => (viaCheckout ? Math.min(MAX_STAFF_CARDS_PER_PAYMENT, q + 1) : q + 1))}
        >
          +
        </button>
      </div>
      {atMax ? (
        <p className={s.note} data-staff-max>
          {MAX_STAFF_CARDS_PER_PAYMENT} staff cards is the most in one payment. For more, pay for these, then come back and
          make another payment.
        </p>
      ) : null}
      {quantity > 0 ? (
        <div className={s.pay}>
          <p className={s.total}>
            {plural(quantity)}: AUD {priceAud * quantity}, GST included.
          </p>
          <a
            href={href}
            {...(viaCheckout ? { rel: 'nofollow' } : { target: '_blank', rel: 'noopener noreferrer' })}
            data-track="cta"
            data-track-label="order-extra-business"
            className={s.payLink}
          >
            Pay for {plural(quantity)}
          </a>
          <p className={s.note}>{PAYMENT_ENTITY_LINE}</p>
          <p className={s.note}>
            {viaCheckout
              ? 'This is a second payment, separate from your Business Pack, on Stripe’s secure checkout.'
              : `This is a second payment on Stripe and opens in a new tab. Set the quantity to ${quantity} there.`}
          </p>
        </div>
      ) : null}
    </div>
  )
}
