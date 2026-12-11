import type { Metadata } from 'next'

import { AcceptedRecord, ExpiredNotice, ProposalDocument } from '@/components/portal/proposal/proposal-document'
import { PrintButton } from '@/components/portal/proposal/print-button'
import { noIndexPageMetadata } from '@/lib/page-metadata'
import { clientProposalContext } from '@/lib/portal/proposals/server'
import { loadClientProposal, markProposalViewed } from '@/lib/portal/proposals/service'
import type { ClientProposal } from '@/lib/portal/proposals/types'

import { AccessPanel } from '../changes/access-panel'

import { AcceptForm } from './accept-form'
import s from './page.module.css'

// The client's proposal: the scope of work told as a case study, with one approve-and-sign button at the end.
// Read through her own session (row rules, aal2); drafts are never visible. A failed read is an error, never
// "no proposal yet". Expiry is decided here on the server with the same Brisbane-date rule the database applies.

export const dynamic = 'force-dynamic'

export const metadata: Metadata = noIndexPageMetadata({
  path: '/portal/proposal',
  title: 'Your proposal | Unite Group',
  description: 'The proposal and scope of work for your project.',
})

export default async function PortalProposalPage() {
  const { access, db } = await clientProposalContext()
  if (access.kind !== 'ok') {
    return (
      <main id="main" className={s.page}>
        <div className={s.wrap}><AccessPanel access={access} returnTo="/portal/proposal" /></div>
      </main>
    )
  }
  const result = await loadClientProposal(access, db)
  if (!result.ok) {
    return (
      <main id="main" className={s.page}>
        <div className={s.wrap}>
          <section className={s.empty}>
            <h1>Your proposal</h1>
            <p role="alert" className={s.err}>{result.message}</p>
            <a className={s.retry} href="/portal/proposal">Try again</a>
          </section>
        </div>
      </main>
    )
  }
  if (!result.proposal) {
    return (
      <main id="main" className={s.page}>
        <div className={s.wrap}>
          <section className={s.empty}>
            <h1>Your proposal</h1>
            <p>There is no proposal waiting for you yet. Your Unite Group contact will let you know when it is ready to read.</p>
            <a className={s.retry} href="/portal">Back to your portal</a>
          </section>
        </div>
      </main>
    )
  }
  const proposal = result.proposal
  if (proposal.status === 'sent' && !proposal.expired) await markProposalViewed(access, db, proposal.id)
  return (
    <main id="main" className={s.page}>
      <div className={s.wrap}>
        <PrintButton />
        <ProposalDocument
          scope={proposal.scope}
          presentation={proposal.presentation}
          validUntil={proposal.validUntil}
          revision={proposal.revision}
          sowUrl={proposal.sowUrl}
          accept={<AcceptSlot proposal={proposal} />}
        />
      </div>
    </main>
  )
}

function AcceptSlot({ proposal }: { proposal: ClientProposal }) {
  if (proposal.status === 'accepted') {
    return <AcceptedRecord name={proposal.acceptedName} role={proposal.acceptedRole} acceptedAt={proposal.acceptedAt} />
  }
  if (proposal.expired) return <ExpiredNotice validUntil={proposal.validUntil} />
  return <AcceptForm proposalId={proposal.id} revision={proposal.revision} />
}
