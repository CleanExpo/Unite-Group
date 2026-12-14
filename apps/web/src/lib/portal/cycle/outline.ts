import type { Cycle } from '@/lib/portal/cycle/cycle'
import { project } from '@/lib/portal/cycle/cycle'
import { prepareMonth, assessEvidence, day } from '@/lib/portal/cycle/monthly-evidence'
import { fieldsToDocuments, type EditorFields } from '@/lib/portal/proposals/editor-codec'
import { brisbaneToday } from '@/lib/portal/proposals/format'

export const sections = [
  [
    'Business result',
    [
      ['objective', 'What should change? Include the target for a measured result.'],
      ['inScope', 'Included this month'],
      ['outOfScope', 'Excluded this month'],
      ['baselineMeasure', 'Starting result'],
      ['baselineTakenOn', 'Date measured', 'date'],
      ['baselineMethod', 'How it was measured'],
    ],
  ],
  [
    'Who does what',
    [
      ['uniteContactName', 'Unite-Group owner'],
      ['delivery', 'What we will show'],
      ['deliveryOn', 'Due from us', 'date'],
      ['clientContactName', 'Client owner'],
      ['input', 'What we need from the client'],
      ['inputOn', 'Due from the client', 'date'],
    ],
  ],
  [
    'How to verify the result',
    [
      ['staffTester', 'Staff tester'],
      ['verifyBy', 'Check by', 'date'],
      ['testSet', 'What to test'],
      ['mustPass', 'Required check'],
      ['passMark', 'Pass mark'],
      ['proofSource', 'Where to check the evidence'],
    ],
  ],
] as const
type Draft = ReturnType<typeof prepareMonth>
type Observation = NonNullable<Parameters<typeof assessEvidence>[1]>
type Entry = {
  draft: Draft
  fields: EditorFields
  at: string
  actor: string
  observations: Array<Observation & { at: string; actor: string }>
}
export type PrivateCycle = Cycle & { outlines?: Entry[] }
export function currentOutlines(cycle: PrivateCycle) {
  return new Map((cycle.outlines ?? []).map((entry) => [entry.draft.plan.month, entry]))
}
function read(form: FormData, key: string) {
  const v = form.get(key) ?? ''
  if (typeof v !== 'string' || v.length > 120 || /[|\r\n]/.test(v))
    throw Error('Use one short line per answer.')
  return v.trim()
}
// Called only after founder authentication and the existing row revision check.
export function recordOutline(c: PrivateCycle, owner: string, form: FormData, now = new Date()) {
  const { client } = project(c)
  const today = brisbaneToday(now)
  const at = now.toISOString()
  if (form.get('action') === 'outline-save') {
    const fields: EditorFields = {}
    for (const [, rows] of sections) for (const [name] of rows) fields[name] = read(form, name)
    for (const name of ['signOffName', 'month', 'kind']) fields[name] = read(form, name)
    const { month, kind, staffTester, verifyBy, proofSource } = fields
    if (kind !== 'measure' && kind !== 'decision') throw Error('Choose a review type')
    const { scope } = fieldsToDocuments({
      ...fields,
      dependencies: [fields.input, fields.clientContactName, fields.inputOn].join(' | '),
      milestones: [fields.delivery, fields.deliveryOn, proofSource].join(' | '),
    })
    const draft = prepareMonth(
      { client, month, kind, staffTester, verifyBy, proofSource, scope },
      today,
    )
    const previous = currentOutlines(c).get(month)
    if (previous?.draft.revision && previous.draft.revision === draft.revision) return
    ;(c.outlines ??= []).push({ draft, fields, at, actor: owner, observations: [] })
    return
  }
  const selected = read(form, 'month')
  const entry = selected ? currentOutlines(c).get(selected) : c.outlines?.at(-1)
  if (
    form.get('action') !== 'outline-evidence' ||
    !entry?.draft.revision ||
    form.get('plan') !== entry.draft.revision ||
    entry.draft.plan.clientId !== client.id ||
    entry.draft.plan.agreementVersion !== client.agreementVersion ||
    !client.authorisedApprovers.includes(entry.draft.plan.checks.signOff.name)
  )
    throw Error('Review this outline again.')
  const observation = {
    revision: entry.draft.revision,
    date: read(form, 'date'),
    source: read(form, 'source'),
    reference: read(form, 'reference'),
    finding: read(form, 'finding'),
    method: read(form, 'method'),
    at,
    actor: owner,
  }
  if (
    !day(observation.date) ||
    observation.date > today ||
    observation.date.slice(0, 7) !== entry.draft.plan.month ||
    !observation.source
  )
    throw Error('Check the observation date and source.')
  if (!observation.finding || !observation.reference)
    throw Error('A finding needs supporting evidence.')
  entry.observations.push(observation)
}
