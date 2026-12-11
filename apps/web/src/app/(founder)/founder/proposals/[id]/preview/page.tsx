import { notFound } from 'next/navigation'

import { AcceptedRecord, ExpiredNotice, ProposalDocument, proposalStyles } from '@/components/portal/proposal/proposal-document'
import { PrintButton } from '@/components/portal/proposal/print-button'
import { noIndexPageMetadata } from '@/lib/page-metadata'
import { founderProposalContext } from '@/lib/portal/proposals/server'
import { getFounderProposal } from '@/lib/portal/proposals/service'

export const dynamic = 'force-dynamic'

export const metadata = noIndexPageMetadata({
  path: '/founder/proposals',
  title: 'Proposal preview | Unite Group',
  description: 'Private founder workspace: proposal preview.',
})

/** The founder sees exactly the cards the client sees, with a banner and no live accept button. */
export default async function FounderProposalPreview({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await founderProposalContext()
  if (!ctx) notFound()
  const { id } = await params
  const result = await getFounderProposal(ctx.db, ctx.founderId, id)
  if (!result.ok) return <main className={proposalStyles.screen}><p role="alert" className={proposalStyles.error}>{result.message}</p></main>
  const p = result.proposal
  if (!p) notFound()
  const accept = p.status === 'accepted'
    ? <AcceptedRecord name={p.acceptedName} role={p.acceptedRole} acceptedAt={p.acceptedAt} />
    : p.expired ? <ExpiredNotice validUntil={p.validUntil} />
      : <p className={proposalStyles.body}>The client sees the approve-and-sign form here: full name, role, a confirm box and one button.</p>
  return (
    <main className={proposalStyles.screen}>
      <PrintButton />
      <ProposalDocument
        scope={p.scope} presentation={p.presentation} validUntil={p.validUntil} revision={p.revision} sowUrl={p.sowUrl}
        accept={accept}
        banner={<p className={proposalStyles.banner} role="note">Founder preview of a {p.status} proposal. The client cannot see this page.</p>}
      />
    </main>
  )
}
