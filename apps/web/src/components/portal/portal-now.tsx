import { ArrowRight } from 'lucide-react'

import { projectPath } from '@/lib/portal/paths'
import { formatAuDate } from '@/lib/portal/projects/forecast'
import type { ProjectItem, ProjectView } from '@/lib/portal/projects/service'
import { STATE_LABEL, type ItemState } from '@/lib/portal/projects/state'

import s from './portal.module.css'

// The first thing an owner sees: does anything need me, and where is my work up to. Every word comes from their own live
// rows. The five stages are the fourteen states grouped; a request is never shown further along than its state says.

export const STAGES = ['Received', 'Agreed', 'Being built', 'Your check', 'Live'] as const

/** The stage reached, 0 to 4, or null when it is blocked. */
export function stageOf(state: ItemState): number | null {
  switch (state) {
    case 'blocked': return null
    case 'proposed': case 'clarification_required': return 0
    case 'approved_scope': case 'ready_for_development': return 1
    case 'in_development': case 'in_testing': case 'technically_verified': return 2
    case 'awaiting_client_review': case 'client_accepted': case 'approved_for_release': case 'deployed': return 3
    case 'production_verified': case 'done': return 4
  }
}

const SHOWN = 4

export function PortalNow({ now }: { now: ProjectView | 'unavailable' }) {
  if (now === 'unavailable') {
    return (
      <section className={s.section} aria-label="Your project">
        <div className={s.wrap}>
          <div className={s.panel} role="status">
            <p className={s.panelText}>We could not load your project just now. Nothing has been lost. Please refresh in a minute.</p>
          </div>
        </div>
      </section>
    )
  }
  const waiting = now.waitingOnYou
  const here = projectPath(now.project.slug)
  const elsewhere = now.otherProjects.filter((p) => p.waiting > 0)
  const total = waiting.length + elsewhere.reduce((n, p) => n + p.waiting, 0)
  const moving = now.items.filter((i) => i.group !== 'waiting_on_you' && i.group !== 'released').slice(0, SHOWN)
  return (
    <>
      <section className={s.section} aria-labelledby="portal-needs-you">
        <div className={s.wrap}>
          <div className={`${s.panel} ${total ? s.needsYou : ''}`} data-testid="portal-needs-you">
            <h2 id="portal-needs-you" className={s.planName}>
              {total === 0 ? 'Nothing needs you right now.' : total === 1 ? '1 thing needs you.' : `${total} things need you.`}
            </h2>
            {waiting.slice(0, SHOWN).map((i) => <p key={i.id} className={s.nowTitle}>{i.title} <span className={s.note}>{STATE_LABEL[i.state]}</span></p>)}
            {elsewhere.map((p) => <p key={p.slug} className={s.nowTitle}><a href={projectPath(p.slug)} className={s.stepLink}>{p.name}: {p.waiting === 1 ? '1 thing needs you' : `${p.waiting} things need you`}<ArrowRight size={16} aria-hidden="true" /></a></p>)}
            <div className={s.actions}>
              {waiting.length ? <a href={here} className={s.ctaPrimary}>{waiting.length === 1 ? 'Look at it now' : 'Look at them now'}</a> : null}
              <a href={`${here}#new-request`} className={waiting.length ? s.ctaSecondary : s.ctaPrimary}>Ask for something</a>
            </div>
          </div>
        </div>
      </section>
      {moving.length ? (
        <section className={s.section} aria-labelledby="portal-moving">
          <div className={s.wrap}>
            <h2 id="portal-moving" className={s.h2}>With our team</h2>
            <ul className={s.nowList}>{moving.map((i) => <Moving key={i.id} item={i} />)}</ul>
            <a href={here} className={s.stepLink}>See everything<ArrowRight size={16} aria-hidden="true" /></a>
          </div>
        </section>
      ) : null}
    </>
  )
}

function Moving({ item }: { item: ProjectItem }) {
  const stage = stageOf(item.state)
  return (
    <li className={s.panel}>
      <p className={s.nowTitle}>{item.title}</p>
      <p className={s.note}>{STATE_LABEL[item.state]}, updated {formatAuDate(item.updatedAt)}</p>
      {stage === null ? <p className={s.stepText}>{item.blockerReason}</p> : (
        <ol className={s.stages} aria-label={`Step ${stage + 1} of ${STAGES.length}: ${STAGES[stage]}`}>
          {STAGES.map((name, n) => <li key={name} data-reached={n <= stage} aria-current={n === stage ? 'step' : undefined}>{name}</li>)}
        </ol>
      )}
    </li>
  )
}
