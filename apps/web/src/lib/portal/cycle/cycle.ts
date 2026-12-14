import { createHash } from 'node:crypto'
import { ClientCycleLedger } from './ledger'
import { approveDraft } from '../../margot/approval-gate'

export type Kind = 'mid' | 'end'
export type Snapshot = ReturnType<ClientCycleLedger['snapshot']>
type Event = {
  [
    K in
      | 'addClient'
      | 'addGoal'
      | 'transitionGoal'
      | 'requestClientReview'
      | 'acceptGoal'
      | 'updateCosts'
  ]: { method: K; args: Parameters<ClientCycleLedger[K]> }
}['addClient' | 'addGoal' | 'transitionGoal' | 'requestClientReview' | 'acceptGoal' | 'updateCosts']
export interface Decision {
  target: string
  hash: string
  action: 'approve' | 'clarify' | 'include' | 'remove'
  at: string
  actor: string
  sentence?: string
}
export interface Cycle {
  clientId: string
  month: string
  events: Event[]
  internalTitles: string[]
  decisions: Decision[]
  prepared?: Partial<Record<Kind, Pack>>
  runs: {
    kind: Kind
    start: number
    due: number
    status: 'expected' | 'ready' | 'failed' | 'missing'
    draft?: Pack
    notified?: string
  }[]
}
export interface Pack {
  kind: Kind
  lines: string[]
  problems: string[]
  next: string[]
}
export function project(c: Cycle) {
  const ledger = new ClientCycleLedger()
  for (const e of c.events) {
    switch (e.method) {
      case 'addClient':
        ledger.addClient(...e.args)
        break
      case 'addGoal':
        ledger.addGoal(...e.args)
        break
      case 'transitionGoal':
        ledger.transitionGoal(...e.args)
        break
      case 'requestClientReview':
        ledger.requestClientReview(...e.args)
        break
      case 'acceptGoal':
        ledger.acceptGoal(...e.args)
        break
      case 'updateCosts':
        ledger.updateCosts(...e.args)
        break
      default:
        throw Error('Unknown event')
    }
  }
  return ledger.snapshot(c.clientId, c.month)
}
function plain(value: string) {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}
export function sentence(result: string, titles: string[]) {
  const text = result.normalize('NFKC').trim().replace(/[.]$/, '')
  if (
    !/^[A-Za-z][A-Za-z0-9 ,’'()-]{5,155}$/.test(text) ||
    /\b[A-Z]{2,10} \d+\b/.test(text) ||
    !Array.isArray(titles) ||
    titles.some((t) => {
      const key = plain(t).replace(/^(?:[a-z]+ [0-9]+ )/, '')
      const normal = plain(text)
      return (
        !key || normal.includes(key) || normal.replaceAll(' ', '').includes(key.replaceAll(' ', ''))
      )
    }) ||
    /[a-z]+-\d+|\b(?:uni|jira|pr|pc)\s*\d+|\d+\s*(?:h(?:r|rs)?|mins?|minutes?|hours?|dollars?|aud|cents?)\b|\b(?:jira|linear|pr|api|internal|ticket|debug|engineering|commit|branch|localhost|deploy\w*|refactor\w*|backend|frontend|hour\w*|hrs?|cost\w*|fees?|margin\w*|spend\w*|budget\w*|aud|dollars?|cents?|price\w*|profit\w*|rates?|invoices?|billing|per cent|percent\w*|estimates?)\b/i.test(
      text,
    )
  )
    throw Error('Rewrite this goal in plain business language')
  return text[0].toUpperCase() + text.slice(1) + '.'
}
export function digest(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex')
}
export function proposal(c: Cycle, g: Snapshot['goals'][number]) {
  const target = 'goal/' + g.id
  const text = sentence(g.result, c.internalTitles)
  return {
    target,
    text,
    hash: digest([c.clientId, c.month, target, text, project(c).client.agreementVersion]),
  }
}
export function latest(c: Cycle, target: string) {
  return c.decisions.filter((d) => d.target === target).at(-1)
}
export function carry(c: Cycle, g: Snapshot['goals'][number]) {
  const p = proposal(c, g)
  const a = latest(c, p.target)
  if (g.met || a?.action !== 'approve' || a.hash !== p.hash || a.sentence !== p.text) return null
  const target = 'carry/' + g.id
  const hash = digest([target, p.hash, a.at])
  const last = latest(c, target)
  return {
    target,
    hash,
    selected: last?.hash === hash && last.action === 'include',
  }
}
export function draft(c: Cycle, kind: Kind): Pack {
  const goals = project(c).goals
  if (!goals.length || !['mid', 'end'].includes(kind)) throw Error('No review available')
  const pack: Pack = { kind, lines: [], problems: [], next: [] }
  for (const g of goals) {
    const p = proposal(c, g),
      a = latest(c, p.target)
    if (a?.action !== 'approve' || a.sentence !== p.text || a.hash !== p.hash)
      throw Error('Sentence approval pending')
    const state = g.waitingForClient
      ? 'Awaiting an explicit decision'
      : g.heldUpBy
        ? 'Changes requested'
        : g.stages.checkedLive
          ? 'Awaiting acceptance'
          : g.stages.released
            ? 'Live check pending'
            : g.stages.staffApproved
              ? 'Waiting for release'
              : g.stages.tested
                ? 'Staff approval pending'
                : g.stages.built
                  ? 'Testing pending'
                  : 'Work pending'
    if (kind === 'end' && !g.met && state === 'Staff approval pending') {
      pack.lines.push(a.sentence)
      pack.problems.push(
        'Testing passed. Our team still needs to sign off before release. Client acceptance is pending.',
      )
      continue
    }
    pack.lines.push((g.met ? 'Met' : kind === 'mid' ? state : 'Not met') + ' — ' + a.sentence)
    if (!g.met) {
      pack.problems.push('Goal ' + pack.lines.length + ' — ' + state + '.')
      if (kind === 'mid' && carry(c, g)?.selected) pack.next.push(a.sentence)
    }
  }
  return pack
}
export function review(c: Cycle, kind: Kind) {
  const pack = draft(c, kind)
  const target = 'pack/' + kind
  return {
    target,
    pack,
    hash: digest([
      c.clientId,
      c.month,
      project(c).client.agreementVersion,
      pack,
      c.decisions
        .filter(
          (d) => d.target.startsWith('goal/') || (kind === 'mid' && d.target.startsWith('carry/')),
        )
        .map((d) => [d.target, d.action, d.at, d.hash, d.actor]),
    ]),
  }
}
export function decide(
  c: Cycle,
  actor: string,
  target: string,
  hash: string,
  action: Decision['action'],
  now = new Date(),
) {
  if (!actor.trim()) throw Error('Invalid decision')
  if (target.startsWith('carry/')) {
    const item = project(c).goals.find((g) => 'carry/' + g.id === target)
    const option = item && carry(c, item)
    if (!option || option.hash !== hash || action !== (option.selected ? 'remove' : 'include'))
      throw Error('Stale decision')
    c.decisions.push({ target, hash, action, actor, at: now.toISOString() })
  } else {
    if (!['approve', 'clarify'].includes(action)) throw Error('Invalid decision')
    const goal = project(c).goals.find((g) => 'goal/' + g.id === target)
    const candidate = goal ? proposal(c, goal) : review(c, target === 'pack/mid' ? 'mid' : 'end')
    if (candidate.target !== target || candidate.hash !== hash) throw Error('Stale decision')
    const previous = latest(c, target)
    if (previous?.hash === hash && (previous.action === 'approve' || action === 'clarify'))
      throw Error('Decision already recorded')
    const receipt: Decision = {
      target,
      hash,
      action,
      actor,
      at: now.toISOString(),
    }
    if (action === 'approve') {
      const body = 'text' in candidate ? candidate.text : JSON.stringify(candidate.pack)
      approveDraft({ id: target, body, channel: 'email', status: 'awaiting_approval' }, actor, 'ui')
      if ('text' in candidate) receipt.sentence = candidate.text
    }
    c.decisions.push(receipt)
  }
  // Freeze only approved text for the isolated scheduler. No free-form draft input.
  c.prepared = {}
  for (const kind of ['mid', 'end'] as const) {
    try {
      c.prepared[kind] = draft(c, kind)
    } catch {
      delete c.prepared[kind]
    }
  }
}
export function calendar(month: string): Cycle['runs'] {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw Error('Invalid month')
  const [y, m] = month.split('-').map(Number)
  return (['mid', 'end'] as const).map((kind) => {
    const start = Date.UTC(
      y,
      m - 1,
      kind === 'mid' ? 15 : new Date(Date.UTC(y, m, 0)).getUTCDate(),
      0,
    )
    return { kind, start, due: start + 2 * 3600000, status: 'expected' }
  })
}
export function tick(c: Cycle, now: number, finish: () => number = () => now) {
  c.runs = calendar(c.month).map(
    (expected) => c.runs.find((run) => run.kind === expected.kind) ?? expected,
  )
  for (const run of c.runs) {
    if (run.status !== 'expected' || now < run.start) continue
    if (now >= run.due) {
      run.status = 'missing'
      continue
    }
    try {
      run.draft = draft(c, run.kind)
      if (finish() >= run.due) {
        delete run.draft
        run.status = 'missing'
      } else run.status = 'ready'
    } catch {
      run.status = 'failed'
    }
  }
}
