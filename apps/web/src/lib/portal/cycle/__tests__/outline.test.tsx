import { expect, it, vi, afterEach } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { MonthlyOutline } from '@/app/(founder)/founder/client-cycle/MonthlyOutline'
import { recordOutline, type PrivateCycle } from '@/lib/portal/cycle/outline'
import { calendar } from '@/lib/portal/cycle/cycle'

const now = new Date('2027-01-28T17:00:00Z')
afterEach(() => {
  vi.useRealTimers()
})
function setup() {
  const cycle: PrivateCycle = {
    clientId: 'a',
    month: '2026-11',
    internalTitles: [],
    decisions: [],
    runs: calendar('2026-11'),
    events: [
      {
        method: 'addClient',
        args: [
          {
            id: 'a',
            legalEntity: 'Invented stationery',
            agreementVersion: 'v1',
            monthlyFeeCents: 400000,
            engineeringCapacity: 1,
            authorisedApprovers: ['Morgan'],
          },
        ],
      },
    ],
  }
  const form = new FormData()
  for (const [key, value] of Object.entries({
    action: 'outline-save',
    month: '2027-01',
    kind: 'measure',
    objective: 'Reduce duplicate reservations from 2 to 0',
    baselineMeasure: '2 in 5',
    baselineTakenOn: '2026-12-01',
    baselineMethod: 'Five trials',
    inScope: 'Final item',
    outOfScope: 'Refunds',
    signOffName: 'Morgan',
    testSet: 'Reserve stock',
    passMark: '5 out of 5',
    mustPass: 'Only one confirmation',
    clientContactName: 'Morgan',
    uniteContactName: 'Alex',
    staffTester: 'Jamie',
    verifyBy: '2027-01-22',
    input: 'Confirm rules',
    inputOn: '2027-01-05',
    delivery: 'Show results',
    deliveryOn: '2027-01-18',
    proofSource: 'Reservation trials',
  }))
    form.set(key, value)
  return { form, cycle }
}
function render(cycle: PrivateCycle) {
  vi.useFakeTimers().setSystemTime(now)
  return renderToStaticMarkup(
    <MonthlyOutline cycle={cycle} approvers={['Morgan']} revision={1} submit={async () => {}} />,
  )
}
it('renders dated responsibilities and retains the private evidence without approving a goal', () => {
  const { form, cycle } = setup()
  recordOutline(cycle, 'test-owner', form, now)
  const draft = cycle.outlines![0].draft
  expect(draft.gaps).toEqual([])
  form.set('action', 'outline-evidence')
  form.set('plan', draft.revision!)
  for (const [k, v] of Object.entries({
    date: '2027-01-29',
    source: 'Reservation trials',
    method: 'Five trials',
    reference: 'Check 3',
    finding: 'One duplicate in five',
  }))
    form.set(k, v)
  recordOutline(cycle, 'test-owner', form, now)
  const html = render(JSON.parse(JSON.stringify(cycle)))
  expect(html).toContain('Morgan · Confirm rules')
  expect(html).toContain('Alex · Show results')
  expect(html).toContain('One duplicate in five')
  expect(html).toContain('Confirm the benefit separately')
  expect(html).not.toContain('test-owner')
  expect(html).not.toContain('400000')
  expect(cycle.decisions).toEqual([])
  expect(cycle.events).toHaveLength(1)
  expect(cycle.month).toBe('2026-11')
})
it('preserves prior drafts and refuses evidence for an earlier agreement', () => {
  const { cycle, form } = setup()
  recordOutline(cycle, 'test-owner', form, now)
  form.set('plan', cycle.outlines![0].draft.revision!)
  form.set('outOfScope', 'Shipping')
  recordOutline(cycle, 'test-owner', form, now)
  expect(cycle.outlines).toHaveLength(2)
  form.set('action', 'outline-evidence')
  expect(() => recordOutline(cycle, 'test-owner', form, now)).toThrow('Review this outline again')
})
it('holds incomplete planning without exposing evidence controls', () => {
  const { cycle, form } = setup()
  form.delete('inputOn')
  recordOutline(cycle, 'test-owner', form, now)
  expect(cycle.outlines![0].draft.revision).toBeNull()
  expect(render(cycle)).not.toContain('Save private evidence')
})

it.each([
  ['delivery', ''],
  ['input', ''],
  ['deliveryOn', '2027-01-26'],
])('holds missing or late responsibilities for %s', (field, value) => {
  const { cycle, form } = setup()
  form.set(field, value)
  recordOutline(cycle, 'test-owner', form, now)
  expect(cycle.outlines![0].draft.revision).toBeNull()
})
it('refuses a future observation without altering the draft', () => {
  const { cycle, form } = setup()
  recordOutline(cycle, 'test-owner', form, now)
  form.set('action', 'outline-evidence')
  form.set('plan', cycle.outlines![0].draft.revision!)
  form.set('date', '2027-01-30')
  form.set('source', 'Reservation trials')
  form.set('reference', 'Trial log')
  form.set('finding', 'Zero duplicates')
  expect(() => recordOutline(cycle, 'test-owner', form, now)).toThrow(/date/)
  expect(cycle.outlines![0].observations).toEqual([])
})

it('keeps each month separate and preserves observations when the outline did not change', () => {
  const { cycle, form } = setup()
  recordOutline(cycle, 'owner', form, now)
  const january = cycle.outlines![0].draft.revision!
  form.set('month', '2027-02')
  recordOutline(cycle, 'owner', form, now)
  expect(cycle.outlines![1].draft.revision).toBeNull()
  form.set('month', '2027-01')
  form.set('action', 'outline-evidence')
  form.set('plan', january)
  form.set('date', '2027-01-21')
  form.set('source', 'Reservation trials')
  form.set('finding', 'One duplicate in five')
  form.set('reference', 'Trial log')
  form.set('method', 'Five trials')
  recordOutline(cycle, 'owner', form, now)
  form.set('action', 'outline-save')
  recordOutline(cycle, 'owner', form, now)
  expect(cycle.outlines).toHaveLength(2)
  expect(cycle.outlines![0].observations).toHaveLength(1)
  expect(cycle.outlines![1].observations).toHaveLength(0)
  const html = render(cycle)
  expect(html).toContain('Start a month with a blank outline')
  expect(html).toContain('Trial log')
  expect(html).toContain('Private revision history')
})
