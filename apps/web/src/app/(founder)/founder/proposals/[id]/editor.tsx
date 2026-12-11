'use client'

import { useId, useState, useTransition } from 'react'

import type { EditorFields } from '@/lib/portal/proposals/editor-codec'
import { objectiveProblem } from '@/lib/portal/proposals/validate'

import { saveDraftAction, sendProposalAction, type FounderFormState } from '../actions'
import s from '../proposals.module.css'

type Field = { name: string; label: string; hint?: string; kind?: 'line' | 'text' | 'date' }
const GROUPS: { legend: string; fields: Field[] }[] = [
  { legend: 'The result', fields: [
    { name: 'projectName', label: 'Project name' },
    { name: 'objective', label: 'Objective, with a number', hint: 'One sentence, for example: cut quote turnaround from 5 days to 2.' },
    { name: 'baselineMeasure', label: 'Baseline: what is measured', hint: 'Measured on the client data before targets are promised.' },
    { name: 'baselineMethod', label: 'Baseline: how it is measured' },
    { name: 'baselineTakenOn', label: 'Baseline taken on', kind: 'date' },
  ] },
  { legend: 'Scope', fields: [
    { name: 'inScope', label: 'In scope', hint: 'One item per line.', kind: 'text' },
    { name: 'outOfScope', label: 'Out of scope', hint: 'One per line. The human-review line is always kept.', kind: 'text' },
    { name: 'deliverables', label: 'Deliverables', hint: 'One per line: name | how the client inspects it', kind: 'text' },
    { name: 'assumptions', label: 'Assumptions', hint: 'One per line. If one proves false, the work is re-scoped.', kind: 'text' },
  ] },
  { legend: 'How it is proven', fields: [
    { name: 'testSet', label: 'Agreed test set' },
    { name: 'passMark', label: 'Pass mark', hint: 'A number, for example 95% of 40 test quotes.' },
    { name: 'mustPass', label: 'Must-pass checks', hint: 'One per line.', kind: 'text' },
    { name: 'signOffName', label: 'Signs off: name' },
    { name: 'signOffRole', label: 'Signs off: role' },
  ] },
  { legend: 'Plan', fields: [
    { name: 'milestones', label: 'Milestones', hint: 'One per line: name | YYYY-MM-DD | what is shown', kind: 'text' },
    { name: 'dependencies', label: 'Dependencies and access', hint: 'One per line: what | who | YYYY-MM-DD', kind: 'text' },
    { name: 'risks', label: 'Risks', hint: 'One per line: risk | mitigation', kind: 'text' },
  ] },
  { legend: 'People, data and support', fields: [
    { name: 'handoverName', label: 'Handover owner: name' }, { name: 'handoverRole', label: 'Handover owner: role' },
    { name: 'clientContactName', label: 'Client contact: name' }, { name: 'clientContactRole', label: 'Client contact: role' },
    { name: 'uniteContactName', label: 'Unite contact: name' }, { name: 'uniteContactRole', label: 'Unite contact: role' },
    { name: 'reportingCadence', label: 'Reporting cadence', hint: 'For example: written update every Friday.' },
    { name: 'privacyData', label: 'Personal information involved' },
    { name: 'privacyHandling', label: 'How it is handled', hint: 'Under the Australian Privacy Principles: where it is stored, who sees it, when it is deleted.', kind: 'text' },
    { name: 'supportPeriod', label: 'Support after handover: period' }, { name: 'supportCovers', label: 'Support: what it covers' },
    { name: 'brandAssets', label: 'Brand and assets needed' }, { name: 'consent', label: 'Consent needed', hint: 'For example: written consent for staff photos.' },
    { name: 'changeProcess', label: 'Change process', kind: 'text' },
  ] },
  { legend: 'Proposal page', fields: [
    { name: 'title', label: 'Title' }, { name: 'promise', label: 'One-line promise' },
    { name: 'cover', label: 'Cover photo', hint: 'One line: /path/on/this/site.webp | alt text | credit | source. Self-hosted images only.' },
    { name: 'resultHeadline', label: 'Result headline' },
    { name: 'tiles', label: 'Number tiles (2 or 3)', hint: 'One per line: value | label | where the number comes from. No basis, not shown.', kind: 'text' },
    { name: 'findingsText', label: 'What we found', kind: 'text' },
    { name: 'findingsPhotos', label: 'Photos for what we found', hint: 'One per line: /path.webp | alt | credit | source', kind: 'text' },
    { name: 'evidence', label: 'Evidence (real delivered work only)', hint: 'One per line: title | figure | source | optional photo path | alt | credit | photo source. No source, not shown.', kind: 'text' },
    { name: 'team', label: 'Team', hint: 'One per line: name | role', kind: 'text' },
    { name: 'amountAud', label: 'Investment, AUD, GST exclusive', hint: 'Numbers only, for example 18500.' },
    { name: 'paymentNote', label: 'Payment note', hint: 'For example: three milestone invoices, as set out in the SOW.' },
    { name: 'termsSummary', label: 'Terms in brief', hint: 'One per line. The SOW holds the full terms.', kind: 'text' },
    { name: 'validUntil', label: 'Valid until', kind: 'date' },
  ] },
]

export function ProposalEditor({ id, initial }: { id: string; initial: EditorFields }) {
  const uid = useId()
  const [fields, setFields] = useState<EditorFields>(initial)
  const [state, setState] = useState<FounderFormState>(null)
  const [pending, start] = useTransition()
  const objectiveNote = objectiveProblem((fields.objective ?? '').trim())
  const set = (name: string, value: string) => setFields((f) => ({ ...f, [name]: value }))

  return (
    <form className={s.form} onSubmit={(e) => { e.preventDefault(); start(async () => setState(await saveDraftAction(id, fields))) }}>
      {GROUPS.map((g) => (
        <fieldset key={g.legend} className={`${s.panel} ${s.fieldset}`}>
          <legend>{g.legend}</legend>
          <div className={s.grid2}>
            {g.fields.map((f) => {
              const fid = `${uid}-${f.name}`
              return (
                <label key={f.name} className={s.field} htmlFor={fid}>
                  {f.label}
                  {f.hint && <span className={s.hint}>{f.hint}</span>}
                  {f.kind === 'text'
                    ? <textarea id={fid} value={fields[f.name] ?? ''} onChange={(e) => set(f.name, e.target.value)} rows={4} />
                    : <input id={fid} type={f.kind === 'date' ? 'date' : 'text'} value={fields[f.name] ?? ''} onChange={(e) => set(f.name, e.target.value)} />}
                  {f.name === 'objective' && objectiveNote && <span role="note" className={s.warn}>{objectiveNote}</span>}
                </label>
              )
            })}
          </div>
        </fieldset>
      ))}
      <div className={s.row}>
        <button type="submit" className={s.button} disabled={pending}>{pending ? 'Saving…' : 'Save draft'}</button>
        <a className={s.secondary} href={`/founder/proposals/${id}/preview`}>Preview as the client</a>
        <button type="button" className={s.secondary} disabled={pending}
          onClick={() => start(async () => {
            const saved = await saveDraftAction(id, fields)
            setState(saved?.ok ? await sendProposalAction(id) : saved)
          })}>
          Save and send to the client
        </button>
      </div>
      {state && <p role={state.ok ? 'status' : 'alert'} className={state.ok ? s.ok : s.error}>{state.message}</p>}
      {state?.problems && <ul className={s.problems}>{state.problems.map((p) => <li key={p}>{p}</li>)}</ul>}
    </form>
  )
}
