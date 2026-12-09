import { notFound } from 'next/navigation'

import { noIndexPageMetadata } from '@/lib/page-metadata'
import { formatAuDate, formatPlainDate, stallNote } from '@/lib/portal/proposals/format'
import { founderProposalContext } from '@/lib/portal/proposals/server'
import { FOUNDER_LIST_CAP, listFounderProposals } from '@/lib/portal/proposals/service'

import { NewProposalForm } from './new-proposal-form'
import s from './proposals.module.css'

// Founder tool: write the scope of work and the client proposal, send it to the client's portal, see who has not
// opened or accepted, and record the SOW and first invoice that follow acceptance. Reads only the founder's own rows.

export const dynamic = 'force-dynamic'

export const metadata = noIndexPageMetadata({
  path: '/founder/proposals',
  title: 'Proposals | Unite Group',
  description: 'Private founder workspace: client proposals and scope of work.',
})

const STATUS_LABEL = { draft: 'Draft', sent: 'Sent', accepted: 'Accepted', withdrawn: 'Withdrawn' } as const

export default async function FounderProposalsPage() {
  const ctx = await founderProposalContext()
  if (!ctx) notFound()
  const result = await listFounderProposals(ctx.db, ctx.founderId)
  return (
    <main className={s.page}>
      <h1 className={s.title}>Proposals</h1>
      <p className={s.lead}>
        Each proposal carries the scope of work: a numeric objective, acceptance tests with a pass mark and a named signer,
        and the change process. When the client accepts it on their portal, the scope locks. Then record the SOW and the
        first milestone invoice here.
      </p>
      <NewProposalForm />
      <section className={s.panel} aria-labelledby="list-title">
        <h2 id="list-title">All proposals</h2>
        {!result.ok ? <p role="alert" className={s.error}>{result.message}</p>
          : result.proposals.length === 0 ? <p className={s.note}>No proposals yet. Create the first one above.</p> : (
            <>
              <table className={s.table}>
                <thead><tr><th scope="col">Proposal</th><th scope="col">Client</th><th scope="col">Status</th><th scope="col">Valid until</th><th scope="col">Updated</th></tr></thead>
                <tbody>
                  {result.proposals.map((p) => {
                    const stall = stallNote(p)
                    return (
                      <tr key={p.id}>
                        <td><a href={`/founder/proposals/${p.id}`}>{p.presentation.title || p.scope.projectName || p.slug}</a></td>
                        <td>{p.tenantSlug}</td>
                        <td><span className={s.status}>{STATUS_LABEL[p.status]} · v{p.revision}</span>{stall && <span className={s.stall}>{stall}</span>}</td>
                        <td>{formatPlainDate(p.validUntil)}</td>
                        <td>{formatAuDate(p.updatedAt)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              {result.truncated && <p className={s.note}>Showing the newest {FOUNDER_LIST_CAP}. Older proposals are not listed here.</p>}
            </>
          )}
      </section>
    </main>
  )
}
