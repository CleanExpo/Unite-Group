import { describe, it, expect } from 'vitest'
import { prepareMonth, assessEvidence } from '@/lib/portal/cycle/monthly-evidence'

const today = '2027-01-29'
const input = {
  client: { id: 'invented', agreementVersion: 'v2', authorisedApprovers: ['Morgan'] },
  month: '2027-01',
  kind: 'measure' as const,
  staffTester: 'Jamie',
  verifyBy: '2027-01-25',
  proofSource: 'Reservation trials',
  scope: {
    objective: 'Reduce duplicate confirmations from 2 in 5 to 0 in 5 trials',
    baseline: { measure: '2 in 5', method: 'Five final-item trials', takenOn: '2026-12-14' },
    inScope: ['Last item reservations'],
    outOfScope: ['Refunds'],
    acceptance: {
      testSet: 'Final item',
      passMark: 'All five',
      mustPass: ['Issue one confirmation'],
      signOff: { name: 'Morgan', role: 'Owner' },
    },
    contacts: { client: { name: 'Morgan' }, unite: { name: 'Alex' } },
    dependencies: [{ item: 'Confirm reservation rules', owner: 'Morgan', neededBy: '2027-01-05' }],
    milestones: [{ name: 'Test reservations', date: '2027-01-20', shown: 'Trial results' }],
  },
}
const draft = prepareMonth(input, today)
const proof = {
  revision: draft.revision!,
  date: '2027-01-20',
  source: input.proofSource,
  reference: 'Trial record 1',
  method: input.scope.baseline.method,
  finding: 'One duplicate in five trials',
}
describe('private monthly outline', () => {
  it('prepares a proposal without creating commitments or client approval', () => {
    expect(draft.gaps).toEqual([])
    expect(draft.next).toMatch(/Phill/)
    expect(draft.plan.needed[0].owner).toBe('Morgan')
    expect(draft.plan.unite).toBe('Alex')
    expect(assessEvidence(draft, null, today)).toMatch(/No evidence/)
  })
  it('refuses incomplete or future baselines and missing owners', () => {
    const d = prepareMonth(
      {
        ...input,
        staffTester: '',
        scope: {
          ...input.scope,
          contacts: {},
          baseline: { ...input.scope.baseline, takenOn: '2027-01-30' },
        },
      },
      today,
    )
    expect(d.revision).toBeNull()
    expect(d.gaps.length).toBeGreaterThanOrEqual(3)
  })
  it('never carries prior commitments into another month', () => {
    const d = prepareMonth({ ...input, month: '2027-02' }, today)
    expect(d.plan.needed).toEqual([])
    expect(d.plan.milestones).toEqual([])
    expect(d.revision).toBeNull()
  })
  it('binds findings to the precise agreement and scope', () => {
    for (const change of [
      { ...input, client: { ...input.client, agreementVersion: 'v3' } },
      { ...input, scope: { ...input.scope, outOfScope: ['Delivery'] } },
    ]) {
      expect(assessEvidence(prepareMonth(change, today), proof, today)).toMatch(/No evidence/)
    }
  })
  it('does not turn a non-comparable or future observation into a benefit', () => {
    expect(assessEvidence(draft, { ...proof, method: 'Survey' }, today)).toMatch(
      /cannot be compared/,
    )
    expect(assessEvidence(draft, { ...proof, date: '2027-02-01' }, today)).toMatch(
      /Check the source/,
    )
    expect(assessEvidence(draft, proof, today)).toMatch(/Confirm the benefit separately/)
  })
  it('allows agreed research without inventing financial value', () => {
    const research = prepareMonth(
      {
        ...input,
        kind: 'decision',
        scope: { ...input.scope, objective: 'Determine whether to delay release', baseline: {} },
      },
      today,
    )
    expect(research.gaps).toEqual([])
    expect(assessEvidence(research, { ...proof, revision: research.revision! }, today)).toMatch(
      /research finding/,
    )
  })
})

it('preserves the plan after storage but invalidates a change to the promises', () => {
  const reordered = {
    ...draft,
    plan: Object.fromEntries(Object.entries(draft.plan).reverse()) as typeof draft.plan,
  }
  expect(assessEvidence(reordered, proof, today)).toMatch(/Confirm the benefit separately/)
  const changed = prepareMonth(
    { ...input, scope: { ...input.scope, assumptions: ['Items are held for a day'] } },
    today,
  )
  expect(assessEvidence(changed, proof, today)).toMatch(/No evidence/)
})
it('holds an unauthorised approver, a missing exclusion and late client inputs', () => {
  const changed = prepareMonth(
    {
      ...input,
      client: { ...input.client, authorisedApprovers: ['Sam'] },
      scope: {
        ...input.scope,
        outOfScope: [],
        dependencies: [{ item: 'Confirm rules', owner: 'Morgan', neededBy: '2027-01-26' }],
      },
    },
    today,
  )
  expect(changed.revision).toBeNull()
  expect(changed.gaps.join(' ')).toMatch(/authorised decision-maker/)
  expect(changed.gaps.join(' ')).toMatch(/excluded/)
  expect(changed.gaps.join(' ')).toMatch(/after the agreed check/)
})
