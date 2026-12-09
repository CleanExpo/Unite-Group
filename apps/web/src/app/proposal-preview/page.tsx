import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { AcceptedRecord, ExpiredNotice, ProposalDocument, proposalStyles as s } from '@/components/portal/proposal/proposal-document'
import { PrintButton } from '@/components/portal/proposal/print-button'
import { documentsToFields } from '@/lib/portal/proposals/editor-codec'
import { brisbaneToday } from '@/lib/portal/proposals/format'
import { readPresentation, readScope } from '@/lib/portal/proposals/validate'

import { ProposalEditor } from '../(founder)/founder/proposals/[id]/editor'
import founderStyles from '../(founder)/founder/proposals/proposals.module.css'
import { AcceptForm } from '../(portal)/portal/proposal/accept-form'

import { SAMPLE_PRESENTATION, SAMPLE_SCOPE } from './sample'

// Development only: the proposal cards with a labelled layout sample, so the page can be checked in a browser at
// 390, 768 and 1440 wide without a database. Returns 404 in production. ?state=open|accepted|expired|editor (editor = the founder
// editor filled with the sample; its buttons need a database and are not wired here).

export const dynamic = 'force-dynamic'

// Plain metadata on purpose: the shared public-page helper pulls in the public site navigation, which this
// development-only page has no use for.
export const metadata: Metadata = {
  title: 'Proposal layout sample | Unite Group',
  description: 'Development-only layout sample.',
  robots: { index: false, follow: false },
}

function addDays(ymd: string, days: number): string {
  const d = new Date(`${ymd}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

export default async function ProposalPreviewPage({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { state } = await searchParams
  const today = brisbaneToday()
  const validUntil = state === 'expired' ? addDays(today, -3) : addDays(today, 21)
  if (state === 'editor') {
    return (
      <main id="main" className={founderStyles.page}>
        <p className={s.banner} role="note">Layout sample for development. Not a real client, figure or proposal.</p>
        <h1 className={founderStyles.title}>{SAMPLE_PRESENTATION.title}</h1>
        <ProposalEditor id="00000000-0000-0000-0000-000000000000" initial={documentsToFields(readScope(SAMPLE_SCOPE), readPresentation(SAMPLE_PRESENTATION), validUntil)} />
      </main>
    )
  }
  const accept = state === 'accepted'
    ? <AcceptedRecord name="Named client signer" role="Operations manager" acceptedAt={new Date().toISOString()} />
    : state === 'expired' ? <ExpiredNotice validUntil={validUntil} />
      : <AcceptForm proposalId="00000000-0000-0000-0000-000000000000" revision={1} />
  return (
    <main id="main" className={s.screen}>
      <PrintButton />
      <ProposalDocument
        scope={readScope(SAMPLE_SCOPE)}
        presentation={readPresentation(SAMPLE_PRESENTATION)}
        validUntil={validUntil}
        revision={1}
        sowUrl={state === 'accepted' ? 'https://example.com/statement-of-work' : null}
        accept={accept}
        banner={<p className={s.banner} role="note">Layout sample for development. Not a real client, figure or proposal.</p>}
      />
    </main>
  )
}
