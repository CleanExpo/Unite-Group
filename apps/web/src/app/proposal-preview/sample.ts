import { CHANGE_PROCESS_DEFAULT, HUMAN_REVIEW_LINE } from '@/lib/portal/proposals/types'

// A labelled layout sample for the development-only /proposal-preview page. It describes no real client and no real
// result: every number tile says so in its basis line, there is no evidence section (real delivered work only), and the
// photos are Unite Group's own product screens from public/solutions, listed in media.manifest.json beside this file.

const SCREEN = 'Unite Group product screen'
const SOURCE = 'Unite Group, apps/web/public/solutions'

export const SAMPLE_SCOPE = {
  projectName: 'Quote turnaround (layout sample)',
  objective: 'Cut the time from enquiry to written quote from 5 working days to 2.',
  baseline: { measure: 'Median working days from enquiry to quote over the last 90 days', method: 'the CRM enquiry and quote timestamps', takenOn: '' },
  inScope: ['Enquiry intake form and routing', 'Quote template with stored price list', 'Weekly turnaround report'],
  outOfScope: ['Changes to the accounting system', 'Price changes', HUMAN_REVIEW_LINE],
  deliverables: [
    { name: 'Intake form', howToInspect: 'submit a test enquiry and see it routed' },
    { name: 'Turnaround report', howToInspect: 'open it each Friday' },
  ],
  acceptance: {
    testSet: '40 past enquiries chosen together, replayed through the new flow',
    passMark: '36 of 40 quoted within 2 working days',
    mustPass: ['No quote is sent without a person approving it', 'Every price comes from the stored price list'],
    signOff: { name: 'Named client signer', role: 'Operations manager' },
  },
  assumptions: ['The price list is current at kickoff', 'Two staff are available for a one-hour walkthrough'],
  dependencies: [{ item: 'Read access to the enquiry inbox', owner: 'Client IT contact', neededBy: '2027-01-15' }],
  risks: [{ risk: 'Enquiry data is incomplete for older records', mitigation: 'baseline uses only complete records and says how many' }],
  milestones: [
    { name: 'Baseline agreed', date: '2027-01-22', shown: 'the measured starting number on your data' },
    { name: 'Intake and template live in test', date: '2027-02-12', shown: 'a test enquiry quoted end to end' },
    { name: 'Acceptance run', date: '2027-03-05', shown: 'the 40-enquiry test with its score' },
  ],
  changeProcess: CHANGE_PROCESS_DEFAULT,
  handoverOwner: { name: 'Named client owner', role: 'Office manager' },
  privacy: { personalData: 'Customer names, emails and addresses in enquiries', handling: 'Stored in the client\'s own account in Australia, visible to named staff only, and deleted from test copies after acceptance.' },
  contacts: { client: { name: 'Named client contact', role: 'Owner' }, unite: { name: 'Unite Group delivery lead', role: 'Project lead' }, reportingCadence: 'a written update every Friday' },
  support: { period: '30 days after handover', covers: 'fixes to anything that fails the agreed tests' },
  intake: { brandAssets: 'Logo files and the quote letterhead.', consent: 'Written consent before any staff photo is used.' },
}

export const SAMPLE_PRESENTATION = {
  title: 'Quotes out in two days, not five',
  promise: 'A faster path from enquiry to written quote, proven on your own enquiries before you pay the final milestone.',
  cover: { src: '/solutions/intelligence-inbox.webp', alt: 'Inbox view listing incoming enquiries', credit: SCREEN, source: SOURCE },
  result: {
    headline: 'Two working days from enquiry to quote',
    tiles: [
      { value: '5 → 2', label: 'Working days to quote', basis: 'Layout sample. A real proposal states the measured baseline.' },
      { value: '36/40', label: 'Pass mark on agreed test enquiries', basis: 'Layout sample of an acceptance pass mark.' },
    ],
  },
  findings: {
    text: 'Enquiries arrive in three places and are copied by hand into the quote template.\nPrices are looked up in a spreadsheet that is updated monthly.',
    photos: [
      { src: '/solutions/visibility-site-analytics.webp', alt: 'Analytics dashboard showing site visits over time', credit: SCREEN, source: SOURCE },
      { src: '/solutions/intelligence-top-pages.webp', alt: 'Table of the most visited pages', credit: SCREEN, source: SOURCE },
      { src: '/solutions/visibility-top-referrers.webp', alt: 'Chart of where visitors came from', credit: SCREEN, source: SOURCE },
    ],
  },
  evidence: [],
  team: [{ name: 'Unite Group delivery lead', role: 'Project lead' }, { name: 'Unite Group engineer', role: 'Build and testing' }],
  investment: { amountAud: 18500, paymentNote: 'Three milestone invoices, as set out in the statement of work.' },
  termsSummary: ['Each milestone is invoiced when what it shows has been seen.', 'The final milestone is invoiced after the acceptance run passes.'],
}
