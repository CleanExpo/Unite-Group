import type { Presentation, Scope } from './types'

// The founder editor writes repeated items as one line each, fields separated by " | ". This file turns those lines
// into the stored shapes and back. The result still goes through readScope/readPresentation before it is saved.

export type EditorFields = Record<string, string>

function rows(v: string | undefined, width: number): string[][] {
  return (v ?? '').split('\n').map((l) => l.trim()).filter(Boolean)
    .map((l) => { const parts = l.split('|').map((p) => p.trim()); while (parts.length < width) parts.push(''); return parts })
}
function plain(v: string | undefined): string[] {
  return (v ?? '').split('\n').map((l) => l.trim()).filter(Boolean)
}
const join = (items: string[][]) => items.map((p) => p.join(' | ').replace(/( \| )+$/, '')).join('\n')
const amount = (v: string | undefined): number | null => {
  const n = Number((v ?? '').replace(/[$,\s]/g, ''))
  return (v ?? '').trim() && Number.isFinite(n) ? n : null
}
const photo = (src: string, alt: string, credit: string, source: string) => (src ? { src, alt, credit, source } : null)

export function fieldsToDocuments(f: EditorFields): { scope: unknown; presentation: unknown } {
  const scope = {
    projectName: f.projectName, objective: f.objective,
    baseline: { measure: f.baselineMeasure, method: f.baselineMethod, takenOn: f.baselineTakenOn },
    inScope: plain(f.inScope), outOfScope: plain(f.outOfScope),
    deliverables: rows(f.deliverables, 2).map(([name, howToInspect]) => ({ name, howToInspect })),
    acceptance: {
      testSet: f.testSet, passMark: f.passMark, mustPass: plain(f.mustPass),
      signOff: { name: f.signOffName, role: f.signOffRole },
    },
    assumptions: plain(f.assumptions),
    dependencies: rows(f.dependencies, 3).map(([item, owner, neededBy]) => ({ item, owner, neededBy })),
    risks: rows(f.risks, 2).map(([risk, mitigation]) => ({ risk, mitigation })),
    milestones: rows(f.milestones, 3).map(([name, date, shown]) => ({ name, date, shown })),
    changeProcess: f.changeProcess,
    handoverOwner: { name: f.handoverName, role: f.handoverRole },
    privacy: { personalData: f.privacyData, handling: f.privacyHandling },
    contacts: {
      client: { name: f.clientContactName, role: f.clientContactRole },
      unite: { name: f.uniteContactName, role: f.uniteContactRole },
      reportingCadence: f.reportingCadence,
    },
    support: { period: f.supportPeriod, covers: f.supportCovers },
    intake: { brandAssets: f.brandAssets, consent: f.consent },
  }
  const [coverSrc, coverAlt, coverCredit, coverSource] = rows(f.cover, 4)[0] ?? ['', '', '', '']
  const presentation = {
    title: f.title, promise: f.promise, cover: photo(coverSrc, coverAlt, coverCredit, coverSource),
    result: { headline: f.resultHeadline, tiles: rows(f.tiles, 3).map(([value, label, basis]) => ({ value, label, basis })) },
    findings: { text: f.findingsText, photos: rows(f.findingsPhotos, 4).map(([a, b, c, d]) => photo(a, b, c, d)) },
    evidence: rows(f.evidence, 7).map(([title, figure, source, src, alt, credit, psource]) => ({
      title, figure, source, photo: photo(src, alt, credit, psource),
    })),
    team: rows(f.team, 2).map(([name, role]) => ({ name, role })),
    investment: { amountAud: amount(f.amountAud), paymentNote: f.paymentNote },
    termsSummary: plain(f.termsSummary),
  }
  return { scope, presentation }
}

export function documentsToFields(scope: Scope, p: Presentation, validUntil: string | null): EditorFields {
  return {
    validUntil: validUntil ?? '',
    projectName: scope.projectName, objective: scope.objective,
    baselineMeasure: scope.baseline.measure, baselineMethod: scope.baseline.method, baselineTakenOn: scope.baseline.takenOn,
    inScope: scope.inScope.join('\n'), outOfScope: scope.outOfScope.join('\n'),
    deliverables: join(scope.deliverables.map((d) => [d.name, d.howToInspect])),
    testSet: scope.acceptance.testSet, passMark: scope.acceptance.passMark, mustPass: scope.acceptance.mustPass.join('\n'),
    signOffName: scope.acceptance.signOff.name, signOffRole: scope.acceptance.signOff.role,
    assumptions: scope.assumptions.join('\n'),
    dependencies: join(scope.dependencies.map((d) => [d.item, d.owner, d.neededBy])),
    risks: join(scope.risks.map((r) => [r.risk, r.mitigation])),
    milestones: join(scope.milestones.map((m) => [m.name, m.date, m.shown])),
    changeProcess: scope.changeProcess,
    handoverName: scope.handoverOwner.name, handoverRole: scope.handoverOwner.role,
    privacyData: scope.privacy.personalData, privacyHandling: scope.privacy.handling,
    clientContactName: scope.contacts.client.name, clientContactRole: scope.contacts.client.role,
    uniteContactName: scope.contacts.unite.name, uniteContactRole: scope.contacts.unite.role,
    reportingCadence: scope.contacts.reportingCadence,
    supportPeriod: scope.support.period, supportCovers: scope.support.covers,
    brandAssets: scope.intake.brandAssets, consent: scope.intake.consent,
    title: p.title, promise: p.promise,
    cover: p.cover ? join([[p.cover.src, p.cover.alt, p.cover.credit, p.cover.source]]) : '',
    resultHeadline: p.result.headline, tiles: join(p.result.tiles.map((t) => [t.value, t.label, t.basis])),
    findingsText: p.findings.text, findingsPhotos: join(p.findings.photos.map((x) => [x.src, x.alt, x.credit, x.source])),
    evidence: join(p.evidence.map((e) => [e.title, e.figure, e.source, ...(e.photo ? [e.photo.src, e.photo.alt, e.photo.credit, e.photo.source] : [])])),
    team: join(p.team.map((m) => [m.name, m.role])),
    amountAud: p.investment.amountAud === null ? '' : String(p.investment.amountAud), paymentNote: p.investment.paymentNote,
    termsSummary: p.termsSummary.join('\n'),
  }
}
