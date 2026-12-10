/**
 * Shown beside every pay button: the terms (section 1.2) say the card is sold by CARSI Pty Ltd, which takes the payment
 * (Phill, 10/12/2026). No statement descriptor string is promised.
 */
export const PAYMENT_ENTITY_LINE =
  'Unite-Group Business Card is sold by CARSI Pty Ltd, which takes your payment and appears on your statement.'

/** The seller line on Stripe's own checkout page, sent as the session's custom_text.submit message. Never rendered here. */
export const CHECKOUT_SELLER_TEXT = 'Sold by CARSI Pty Ltd.'
