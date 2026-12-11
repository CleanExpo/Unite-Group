'use server'

import { revalidatePath } from 'next/cache'

import { fieldsToDocuments, type EditorFields } from '@/lib/portal/proposals/editor-codec'
import { founderProposalContext } from '@/lib/portal/proposals/server'
import {
  createProposal, recordFirstInvoice, recordSow, saveDraft, sendProposal, withdrawProposal,
} from '@/lib/portal/proposals/service'

// Founder-only. The proxy already turns away anyone not on the founder allow-list; each action checks again, because a
// server action is a POST endpoint of its own. Every write is scoped to the founder's own rows, and the database guard
// decides which columns may move in each status.

export type FounderFormState = { ok: boolean; message: string; problems?: string[]; id?: string } | null

const NOT_FOUNDER: FounderFormState = { ok: false, message: 'Only the founder can change proposals.' }

function done(id: string | null, message: string): FounderFormState {
  revalidatePath('/founder/proposals')
  if (id) revalidatePath(`/founder/proposals/${id}`)
  return { ok: true, message, ...(id ? { id } : {}) }
}

export async function createProposalAction(_prev: FounderFormState, form: FormData): Promise<FounderFormState> {
  const ctx = await founderProposalContext()
  if (!ctx) return NOT_FOUNDER
  const result = await createProposal(ctx.db, ctx.founderId, {
    tenantSlug: String(form.get('tenantSlug') ?? ''), slug: String(form.get('slug') ?? ''),
  })
  return result.ok ? done(result.id, 'Draft created.') : { ok: false, message: result.message }
}

export async function saveDraftAction(id: string, fields: EditorFields): Promise<FounderFormState> {
  const ctx = await founderProposalContext()
  if (!ctx) return NOT_FOUNDER
  const { scope, presentation } = fieldsToDocuments(fields)
  const result = await saveDraft(ctx.db, ctx.founderId, id, { scope, presentation, validUntil: fields.validUntil ?? '' })
  return result.ok ? done(id, 'Saved.') : { ok: false, message: result.message }
}

export async function sendProposalAction(id: string): Promise<FounderFormState> {
  const ctx = await founderProposalContext()
  if (!ctx) return NOT_FOUNDER
  const result = await sendProposal(ctx.db, ctx.founderId, id)
  if (result.ok) return done(id, 'Sent. The client sees it on their portal now.')
  return { ok: false, message: result.message, problems: 'problems' in result ? result.problems : undefined }
}

export async function withdrawProposalAction(id: string, to: 'draft' | 'withdrawn'): Promise<FounderFormState> {
  const ctx = await founderProposalContext()
  if (!ctx) return NOT_FOUNDER
  const result = await withdrawProposal(ctx.db, ctx.founderId, id, to)
  if (!result.ok) return { ok: false, message: result.message }
  return done(id, to === 'draft' ? 'Back to draft as a new version. The client no longer sees it.' : 'Withdrawn.')
}

export async function recordSowAction(id: string, url: string): Promise<FounderFormState> {
  const ctx = await founderProposalContext()
  if (!ctx) return NOT_FOUNDER
  const result = await recordSow(ctx.db, ctx.founderId, id, url)
  return result.ok ? done(id, 'Statement of work recorded.') : { ok: false, message: result.message }
}

export async function recordInvoiceAction(id: string, ref: string): Promise<FounderFormState> {
  const ctx = await founderProposalContext()
  if (!ctx) return NOT_FOUNDER
  const result = await recordFirstInvoice(ctx.db, ctx.founderId, id, ref)
  return result.ok ? done(id, 'First milestone invoice recorded.') : { ok: false, message: result.message }
}
