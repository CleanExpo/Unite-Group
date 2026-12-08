'use server'

import { revalidatePath } from 'next/cache'

import { clientProposalContext } from '@/lib/portal/proposals/server'
import { acceptProposal } from '@/lib/portal/proposals/service'

// The client accepts. Identity and tenant come from the session only; the browser sends the proposal id, the revision
// it showed, and the signer's name and role. portal_accept_proposal() makes the final decision and writes the history.

export type AcceptState = { ok: boolean; message: string } | null

export async function acceptProposalAction(_prev: AcceptState, form: FormData): Promise<AcceptState> {
  const { access, db } = await clientProposalContext()
  const result = await acceptProposal(access, db, {
    proposalId: String(form.get('proposalId') ?? ''),
    revision: Number(form.get('revision')),
    name: String(form.get('name') ?? ''),
    role: String(form.get('role') ?? ''),
    confirmed: form.get('confirm') === 'yes',
  })
  if (!result.ok) return { ok: false, message: result.message }
  revalidatePath('/portal/proposal')
  return { ok: true, message: `Accepted. Thank you, ${result.acceptedName}. The scope is now locked.` }
}
