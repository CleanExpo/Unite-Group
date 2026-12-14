import { it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { CycleScreen } from '@/app/(founder)/founder/client-cycle/CycleScreen'
import { calendar, decide, project, proposal, review, tick, type Cycle } from '../cycle'

it('renders the cost warning, controlled drafts and an explicit synthetic decision', () => {
  const client = {
    id: 'a',
    legalEntity: 'Wattle Lane Stationery',
    authorisedApprovers: ['Morgan Lee'],
    agreementVersion: 'v2',
    monthlyFeeCents: 400000,
    engineeringCapacity: 2,
  }
  const goal = {
    id: 'reserve',
    clientId: 'a',
    month: '2026-11',
    businessResult: 'Customers can reserve a notebook for collection',
    decisionMaker: 'Morgan Lee',
    staffTester: 'Jamie Bell',
    acceptanceChecks: ['Reserve an item and see the pickup date'],
    privateCostEstimateCents: 82000,
    spentCents: 47000,
    committedCents: 21000,
    expectedToFinishCents: 14000,
    clientNeeds: 'Sample stock list',
    releaseRoute: 'Private preview',
    outOfScope: ['Shipping'],
    engineer: 'Taylor',
  }
  const cycle: Cycle = {
    clientId: 'a',
    month: goal.month,
    events: [
      { method: 'addClient', args: [client] },
      { method: 'addGoal', args: [goal, 'Phill McGurk'] },
      { method: 'transitionGoal', args: [goal.id, 'built', 'Sample basket'] },
      {
        method: 'transitionGoal',
        args: [goal.id, 'tested', 'Reservation seen'],
      },
    ],
    internalTitles: ['Fix basket logic'],
    runs: calendar(goal.month),
    decisions: [],
  }
  const draw = () =>
    renderToStaticMarkup(
      <CycleScreen cycle={cycle} revision={1 + cycle.decisions.length} submit={async () => {}} />,
    )
  tick(cycle, cycle.runs[0].start)
  const before = draw()
  expect(before).toContain('Scheduled draft · failed')
  expect(before).toContain('Waiting for approved result sentences')
  expect(before).toContain('Cost warning')
  expect(before).toContain('Plan for December 2026')
  expect(before).toContain('Get staff sign-off before planning a release')
  expect(before).toContain('Delivery budget left')
  expect(before).toContain('No automatic carry-forward')
  expect(cycle.decisions).toHaveLength(0)
  const p = proposal(cycle, project(cycle).goals[0])
  decide(cycle, 'synthetic-owner', p.target, p.hash, 'approve', new Date('2026-11-14T01:00Z'))
  tick(cycle, cycle.runs[0].start)
  tick(cycle, cycle.runs[1].start)
  const r = review(cycle, 'mid')
  decide(cycle, 'synthetic-owner', r.target, r.hash, 'clarify', new Date('2026-11-15T02:00Z'))
  const after = draw()
  expect(after).toContain('Scheduled draft · ready')
  expect(after).toContain('Clarification requested')
  expect(after).toContain(
    'Testing passed. Our team still needs to sign off before release. Client acceptance is pending.',
  )
  expect(after).toContain('Propose this goal for next month')
  expect(after).toContain('No further goals proposed.')
  expect(after).toContain('Ask for clarification')
  expect(after).not.toContain('Fix basket logic')
})
