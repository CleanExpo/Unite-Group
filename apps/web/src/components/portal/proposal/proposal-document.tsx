import Image from 'next/image'
import type { ReactNode } from 'react'

import { formatAud, formatAuDate, formatPlainDate, paragraphs } from '@/lib/portal/proposals/format'
import type { Photo, Presentation, Scope } from '@/lib/portal/proposals/types'
import { shownEvidence, shownTiles } from '@/lib/portal/proposals/validate'

import s from './proposal.module.css'

// The proposal as the client reads it, prints it and accepts it. One renderer for the portal page, the founder
// preview, the print/PDF view and the dev sample, so all four show the same thing. Sections, in order:
// cover, the one result, what we found, plan and phases, in and out of scope, how we will prove it, evidence,
// team and handover, investment, terms, accept. Anything unsourced has already been removed by validate.ts.

export interface ProposalDocumentProps {
  scope: Scope
  presentation: Presentation
  validUntil: string | null
  revision: number
  sowUrl: string | null
  /** The accept card: the form, the accepted record, or the expired notice. Rendered last. */
  accept: ReactNode
  /** Shown above the cover when this is not a live proposal (a preview or a sample). */
  banner?: ReactNode
}

function Figure({ photo, className, sizes = '(max-width: 768px) 100vw, 480px', priority = false }: {
  photo: Photo; className?: string; sizes?: string; priority?: boolean
}) {
  return (
    <figure className={`${s.figure} ${className ?? ''}`}>
      <div className={s.frame}>
        <Image src={photo.src} alt={photo.alt} fill sizes={sizes} priority={priority} referrerPolicy="no-referrer" />
      </div>
      <figcaption className={s.credit}>{photo.credit} – Source: {photo.source}</figcaption>
    </figure>
  )
}

function List({ items, empty }: { items: string[]; empty: string }) {
  if (items.length === 0) return <p className={s.muted}>{empty}</p>
  return <ul className={s.list}>{items.map((x, i) => <li key={i}>{x}</li>)}</ul>
}

export function ProposalDocument({ scope, presentation: p, validUntil, revision, sowUrl, accept, banner }: ProposalDocumentProps) {
  const tiles = shownTiles(p)
  const evidence = shownEvidence(p)
  const title = p.title || scope.projectName || 'Proposal'
  return (
    <article className={s.doc} aria-label={`Proposal: ${title}`}>
      {banner}

      {/* 1. Cover */}
      <header className={`${s.card} ${s.cover} ${p.cover ? s.coverPhoto : ''}`}>
        {p.cover && <Figure photo={p.cover} className={s.coverFigure} sizes="(max-width: 1200px) 100vw, 1120px" priority />}
        <div className={s.coverText}>
          <p className={s.eyebrow}>Proposal – version {revision}</p>
          <h1 className={s.display}>{title}</h1>
          {p.promise && <p className={s.promise}>{p.promise}</p>}
          <p className={s.meta}>Valid until {formatPlainDate(validUntil)} – Prices in AUD, GST exclusive</p>
        </div>
      </header>

      {/* 2. The one result */}
      <section className={s.card} aria-labelledby="pp-result">
        <p className={s.eyebrow}>The one result</p>
        <h2 id="pp-result" className={s.heading}>{p.result.headline || scope.objective}</h2>
        {p.result.headline && scope.objective && <p className={s.body}>{scope.objective}</p>}
        {tiles.length > 0 && (
          <ul className={s.tiles}>
            {tiles.map((t, i) => (
              <li key={i} className={s.tile}>
                <span className={s.tileValue}>{t.value}</span>
                <span className={s.tileLabel}>{t.label}</span>
                <span className={s.tileBasis}>{t.basis}</span>
              </li>
            ))}
          </ul>
        )}
        {scope.baseline.measure && (
          <p className={s.note}>
            Starting point: {scope.baseline.measure}
            {scope.baseline.method && `, measured by ${scope.baseline.method}`}
            {scope.baseline.takenOn ? ` on ${formatPlainDate(scope.baseline.takenOn)}` : ', measured on your data before targets are confirmed'}.
          </p>
        )}
      </section>

      {/* 3. What we found */}
      {(p.findings.text || p.findings.photos.length > 0) && (
        <section className={`${s.card} ${s.split}`} aria-labelledby="pp-found">
          <div>
            <p className={s.eyebrow}>What we found</p>
            <h2 id="pp-found" className={s.heading}>Where things stand today</h2>
            {paragraphs(p.findings.text).map((para, i) => <p key={i} className={s.body}>{para}</p>)}
          </div>
          {p.findings.photos.length > 0 && (
            <div className={`${s.photoGrid} ${s[`photos${Math.min(p.findings.photos.length, 4)}`]}`}>
              {p.findings.photos.map((ph, i) => <Figure key={i} photo={ph} />)}
            </div>
          )}
        </section>
      )}

      {/* 4. Plan and phases */}
      <section className={s.card} aria-labelledby="pp-plan">
        <p className={s.eyebrow}>Plan and phases</p>
        <h2 id="pp-plan" className={s.heading}>What you see, and when</h2>
        {scope.milestones.length === 0 ? <p className={s.muted}>Milestones to be confirmed.</p> : (
          <ol className={s.phases}>
            {scope.milestones.map((m, i) => (
              <li key={i} className={s.phase}>
                <span className={s.phaseDate}>{formatPlainDate(m.date || null)}</span>
                <span className={s.phaseName}>{m.name}</span>
                {m.shown && <span className={s.body}>You will see: {m.shown}</span>}
              </li>
            ))}
          </ol>
        )}
        {scope.dependencies.length > 0 && (
          <>
            <h3 className={s.sub}>What we need from you</h3>
            <ul className={s.list}>
              {scope.dependencies.map((d, i) => (
                <li key={i}>{d.item}{d.owner && ` (${d.owner})`}{d.neededBy && `, by ${formatPlainDate(d.neededBy)}`}</li>
              ))}
            </ul>
          </>
        )}
      </section>

      {/* 5. In and out of scope */}
      <section className={`${s.card} ${s.twoCol}`} aria-labelledby="pp-scope">
        <h2 id="pp-scope" className={s.srOnly}>What is in and out of scope</h2>
        <div>
          <p className={s.eyebrow}>In scope</p>
          <List items={scope.inScope} empty="To be confirmed." />
          {scope.deliverables.length > 0 && (
            <>
              <h3 className={s.sub}>What you can inspect</h3>
              <ul className={s.list}>
                {scope.deliverables.map((d, i) => <li key={i}><strong>{d.name}</strong>{d.howToInspect && `: ${d.howToInspect}`}</li>)}
              </ul>
            </>
          )}
        </div>
        <div>
          <p className={s.eyebrow}>Out of scope</p>
          <List items={scope.outOfScope} empty="Nothing listed." />
        </div>
      </section>

      {/* 6. How we will prove it */}
      <section className={s.card} aria-labelledby="pp-proof">
        <p className={s.eyebrow}>How we will prove it</p>
        <h2 id="pp-proof" className={s.heading}>Agreed tests, a pass mark, and a named person who signs off</h2>
        <ul className={s.tiles}>
          <li className={s.tile}><span className={s.tileLabel}>Test set</span><span className={s.tileText}>{scope.acceptance.testSet || 'To be agreed'}</span></li>
          <li className={s.tile}>
            <span className={s.tileLabel}>Pass mark</span>
            <span className={scope.acceptance.passMark.length > 12 ? s.tileText : s.tileValue}>{scope.acceptance.passMark || 'To be agreed'}</span>
          </li>
          <li className={s.tile}>
            <span className={s.tileLabel}>Signs off</span>
            <span className={s.tileText}>{scope.acceptance.signOff.name || 'To be named'}{scope.acceptance.signOff.role && `, ${scope.acceptance.signOff.role}`}</span>
          </li>
        </ul>
        {scope.acceptance.mustPass.length > 0 && (
          <>
            <h3 className={s.sub}>Must pass, whatever the score</h3>
            <List items={scope.acceptance.mustPass} empty="" />
          </>
        )}
      </section>

      {/* 7. Evidence: real work only, every figure with its source */}
      {evidence.length > 0 && (
        <section className={s.card} aria-labelledby="pp-evidence">
          <p className={s.eyebrow}>Evidence</p>
          <h2 id="pp-evidence" className={s.heading}>Work we have delivered</h2>
          <ul className={s.evidence}>
            {evidence.map((e, i) => (
              <li key={i} className={s.evidenceItem}>
                {e.photo && <Figure photo={e.photo} />}
                {e.figure && <span className={s.tileValue}>{e.figure}</span>}
                <span className={s.phaseName}>{e.title}</span>
                <span className={s.credit}>Source: {e.source}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 8. Team and handover owner */}
      <section className={s.card} aria-labelledby="pp-team">
        <p className={s.eyebrow}>Team and handover</p>
        <h2 id="pp-team" className={s.heading}>Who does the work, and who owns it after</h2>
        <ul className={s.people}>
          {p.team.map((m, i) => <li key={i}><strong>{m.name}</strong><span className={s.muted}>{m.role}</span></li>)}
          <li className={s.handover}>
            <strong>{scope.handoverOwner.name || 'To be named'}</strong>
            <span className={s.muted}>Handover owner{scope.handoverOwner.role && `, ${scope.handoverOwner.role}`}</span>
          </li>
        </ul>
        {(scope.contacts.client.name || scope.contacts.unite.name || scope.contacts.reportingCadence) && (
          <p className={s.note}>
            {scope.contacts.client.name && <>Your contact: {scope.contacts.client.name}{scope.contacts.client.role && ` (${scope.contacts.client.role})`}. </>}
            {scope.contacts.unite.name && <>Our contact: {scope.contacts.unite.name}{scope.contacts.unite.role && ` (${scope.contacts.unite.role})`}. </>}
            {scope.contacts.reportingCadence && <>Progress reports: {scope.contacts.reportingCadence}.</>}
          </p>
        )}
      </section>

      {/* 9. Investment */}
      <section className={`${s.card} ${s.investment}`} aria-labelledby="pp-invest">
        <p className={s.eyebrow}>Investment</p>
        <h2 id="pp-invest" className={s.display}>{formatAud(p.investment.amountAud)}</h2>
        <p className={s.body}>Australian dollars, GST exclusive. Valid until {formatPlainDate(validUntil)}.</p>
        {p.investment.paymentNote && <p className={s.body}>{p.investment.paymentNote}</p>}
      </section>

      {/* 10. Terms summary, linking the statement of work */}
      <section className={s.card} aria-labelledby="pp-terms">
        <p className={s.eyebrow}>Terms in brief</p>
        <h2 id="pp-terms" className={s.heading}>The short version</h2>
        <List items={p.termsSummary} empty="" />
        <dl className={s.terms}>
          <div><dt>Changes</dt><dd>{scope.changeProcess}</dd></div>
          {scope.assumptions.length > 0 && (
            <div><dt>Assumptions</dt><dd><ul className={s.list}>{scope.assumptions.map((a, i) => <li key={i}>{a}</li>)}</ul>If one proves false, we re-scope with you before going on.</dd></div>
          )}
          {scope.risks.length > 0 && <div><dt>Risks</dt><dd><ul className={s.list}>{scope.risks.map((r, i) => <li key={i}>{r.risk}{r.mitigation && `. What we do about it: ${r.mitigation}`}</li>)}</ul></dd></div>}
          {(scope.privacy.personalData || scope.privacy.handling) && (
            <div><dt>Your data</dt><dd>{scope.privacy.personalData && `${scope.privacy.personalData}. `}{scope.privacy.handling} We handle personal information under the Australian Privacy Principles.</dd></div>
          )}
          {(scope.support.period || scope.support.covers) && <div><dt>After handover</dt><dd>{scope.support.period}{scope.support.covers && `: ${scope.support.covers}`}</dd></div>}
          {(scope.intake.brandAssets || scope.intake.consent) && <div><dt>Brand and consent</dt><dd>{scope.intake.brandAssets} {scope.intake.consent}</dd></div>}
        </dl>
        <p className={s.note}>
          {sowUrl
            ? <>The full statement of work: <a href={sowUrl} rel="noopener noreferrer" target="_blank">read the statement of work</a>.</>
            : 'The full statement of work, with payment milestones and legal terms, follows your acceptance and matches this proposal.'}
        </p>
      </section>

      {/* 11. Accept */}
      <section className={`${s.card} ${s.accept}`} aria-labelledby="pp-accept">
        <h2 id="pp-accept" className={s.heading}>Accept this proposal</h2>
        {accept}
      </section>
    </article>
  )
}

/** Shown in the accept card once the client has accepted. */
export function AcceptedRecord({ name, role, acceptedAt }: { name: string | null; role: string | null; acceptedAt: string | null }) {
  return (
    <div role="status" className={s.acceptedBox}>
      <p className={s.phaseName}>Accepted by {name ?? 'your business'}{role && `, ${role}`}, on {acceptedAt ? formatAuDate(acceptedAt) : 'record'}.</p>
      <p className={s.body}>The scope is now locked. Any change follows the change process above. We will send the statement of work and the first milestone invoice next.</p>
    </div>
  )
}

/** Shown in the accept card when the proposal has passed its valid-until date. */
export function ExpiredNotice({ validUntil }: { validUntil: string | null }) {
  return (
    <p role="status" className={s.note}>
      This proposal was valid until {formatPlainDate(validUntil)} and can no longer be accepted. Please contact us for a current one.
    </p>
  )
}

export { s as proposalStyles }
