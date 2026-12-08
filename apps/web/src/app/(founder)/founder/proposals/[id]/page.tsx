import { notFound } from 'next/navigation'

import { noIndexPageMetadata } from '@/lib/page-metadata'
import { documentsToFields } from '@/lib/portal/proposals/editor-codec'
import { formatAuDate, formatPlainDate, stallNote } from '@/lib/portal/proposals/format'
import { founderProposalContext } from '@/lib/portal/proposals/server'
import { getFounderProposal } from '@/lib/portal/proposals/service'

import s from '../proposals.module.css'

import { AfterSend } from './after-send'
import { ProposalEditor } from './editor'

export const dynamic = 'force-dynamic'

export const metadata = noIndexPageMetadata({
  path: '/founder/proposals',
  title: 'Edit proposal | Unite Group',
  description: 'Private founder workspace: edit a client proposal.',
})

export default async function FounderProposalPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await founderProposalContext()
  if (!ctx) notFound()
  const { id } = await params
  const result = await getFounderProposal(ctx.db, ctx.founderId, id)
  if (!result.ok) {
    return (
      <main className={s.page}>
        <h1 className={s.title}>Proposal</h1>
        <p role="alert" className={s.error}>{result.message}</p>
      </main>
    )
  }
  const p = result.proposal
  if (!p) notFound()
  const stall = stallNote(p)
  return (
    <main className={s.page}>
      <p className={s.note}><a href="/founder/proposals">All proposals</a></p>
      <h1 className={s.title}>{p.presentation.title || p.scope.projectName || p.slug}</h1>
      <p className={s.lead}>
        Client <strong>{p.tenantSlug}</strong> · {p.status} · version {p.revision} · valid until {formatPlainDate(p.validUntil)}
        {p.sentAt && <> · sent {formatAuDate(p.sentAt)}</>}
        {p.firstViewedAt && <> · opened {formatAuDate(p.firstViewedAt)}</>}
      </p>
      {stall && <p className={s.warn}>{stall}</p>}
      {p.status === 'accepted' && (
        <p className={s.ok}>Accepted by {p.acceptedName}, {p.acceptedRole}, on {p.acceptedAt ? formatAuDate(p.acceptedAt) : 'record'}. The scope is locked.</p>
      )}
      {p.status === 'draft'
        ? <ProposalEditor id={p.id} initial={documentsToFields(p.scope, p.presentation, p.validUntil)} />
        : (
          <>
            <p className={s.row}><a className={s.secondary} href={`/founder/proposals/${p.id}/preview`}>See it as the client does</a></p>
            <AfterSend id={p.id} status={p.status} sowUrl={p.sowUrl} invoiceRef={p.firstInvoiceRef} />
          </>
        )}
    </main>
  )
}
