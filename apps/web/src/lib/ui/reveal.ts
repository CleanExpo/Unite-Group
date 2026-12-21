/**
 * Ref for a form's confirmation or refusal: brings it on screen when it appears (UNI-4191). A sent form is replaced by a
 * short message, so on a phone the page shrinks and the reader is left at the footer with no sign that it worked.
 */
export function reveal(el: HTMLElement | null) {
  el?.scrollIntoView?.({ block: 'center' })
}
