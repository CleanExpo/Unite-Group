import { HUMAN_REVIEW_LINE } from '@/lib/portal/proposals/types'
import type { ClientRecord } from '@/lib/portal/cycle/ledger'
import { digest } from '@/lib/portal/cycle/cycle'
import { objectiveProblem, readScope, text } from '@/lib/portal/proposals/validate'

type Parties = Pick<ClientRecord, 'id' | 'agreementVersion' | 'authorisedApprovers'>
type PlanInput = {
  client: Parties
  month: string
  scope: unknown
  staffTester: string
  verifyBy: string
  proofSource: string
  kind: 'measure' | 'decision'
}
export function day(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const d = new Date(value + 'T00:00:00Z')
  return Number.isFinite(d.valueOf()) && d.toISOString().slice(0, 10) === value
}

// Database JSON objects may return keys in a different order. List order is meaningful.
function revisionOf(plan: object) {
  return digest(
    JSON.stringify(plan, (_key, value) => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return value
      return Object.fromEntries(
        Object.keys(value)
          .sort()
          .map((k) => [k, value[k]]),
      )
    }),
  )
}

// Founder-only checklist. A contract never authorises this month's work or proves its result.
export function prepareMonth(input: PlanInput, today: string) {
  const { client, month, kind } = input
  if (
    !day(today) ||
    !day(month + '-01') ||
    !text(client.id) ||
    !text(client.agreementVersion) ||
    !['measure', 'decision'].includes(kind)
  )
    throw Error('Missing agreement or invalid planning date')
  const s = readScope(input.scope)
  const inMonth = (date: string) => day(date) && date.slice(0, 7) === month
  const gaps: string[] = []
  const objective =
    kind === 'measure'
      ? objectiveProblem(s.objective)
      : !s.objective
        ? 'Name the decision this research must support.'
        : null
  if (objective) gaps.push(objective)
  if (
    !s.inScope.length ||
    !s.outOfScope.some((line) => line.toLowerCase() !== HUMAN_REVIEW_LINE.toLowerCase())
  )
    gaps.push('List what is included and what is excluded.')
  if (!s.acceptance.signOff.name || !client.authorisedApprovers.includes(s.acceptance.signOff.name))
    gaps.push('Confirm an authorised decision-maker.')
  if (!s.acceptance.testSet || !s.acceptance.passMark || !s.acceptance.mustPass.length)
    gaps.push('Define the agreed checks and pass mark.')
  if (!text(input.staffTester) || !inMonth(input.verifyBy))
    gaps.push('Name a staff tester and a check date this month.')
  if (!text(input.proofSource)) gaps.push('Identify the evidence to review.')
  if (
    kind === 'measure' &&
    (!s.baseline.measure ||
      !s.baseline.method ||
      !day(s.baseline.takenOn) ||
      s.baseline.takenOn > today ||
      s.baseline.takenOn > input.verifyBy)
  )
    gaps.push('Record the starting measure, method and date.')
  const unite = s.contacts.unite.name
  const clientOwner = s.contacts.client.name
  if (!unite || !clientOwner) gaps.push('Name one owner on each side.')
  const milestones = s.milestones.filter((x) => inMonth(x.date))
  if (!milestones.length || milestones.some((x) => !x.name || !x.shown))
    gaps.push('Name the result Unite-Group will show and when.')
  const needed = s.dependencies.filter((x) => inMonth(x.neededBy))
  if (!needed.some((x) => x.owner === clientOwner) || needed.some((x) => !x.item || !x.owner))
    gaps.push('Confirm the client action, owner and due date.')
  if (needed.length !== s.dependencies.length || milestones.length !== s.milestones.length)
    gaps.push('Review dates outside the month. Nothing moves forward automatically.')
  if (milestones.some((x) => x.date > input.verifyBy))
    gaps.push('Show the result before the agreed check.')
  if (needed.some((x) => x.neededBy > input.verifyBy))
    gaps.push('Resolve inputs due after the agreed check.')
  const plan = {
    clientId: client.id,
    agreementVersion: client.agreementVersion,
    month,
    kind,
    objective: s.objective,
    baseline: s.baseline,
    inScope: s.inScope,
    outOfScope: s.outOfScope,
    checks: s.acceptance,
    deliverables: s.deliverables,
    assumptions: s.assumptions,
    risks: s.risks,
    changeProcess: s.changeProcess,
    unite,
    clientOwner,
    milestones,
    needed,
    staffTester: text(input.staffTester),
    verifyBy: input.verifyBy,
    proofSource: text(input.proofSource),
  }
  return {
    plan,
    gaps,
    revision: gaps.length ? null : revisionOf(plan),
    next: gaps[0] ?? 'Review with Phill, then seek explicit client agreement.',
  }
}

type Evidence = {
  revision: string
  date: string
  source: string
  reference: string
  finding: string
  method?: string
}
// Evidence is for review. Neither a passing test nor a favourable observation implies client acceptance.
export function assessEvidence(
  draft: ReturnType<typeof prepareMonth>,
  e: Evidence | null,
  today: string,
) {
  const { plan, revision } = draft
  if (!revision || revision !== revisionOf(plan) || draft.gaps.length)
    return 'Complete the monthly outline first.'
  if (!e || e.revision !== revision) return 'No evidence for this version.'
  if (
    !day(today) ||
    !day(e.date) ||
    e.date > today ||
    e.date.slice(0, 7) !== plan.month ||
    !text(e.reference) ||
    !text(e.finding) ||
    text(e.source) !== plan.proofSource
  )
    return 'Check the source, date and finding.'
  if (plan.kind === 'decision') return 'Review the research finding before making the decision.'
  if (text(e.method) !== plan.baseline.method || e.date <= plan.baseline.takenOn)
    return 'The observations cannot be compared yet.'
  return 'Compare the recorded result with the starting measure and target. Confirm the benefit separately.'
}
