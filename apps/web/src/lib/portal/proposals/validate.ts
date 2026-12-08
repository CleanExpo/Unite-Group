import {
  CHANGE_PROCESS_DEFAULT, HUMAN_REVIEW_LINE,
  type EvidenceItem, type Person, type Photo, type Presentation, type ResultTile, type Scope,
} from './types'

// Reads the stored jsonb (or the founder's form) into the typed shapes. Nothing is trusted as stored: every field is
// trimmed and capped, unknown keys are dropped, and anything that would show unsourced or off-site is removed here,
// once, so every renderer (page, print view, founder preview) shows the same thing.

const SHORT = 200
const LONG = 2000
const LIST = 20
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const PHOTO_EXT = /\.(webp|avif|jpe?g|png)$/i
const SITE = 'https://proposal.invalid'

type Raw = Record<string, unknown>

function obj(v: unknown): Raw {
  return v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {}
}
export function text(v: unknown, max = SHORT): string {
  return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : ''
}
function para(v: unknown, max = LONG): string {
  return typeof v === 'string' ? v.replace(/\r\n/g, '\n').trim().slice(0, max) : ''
}
function list<T>(v: unknown, read: (item: unknown) => T | null, max = LIST): T[] {
  if (!Array.isArray(v)) return []
  const out: T[] = []
  for (const item of v.slice(0, max)) {
    const r = read(item)
    if (r !== null) out.push(r)
  }
  return out
}
function lines(v: unknown): string[] {
  return list(v, (s) => text(s, 400) || null)
}
function date(v: unknown): string {
  const s = text(v, 10)
  if (!DATE_RE.test(s)) return ''
  const d = new Date(`${s}T00:00:00Z`)
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s ? '' : s
}
function person(v: unknown): Person {
  const o = obj(v)
  return { name: text(o.name, 120), role: text(o.role, 120) }
}

/**
 * A same-site path to an image this app serves. Remote URLs, protocol-relative paths, data: and javascript: URLs, and
 * non-image paths are refused. A photo with no alt text, credit or source line is not shown at all.
 */
export function safeImagePath(v: unknown): string | null {
  const raw = text(v, 300)
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return null
  let url: URL
  try { url = new URL(raw, SITE) } catch { return null }
  if (url.origin !== SITE || !PHOTO_EXT.test(url.pathname) || url.pathname.includes('..')) return null
  return url.pathname
}
export function readPhoto(v: unknown): Photo | null {
  const o = obj(v)
  const src = safeImagePath(o.src)
  const alt = text(o.alt, 300)
  const credit = text(o.credit, 200)
  const source = text(o.source, 300)
  return src && alt && credit && source ? { src, alt, credit, source } : null
}

export function isHttpsUrl(v: unknown): boolean {
  const s = typeof v === 'string' ? v.trim() : ''
  if (s.length > 500 || /\s/.test(s)) return false
  try { return new URL(s).protocol === 'https:' } catch { return false }
}

const VAGUE_VERB = /\b(improve|enhance|optimi[sz]e|boost|streamline)\w*/i

/** The objective must carry a number. Returns the reason it does not, or null when it does. */
export function objectiveProblem(objective: string): string | null {
  if (!objective) return 'Write the objective in one sentence.'
  if (/\d/.test(objective)) return null
  const vague = objective.match(VAGUE_VERB)
  return vague
    ? `"${vague[0]}" with no number cannot be tested. Say from what to what, for example "from 5 days to 2".`
    : 'Add the number the work will move, for example "from 5 days to 2".'
}

export function readScope(raw: unknown): Scope {
  const o = obj(raw)
  const acc = obj(o.acceptance)
  const outOfScope = lines(o.outOfScope)
  if (!outOfScope.some((l) => l.toLowerCase() === HUMAN_REVIEW_LINE.toLowerCase())) outOfScope.push(HUMAN_REVIEW_LINE)
  const contacts = obj(o.contacts)
  return {
    projectName: text(o.projectName, 120),
    objective: text(o.objective, 300),
    baseline: { measure: text(obj(o.baseline).measure, 300), method: text(obj(o.baseline).method, 400), takenOn: date(obj(o.baseline).takenOn) },
    inScope: lines(o.inScope),
    outOfScope,
    deliverables: list(o.deliverables, (d) => {
      const x = obj(d); const name = text(x.name); return name ? { name, howToInspect: text(x.howToInspect, 400) } : null
    }),
    acceptance: { testSet: text(acc.testSet, 400), passMark: text(acc.passMark, 120), mustPass: lines(acc.mustPass), signOff: person(acc.signOff) },
    assumptions: lines(o.assumptions),
    dependencies: list(o.dependencies, (d) => {
      const x = obj(d); const item = text(x.item); return item ? { item, owner: text(x.owner, 120), neededBy: date(x.neededBy) } : null
    }),
    risks: list(o.risks, (r) => {
      const x = obj(r); const risk = text(x.risk, 300); return risk ? { risk, mitigation: text(x.mitigation, 400) } : null
    }),
    milestones: list(o.milestones, (m) => {
      const x = obj(m); const name = text(x.name); return name ? { name, date: date(x.date), shown: text(x.shown, 300) } : null
    }),
    changeProcess: para(o.changeProcess, 800) || CHANGE_PROCESS_DEFAULT,
    handoverOwner: person(o.handoverOwner),
    privacy: { personalData: text(obj(o.privacy).personalData, 400), handling: para(obj(o.privacy).handling, 800) },
    contacts: { client: person(contacts.client), unite: person(contacts.unite), reportingCadence: text(contacts.reportingCadence, 200) },
    support: { period: text(obj(o.support).period, 120), covers: text(obj(o.support).covers, 400) },
    intake: { brandAssets: text(obj(o.intake).brandAssets, 400), consent: text(obj(o.intake).consent, 400) },
  }
}

export function readPresentation(raw: unknown): Presentation {
  const o = obj(raw)
  const amount = obj(o.investment).amountAud
  return {
    title: text(o.title, 120),
    promise: text(o.promise, 240),
    cover: readPhoto(o.cover),
    result: {
      headline: text(obj(o.result).headline, 200),
      tiles: list(obj(o.result).tiles, (t): ResultTile | null => {
        const x = obj(t); const value = text(x.value, 24); const label = text(x.label, 120)
        return value && label ? { value, label, basis: text(x.basis, 200) } : null
      }, 3),
    },
    findings: { text: para(obj(o.findings).text, 1500), photos: list(obj(o.findings).photos, readPhoto, 4) },
    evidence: list(o.evidence, (e): EvidenceItem | null => {
      const x = obj(e); const title = text(x.title, 160)
      return title ? { title, figure: text(x.figure, 60), source: text(x.source, 300), photo: readPhoto(x.photo) } : null
    }, 6),
    team: list(o.team, (p) => { const x = person(p); return x.name ? x : null }, 8),
    investment: {
      amountAud: typeof amount === 'number' && Number.isFinite(amount) && amount > 0 && amount < 10_000_000 ? Math.round(amount * 100) / 100 : null,
      paymentNote: text(obj(o.investment).paymentNote, 300),
    },
    termsSummary: lines(o.termsSummary).slice(0, 8),
  }
}

/** Evidence with no source line is never shown, and neither is a tile whose number has no stated basis. */
export function shownEvidence(p: Presentation): EvidenceItem[] {
  return p.evidence.filter((e) => e.source.length > 0)
}
export function shownTiles(p: Presentation): ResultTile[] {
  return p.result.tiles.filter((t) => t.basis.length > 0)
}

/** What still stops a draft being sent. An empty list means it may go. */
export function sendProblems(scope: Scope, presentation: Presentation, validUntil: string | null, today: string): string[] {
  const out: string[] = []
  const objective = objectiveProblem(scope.objective)
  if (objective) out.push(`Objective: ${objective}`)
  if (!scope.projectName) out.push('Project name is missing.')
  if (!scope.baseline.measure) out.push('Baseline: say what is measured on the client data before targets are set.')
  if (scope.inScope.length === 0) out.push('In scope: list at least one item.')
  if (scope.deliverables.length === 0) out.push('Deliverables: list at least one thing the client can inspect.')
  if (!scope.acceptance.testSet) out.push('Acceptance: name the agreed test set.')
  if (!/\d/.test(scope.acceptance.passMark)) out.push('Acceptance: the pass mark needs a number.')
  if (!scope.acceptance.signOff.name) out.push('Acceptance: name the person who signs off.')
  if (scope.milestones.length === 0) out.push('Milestones: add at least one, with what is shown.')
  if (!scope.handoverOwner.name) out.push('Handover owner is missing.')
  if (!scope.privacy.handling) out.push('Privacy: say how personal information is handled.')
  if (!presentation.title) out.push('Proposal title is missing.')
  if (presentation.investment.amountAud === null) out.push('Investment: enter the amount in AUD, GST exclusive.')
  if (!validUntil) out.push('Valid until date is missing.')
  else if (validUntil < today) out.push('Valid until date has passed.')
  return out
}
