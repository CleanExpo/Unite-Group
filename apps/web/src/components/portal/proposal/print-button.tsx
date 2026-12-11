'use client'

import s from './proposal.module.css'

/** Saves the proposal as a PDF through the browser's own print dialog, using the print rules in proposal.module.css. */
export function PrintButton() {
  return (
    <div className={s.toolbar}>
      <button type="button" className={s.print} onClick={() => window.print()}>Download PDF</button>
    </div>
  )
}
