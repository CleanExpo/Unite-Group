import { carry, proposal, type Cycle, type Snapshot } from './cycle'

// Private decision support only. Never append recommendations to a signed report.
const priority = [
  'dispute',
  'defect',
  'live',
  'accept',
  'release',
  'staff',
  'test',
  'scope',
  'measure',
] as const
type Step = (typeof priority)[number]
type Goal = Snapshot['goals'][number]
function nextStep(g: Goal, lists: Snapshot['queues']): Step {
  if (g.met) return 'measure'
  if (
    g.clientDecision?.decision === 'request_changes' ||
    lists.disputedWork.some((x) => x.id === g.id)
  )
    return 'dispute'
  if (g.waitingForClient || g.stages.checkedLive) return 'accept'
  if (g.stages.released) return 'live'
  if (g.stages.staffApproved) return 'release'
  if (g.stages.tested) return 'staff'
  if (g.stages.built) return 'test'
  return lists.oldDefects.some((x) => x.id === g.id) ? 'defect' : 'scope'
}
function advice(g: Goal, step: Step) {
  const actions: Record<Step, [string, string, string]> = {
    dispute: [
      'Resolve the scope question first',
      'Compare the original checks with the request. Keep disputed work paused until you classify it.',
      'Phill',
    ],
    defect: [
      'Review the original defect',
      'Check the original acceptance criteria before allocating a repair. Keep it separate from new outcomes.',
      'Phill',
    ],
    live: [
      'Verify the live result',
      'Release is recorded. Confirm the result in use before requesting acceptance.',
      g.staffTester,
    ],
    accept: [
      'Confirm the client’s decision',
      'Keep acceptance pending until the authorised decision-maker explicitly agrees.',
      g.decisionMaker,
    ],
    release: [
      'Review release readiness',
      'Staff approved the test. Confirm the release route and permissions before scheduling a change.',
      'Phill',
    ],
    staff: [
      'Get staff sign-off before planning a release',
      'Testing passed. Staff approval is still outstanding. Keep the release on hold.',
      g.staffTester,
    ],
    test: [
      'Check the build against the agreed result',
      'A build is recorded. Run the agreed checks before seeking staff approval.',
      g.staffTester,
    ],
    scope: [
      'Confirm scope before committing work',
      'Confirm the agreed outcome, dependencies and available capacity. No build is recorded.',
      'Phill',
    ],
    measure: [
      'Check whether the change helped',
      'The client accepted the work. Compare the business result with the starting position before claiming a benefit.',
      g.decisionMaker,
    ],
  }
  const [title, reason, owner] = actions[step]
  return { title, reason, owner }
}
export function recommend(c: Cycle, snapshot: Snapshot) {
  const { privateBudgetCents: b, goals, queues } = snapshot
  const total = b.spent + b.committed + b.expected
  const month = new Date(c.month + '-01T00:00:00Z')
  month.setUTCMonth(month.getUTCMonth() + 1)
  const items = goals
    .map((g, index) => {
      const step = nextStep(g, queues)
      let result = 'Review the private goal wording'
      let selected = false
      try {
        result = proposal(c, g, snapshot).text
        selected = carry(c, g, snapshot)?.selected ?? false
      } catch {
        // The same wording guard as the existing goal card. Never render a rejected title.
      }
      return { index, step, result, selected, ...advice(g, step) }
    })
    .sort((a, b) => priority.indexOf(a.step) - priority.indexOf(b.step))
  return {
    month: month.toLocaleDateString('en-AU', { month: 'long', year: 'numeric', timeZone: 'UTC' }),
    items,
    total,
    budget: total >= b.ceiling ? 'stop' : total * 5 >= b.ceiling * 4 ? 'approval' : 'within',
  }
}
