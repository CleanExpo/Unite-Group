// The scope of work and the proposal a client reads, accepts and signs (UNI-3828).
// Stored as two jsonb objects on public.portal_proposals: `scope` (what we will do and how it is proven) and
// `presentation` (how the proposal page tells it). Both are read through validate.ts, never trusted as stored.

export type ProposalStatus = 'draft' | 'sent' | 'accepted' | 'withdrawn'

/** A self-hosted image with the three lines the premium-visual standard requires. Never a remote URL. */
export interface Photo { src: string; alt: string; credit: string; source: string }

export interface Deliverable { name: string; howToInspect: string }
export interface Dependency { item: string; owner: string; neededBy: string /* YYYY-MM-DD */ }
export interface Risk { risk: string; mitigation: string }
export interface Milestone { name: string; date: string /* YYYY-MM-DD */; shown: string }
export interface Person { name: string; role: string }

export interface Scope {
  projectName: string
  /** One sentence with a number in it. "Improve" with no number is flagged, see objectiveNeedsNumber. */
  objective: string
  /** Measured on the client's own data before any target is promised. */
  baseline: { measure: string; method: string; takenOn: string }
  inScope: string[]
  outOfScope: string[]
  deliverables: Deliverable[]
  acceptance: { testSet: string; passMark: string; mustPass: string[]; signOff: Person }
  /** If one proves false, the work is re-scoped. */
  assumptions: string[]
  dependencies: Dependency[]
  risks: Risk[]
  milestones: Milestone[]
  changeProcess: string
  handoverOwner: Person
  privacy: { personalData: string; handling: string }
  contacts: { client: Person; unite: Person; reportingCadence: string }
  support: { period: string; covers: string }
  intake: { brandAssets: string; consent: string }
}

export interface ResultTile { value: string; label: string; basis: string }
export interface EvidenceItem { title: string; figure: string; source: string; photo: Photo | null }

export interface Presentation {
  title: string
  promise: string
  cover: Photo | null
  result: { headline: string; tiles: ResultTile[] }
  findings: { text: string; photos: Photo[] }
  evidence: EvidenceItem[]
  team: Person[]
  investment: { amountAud: number | null; paymentNote: string }
  termsSummary: string[]
}

/** A proposal as the client page sees it: client-safe columns only. */
export interface ClientProposal {
  id: string
  slug: string
  status: 'sent' | 'accepted'
  revision: number
  scope: Scope
  presentation: Presentation
  validUntil: string | null
  sentAt: string | null
  acceptedName: string | null
  acceptedRole: string | null
  acceptedAt: string | null
  sowUrl: string | null
  /** Computed on the server from the Brisbane date: open while today is on or before valid_until. */
  expired: boolean
}

/** A proposal as the founder sees it in the editor and the list. */
export interface FounderProposal extends Omit<ClientProposal, 'status' | 'expired'> {
  tenantSlug: string
  status: ProposalStatus
  expired: boolean
  firstViewedAt: string | null
  firstInvoiceRef: string | null
  createdAt: string
  updatedAt: string
}

export const CHANGE_PROCESS_DEFAULT =
  'Any change starts as a written request. Within 3 working days we reply in writing with its effect on time, cost '
  + 'and the acceptance criteria. Work on the change starts only when both named owners have agreed in writing.'

export const HUMAN_REVIEW_LINE = 'No automated decisions are made without human review.'
