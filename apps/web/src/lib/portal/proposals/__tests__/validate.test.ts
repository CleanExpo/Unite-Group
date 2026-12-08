import { describe, expect, it } from 'vitest'

import { fieldsToDocuments, documentsToFields } from '../editor-codec'
import { CHANGE_PROCESS_DEFAULT, HUMAN_REVIEW_LINE } from '../types'
import {
  isHttpsUrl, objectiveProblem, readPhoto, readPresentation, readScope, safeImagePath, sendProblems, shownEvidence, shownTiles,
} from '../validate'

const photo = { src: '/solutions/a.webp', alt: 'A screen', credit: 'Unite Group', source: 'public/solutions' }

describe('objective must carry a number', () => {
  it('flags a vague verb with no number, naming the verb', () => {
    expect(objectiveProblem('Improve quote speed')).toMatch(/"Improve" with no number/)
    expect(objectiveProblem('Optimise the intake')).toMatch(/"Optimise"/)
    expect(objectiveProblem('Enhance reporting')).toMatch(/"Enhance"/)
  })
  it('flags any objective with no number, and an empty one', () => {
    expect(objectiveProblem('Quotes go out faster')).toMatch(/Add the number/)
    expect(objectiveProblem('')).toMatch(/one sentence/)
  })
  it('accepts an objective with a number, even with a vague verb', () => {
    expect(objectiveProblem('Improve quote turnaround from 5 days to 2')).toBeNull()
  })
})

describe('photos: self-hosted, with alt, credit and source, or not shown', () => {
  it.each([
    ['https://evil.example/x.webp'], ['//evil.example/x.webp'], ['javascript:alert(1)'], ['data:image/png;base64,AAAA'],
    ['/solutions/x.svg'], ['/solutions/x'], ['solutions/x.webp'], ['/\\evil.example/x.webp'], [''], [42],
  ])('refuses %s', (src) => {
    expect(safeImagePath(src)).toBeNull()
  })
  it('accepts a same-site image path', () => {
    expect(safeImagePath('/solutions/a.webp')).toBe('/solutions/a.webp')
    expect(safeImagePath('/landing/media/poster.JPG')).toBe('/landing/media/poster.JPG')
  })
  it('drops a photo missing any of alt, credit or source', () => {
    expect(readPhoto(photo)).toEqual(photo)
    expect(readPhoto({ ...photo, alt: '' })).toBeNull()
    expect(readPhoto({ ...photo, credit: ' ' })).toBeNull()
    expect(readPhoto({ ...photo, source: undefined })).toBeNull()
  })
})

describe('nothing unsourced is shown', () => {
  const p = readPresentation({
    evidence: [{ title: 'Real job', figure: '12', source: 'Job sheet 14/02/2026' }, { title: 'Invented', figure: '99%', source: '' }],
    result: { tiles: [{ value: '5 → 2', label: 'days', basis: 'measured baseline' }, { value: '10x', label: 'faster', basis: '' }] },
  })
  it('hides evidence with no source line', () => {
    expect(shownEvidence(p).map((e) => e.title)).toEqual(['Real job'])
  })
  it('hides a number tile with no stated basis', () => {
    expect(shownTiles(p).map((t) => t.value)).toEqual(['5 → 2'])
  })
  it('caps tiles at three and evidence at six', () => {
    const many = readPresentation({
      result: { tiles: Array.from({ length: 5 }, (_, i) => ({ value: `${i}`, label: 'x', basis: 'b' })) },
      evidence: Array.from({ length: 9 }, (_, i) => ({ title: `e${i}`, source: 's' })),
    })
    expect(many.result.tiles).toHaveLength(3)
    expect(many.evidence).toHaveLength(6)
  })
})

describe('scope defaults and money', () => {
  it('always keeps the human-review line out of scope, once', () => {
    expect(readScope({}).outOfScope).toEqual([HUMAN_REVIEW_LINE])
    expect(readScope({ outOfScope: [HUMAN_REVIEW_LINE.toUpperCase()] }).outOfScope).toHaveLength(1)
  })
  it('fills the change process with the default text', () => {
    expect(readScope({}).changeProcess).toBe(CHANGE_PROCESS_DEFAULT)
    expect(CHANGE_PROCESS_DEFAULT).toMatch(/3 working days/)
  })
  it('refuses impossible dates and non-positive amounts', () => {
    expect(readScope({ milestones: [{ name: 'M1', date: '2027-02-30' }] }).milestones[0].date).toBe('')
    expect(readPresentation({ investment: { amountAud: -5 } }).investment.amountAud).toBeNull()
    expect(readPresentation({ investment: { amountAud: '18500' } }).investment.amountAud).toBeNull()
    expect(readPresentation({ investment: { amountAud: 18500.555 } }).investment.amountAud).toBe(18500.56)
  })
  it('accepts only https links for the SOW', () => {
    expect(isHttpsUrl('https://docs.example.com/sow')).toBe(true)
    expect(isHttpsUrl('http://docs.example.com/sow')).toBe(false)
    expect(isHttpsUrl('javascript:alert(1)')).toBe(false)
    expect(isHttpsUrl('https://a.example/ b')).toBe(false)
  })
})

describe('what stops a draft being sent', () => {
  // Every part the agreed scope requires, filled in. Codex discovery 09/12/2026: the earlier "ready" draft left out
  // must-pass checks, the baseline method and date, the signer role, dependencies, risks, contacts, support and brand,
  // and still passed, because the check only counted list lengths.
  const READY_FIELDS = {
    projectName: 'P', objective: 'Cut turnaround from 5 days to 2',
    baselineMeasure: 'median days', baselineMethod: 'from the CRM timestamps', baselineTakenOn: '2026-12-20',
    inScope: 'Intake', deliverables: 'Form | submit a test', assumptions: 'Price list is current',
    testSet: '40 enquiries', passMark: '36 of 40', mustPass: 'No quote leaves without approval', signOffName: 'Sam', signOffRole: 'Owner',
    dependencies: 'Inbox access | Client IT | 2027-01-05', risks: 'Old records incomplete | use complete records only',
    milestones: 'M1 | 2027-01-01 | x',
    handoverName: 'Kim', handoverRole: 'Office manager',
    clientContactName: 'Sam', clientContactRole: 'Owner', uniteContactName: 'Lee', uniteContactRole: 'Lead', reportingCadence: 'Fridays',
    privacyData: 'Customer names', privacyHandling: 'Stored in Australia',
    supportPeriod: '30 days', supportCovers: 'fixes to failed tests', brandAssets: 'Logo files', consent: 'Written consent for photos',
    title: 'T', amountAud: '$18,500',
  }
  const ready = fieldsToDocuments(READY_FIELDS)
  const scope = readScope(ready.scope)
  const pres = readPresentation(ready.presentation)
  it('passes a complete draft', () => {
    expect(sendProblems(scope, pres, '2027-01-10', '2027-01-01')).toEqual([])
  })
  it('lists each missing piece', () => {
    const problems = sendProblems(readScope({ objective: 'Improve things' }), readPresentation({}), null, '2027-01-01')
    expect(problems.join('\n')).toMatch(/Objective: "Improve"/)
    expect(problems.join('\n')).toMatch(/pass mark needs a number/)
    expect(problems.join('\n')).toMatch(/name the person who signs off/)
    expect(problems.join('\n')).toMatch(/Valid until date is missing/)
    expect(problems.join('\n')).toMatch(/AUD, GST exclusive/)
  })
  it('refuses a draft missing any one required part, naming it', () => {
    const required: (keyof typeof READY_FIELDS)[] = [
      'projectName', 'baselineMeasure', 'baselineMethod', 'baselineTakenOn', 'inScope', 'deliverables', 'assumptions',
      'testSet', 'passMark', 'mustPass', 'signOffName', 'signOffRole', 'dependencies', 'risks', 'milestones',
      'handoverName', 'handoverRole', 'clientContactName', 'uniteContactName', 'reportingCadence', 'privacyData',
      'privacyHandling', 'supportPeriod', 'supportCovers', 'brandAssets', 'consent', 'title', 'amountAud',
    ]
    for (const key of required) {
      const docs = fieldsToDocuments({ ...READY_FIELDS, [key]: '' })
      const problems = sendProblems(readScope(docs.scope), readPresentation(docs.presentation), '2027-01-10', '2027-01-01')
      expect(problems, `blank ${key}`).toHaveLength(1)
    }
  })
  it('refuses a row missing its detail: how to inspect, a dated owner, a mitigation, a milestone date or what is shown', () => {
    const rows: [keyof typeof READY_FIELDS, string, RegExp][] = [
      ['deliverables', 'Form', /how the client inspects/],
      ['dependencies', 'Inbox access | Client IT | 05/01/2027', /valid date/],
      ['dependencies', 'Inbox access |  | 2027-01-05', /who provides it/],
      ['risks', 'Old records incomplete', /what is done about each/],
      ['milestones', 'M1 |  | x', /valid date and what is shown/],
      ['milestones', 'M1 | 2027-01-01 | ', /valid date and what is shown/],
    ]
    for (const [key, value, problem] of rows) {
      const docs = fieldsToDocuments({ ...READY_FIELDS, [key]: value })
      const problems = sendProblems(readScope(docs.scope), readPresentation(docs.presentation), '2027-01-10', '2027-01-01')
      expect(problems.join('\n'), `${key}: ${value}`).toMatch(problem)
    }
  })
  it('refuses a valid-until date in the past, and accepts today', () => {
    expect(sendProblems(scope, pres, '2026-12-31', '2027-01-01')).toEqual(['Valid until date has passed.'])
    expect(sendProblems(scope, pres, '2027-01-01', '2027-01-01')).toEqual([])
  })
  it('editor lines round-trip through the stored shape', () => {
    const fields = documentsToFields(scope, pres, '2027-01-10')
    const again = fieldsToDocuments(fields)
    expect(readScope(again.scope)).toEqual(scope)
    expect(readPresentation(again.presentation)).toEqual(pres)
  })
})
