import { getFounderUserId } from '@/lib/auth/founder-user-id'
import { createHash } from 'node:crypto'
import { clientActions, VERDICT_RESULT, type ClientVerdict } from '@/lib/portal/projects/state'
import type { Cycle } from '@/lib/portal/cycle/cycle'

type Costs = Pick<GoalInput, 'spentCents' | 'committedCents' | 'expectedToFinishCents'>
type Quote = { revision: number; total: number; ceiling: number; key: string }
const sumCosts = (cost: Costs) => cost.spentCents + cost.committedCents + cost.expectedToFinishCents
const warning = (total: number, limit: number) =>
  total >= limit
    ? 'Phill: stop new commitments. Reduce scope, defer work or renegotiate.'
    : total >= limit - Math.floor(limit / 5)
      ? 'Phill: monthly cost has reached 80% of the ceiling'
      : null

export type Stage = 'built' | 'tested' | 'staffApproved' | 'released' | 'checkedLive'
export type WorkList = 'oldDefects' | 'disputedWork' | 'newRequests' | 'awaitingRelease'

export interface ClientRecord {
  id: string
  legalEntity: string
  authorisedApprovers: string[]
  agreementVersion: string
  monthlyFeeCents: number
  costCeilingCents?: number
  engineeringCapacity: number
}

export interface GoalInput {
  id: string
  clientId: string
  month: string
  businessResult: string
  decisionMaker: string
  staffTester: string
  acceptanceChecks: string[]
  privateCostEstimateCents: number
  spentCents: number
  committedCents: number
  expectedToFinishCents: number
  clientNeeds: string
  releaseRoute: string
  outOfScope: string[]
  engineer: string
  list?: WorkList
}

const STAGES: readonly Stage[] = ['built', 'tested', 'staffApproved', 'released', 'checkedLive']
const LISTS: readonly WorkList[] = ['oldDefects', 'disputedWork', 'newRequests', 'awaitingRelease']
const positive = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0
const text = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const engineerKey = (id: string) => id.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()
const copy = <T>(v: T): T => structuredClone(v)
/**
 * The only way data enters the ledger. It accepts plain data as JSON would hold it and copies each
 * value once. Getters, hidden fields, class instances and gaps in lists are refused, not guessed.
 */
function plain<T>(value: T): T {
  if (value === null || ['string', 'number', 'boolean', 'undefined'].includes(typeof value))
    return value
  const list = Array.isArray(value)
  const prototype = typeof value === 'object' ? Object.getPrototypeOf(value) : undefined
  if (!list && prototype !== null && (!prototype || Object.getPrototypeOf(prototype) !== null))
    throw Error('Invalid input: plain data only')
  const entries = Reflect.ownKeys(value as object)
    .filter((key) => !(list && key === 'length'))
    .map((key, index): [string, unknown] => {
      const field = Object.getOwnPropertyDescriptor(value, key)
      if (
        typeof key !== 'string' ||
        !field?.enumerable ||
        !('value' in field) ||
        (list && key !== String(index))
      )
        throw Error('Invalid input: plain data only')
      return [key, plain(field.value)]
    })
  if (list && entries.length !== value.length) throw Error('Invalid input: plain data only')
  return (list ? entries.map(([, item]) => item) : Object.fromEntries(entries)) as T
}
function amounts(value: Costs): Costs {
  const { spentCents, committedCents, expectedToFinishCents } = plain(value)
  if (![spentCents, committedCents, expectedToFinishCents].every(positive))
    throw Error('Invalid cost values')
  return { spentCents, committedCents, expectedToFinishCents }
}
/** One plain copy of a goal. An estimate with no allocation yet is entirely outstanding. */
function plainGoal(value: GoalInput): GoalInput {
  const g = plain(value)
  if (!text(g.month) || !/^\d{4}-(0[1-9]|1[0-2])$/.test(g.month))
    throw Error('Invalid monthly goal')
  const costs = amounts(g)
  if (sumCosts(costs) === 0) costs.expectedToFinishCents = g.privateCostEstimateCents
  return { ...g, ...costs }
}

interface GoalRecord extends GoalInput {
  evidence: Partial<Record<Stage, string>>
  decisions: Array<NonNullable<GoalRecord['clientDecision']>>
  awaitingClientReview: boolean
  clientDecision: {
    approver: string
    decision: ClientVerdict
    agreementVersion: string
    evidence: string
  } | null
}

/** Rebuild the monthly projection from the private journal before applying a decision. */
export class ClientCycleLedger {
  #clients = new Map<string, ClientRecord>()
  #goals = new Map<string, GoalRecord>()
  #engineers = new Set<string>()

  // Historical display names stay readable. The founder action instead uses the signed-in ID.
  readonly #authority = getFounderUserId()
  #mayRecord(actor: string) {
    if (!text(actor)) return false
    if (this.#historical) return actor === this.#authority || actor === 'Phill McGurk'
    return this.#current() && actor === this.#authority
  }
  /** Once the founder changes, this ledger is finished, even if the old founder returns. */
  #current() {
    if (this.#authority !== getFounderUserId()) this.#retired = true
    return !this.#retired
  }
  #monthTotal(clientId: string, month: string, except?: string) {
    return [...this.#goals.values()]
      .filter((g) => g.clientId === clientId && g.month === month && g.id !== except)
      .reduce((sum, g) => sum + sumCosts(g), 0)
  }
  #retired = false
  #historical = false
  #revision = 0
  #issued = new Map<string, Quote>()
  #permission?: Quote
  #history: Array<Quote & { actor: string; at: string }> = []

  // Only a snapshot can leave this projection. Reading a historical entry grants no new authority.
  static #restore(c: Cycle) {
    const ledger = new ClientCycleLedger()
    ledger.#historical = true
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
    ledger.#historical = false
    return ledger
  }
  static history(c: Cycle) {
    return this.#restore(c).snapshot(c.clientId, c.month)
  }
  static costChange(
    c: Cycle,
    id: string,
    amount: number,
    mode: 'extra' | 'forecast',
    actor: string,
    approvedKey?: string,
  ) {
    if (!text(actor) || actor !== getFounderUserId()) throw Error('Founder identity required')
    const ledger = this.#restore(c)
    const g = ledger.#goals.get(id)
    if (!g || g.clientId !== c.clientId || g.month !== c.month || !positive(amount))
      throw Error('Invalid goal or amount')
    const costs = {
      spentCents: g.spentCents,
      committedCents: g.committedCents,
      expectedToFinishCents: g.expectedToFinishCents,
    }
    if (mode === 'forecast') costs.expectedToFinishCents = amount
    else {
      if (!amount) throw Error('Commitment refused')
      costs.committedCents += amount
      const quote = ledger.quoteCosts(id, costs)
      if (approvedKey === undefined) return { costs, total: quote.total, key: quote.key }
      if (!approvedKey || approvedKey !== quote.key) throw Error('Stale commitment')
      ledger.approveCost(quote, actor)
    }
    ledger.updateCosts(id, actor, costs)
    const b = ledger.snapshot(c.clientId, c.month).privateBudgetCents
    const total = b.spent + b.committed + b.expected
    if (!positive(total)) throw Error('Invalid forecast')
    return { costs, total, key: approvedKey }
  }
  #quote(g: GoalInput, costs: Costs, creating: boolean) {
    if (!this.#current()) throw Error('The founder changed. Reload before requesting approval')
    const client = this.#clients.get(g.clientId)
    if (!client) throw Error('Unknown client')
    if (g.list === 'disputedWork' && costs.committedCents > (creating ? 0 : g.committedCents))
      throw Error('Commitment refused while this work is disputed')
    const current = this.#monthTotal(g.clientId, g.month)
    const total = current - (creating ? 0 : sumCosts(g)) + sumCosts(costs)
    const ceiling = client.costCeilingCents!
    if (!Number.isSafeInteger(total) || Math.max(total, current) >= ceiling)
      throw Error('Cost ceiling reached; new commitment refused')
    const key = createHash('sha256')
      .update(
        JSON.stringify(
          [this.#authority, client, creating, g, costs, current, this.#revision],
          (_name, value) => {
            // JSONB may change the key order between preview and confirmation.
            if (!value || typeof value !== 'object' || Array.isArray(value)) return value
            return Object.fromEntries(
              Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
            )
          },
        ),
      )
      .digest('hex')
    const quote = { key, revision: this.#revision, total, ceiling }
    this.#issued.set(key, copy(quote))
    return quote
  }
  quoteGoal(g: GoalInput) {
    const input = plainGoal(g)
    return this.#quote(input, amounts(input), true)
  }
  quoteCosts(id: string, costs: Costs) {
    const g = this.#goals.get(id)
    if (!g) throw Error('Unknown goal')
    return this.#quote(g, amounts(costs), false)
  }
  approveCost(q: Quote, actor: string) {
    const { key, revision, total, ceiling } = plain(q)
    if (!this.#mayRecord(actor)) throw Error('Only Phill may approve commitments')
    const issued = this.#issued.get(key)
    if (
      !issued ||
      issued.revision !== this.#revision ||
      issued.revision !== revision ||
      issued.total !== total ||
      issued.ceiling !== ceiling
    )
      throw Error('Stale commitment')
    this.#permission = copy(issued)
    this.#issued.clear()
    this.#history.push({ ...copy(issued), actor, at: new Date().toISOString() })
  }
  costHistory() {
    return copy(this.#history)
  }
  /** Every new commitment needs its own exact approval. 80% of the ceiling is only a warning. */
  #require(q: Quote) {
    const allowed = this.#permission
    if (
      !allowed ||
      q.key !== allowed.key ||
      q.total !== allowed.total ||
      q.ceiling !== allowed.ceiling
    )
      throw Error('Fresh founder approval required for this commitment')
  }
  /** Every successful change ends here, so no approval or quote can outlive it. */
  #changed() {
    this.#permission = undefined
    this.#issued.clear()
    this.#revision++
  }

  constructor(clients: ClientRecord[] = []) {
    for (const client of clients) this.addClient(client)
  }

  addClient(value: ClientRecord): void {
    const input = plain(value)
    if (
      !text(input.id) ||
      !text(input.legalEntity) ||
      !text(input.agreementVersion) ||
      !Array.isArray(input.authorisedApprovers) ||
      input.authorisedApprovers.length === 0 ||
      input.authorisedApprovers.some((x) => !text(x)) ||
      !positive(input.monthlyFeeCents) ||
      !Number.isSafeInteger(input.engineeringCapacity) ||
      input.engineeringCapacity < 1 ||
      (input.costCeilingCents !== undefined && !positive(input.costCeilingCents))
    )
      throw Error('Invalid client record')
    if (this.#clients.has(input.id)) throw Error('Client already exists')
    const costCeilingCents = input.costCeilingCents ?? Math.floor(input.monthlyFeeCents * 0.25)
    this.#clients.set(
      input.id,
      copy({ ...input, costCeilingCents, authorisedApprovers: [...input.authorisedApprovers] }),
    )
    this.#changed()
  }

  addGoal(value: GoalInput, actor: string): { warning: string | null } {
    const input = plainGoal(value)
    if (!this.#mayRecord(actor)) throw Error('Only Phill may record a goal')
    const client = this.#clients.get(input.clientId)
    if (!client) throw Error('Unknown client')
    if (this.#goals.has(input.id)) throw Error('Goal already exists')
    if (
      ![
        'id',
        'businessResult',
        'decisionMaker',
        'staffTester',
        'clientNeeds',
        'releaseRoute',
        'engineer',
      ].every((k) => text((input as unknown as Record<string, unknown>)[k])) ||
      !Array.isArray(input.acceptanceChecks) ||
      input.acceptanceChecks.length === 0 ||
      input.acceptanceChecks.some((x) => !text(x)) ||
      !Array.isArray(input.outOfScope) ||
      input.outOfScope.some((x) => !text(x)) ||
      !positive(input.privateCostEstimateCents) ||
      (input.list !== undefined && !LISTS.includes(input.list))
    )
      throw Error('Invalid monthly goal')
    if (this.#engineers.has(engineerKey(input.engineer)))
      throw Error('Engineer already has an active outcome')
    const monthGoals = [...this.#goals.values()].filter(
      (g) => g.clientId === input.clientId && g.month === input.month,
    )
    const total = this.#monthTotal(input.clientId, input.month) + sumCosts(input)
    const ceiling = client.costCeilingCents!
    if (total >= ceiling) throw Error('Cost ceiling reached; new commitment refused')
    if (monthGoals.filter((g) => !g.evidence.checkedLive).length >= client.engineeringCapacity)
      throw Error('Client engineering capacity exceeded')
    if (!this.#historical && (input.committedCents > 0 || warning(total, ceiling)))
      this.#require(this.quoteGoal(input))
    const goal: GoalRecord = {
      ...copy(input),
      evidence: {},
      decisions: [],
      awaitingClientReview: false,
      clientDecision: null,
    }
    this.#goals.set(goal.id, goal)
    this.#engineers.add(engineerKey(goal.engineer))
    this.#changed()
    return { warning: warning(total, ceiling) }
  }

  transitionGoal(id: string, stage: Stage, evidence: string, actor?: string): void {
    const goal = this.#goals.get(id)
    if (!goal) throw Error('Unknown goal')
    if (!STAGES.includes(stage) || !text(evidence)) throw Error('Stage evidence is required')
    if (stage === 'staffApproved' && actor !== goal.staffTester)
      throw Error('The named staff tester must approve the test evidence')
    const index = STAGES.indexOf(stage)
    if (goal.evidence[stage]) throw Error('Stage already recorded')
    if (index > 0 && !goal.evidence[STAGES[index - 1]])
      throw Error('Earlier stage has not been evidenced')
    goal.evidence[stage] =
      stage === 'staffApproved' ? goal.staffTester + ' | ' + evidence.trim() : evidence.trim()
    // Only the client's acceptance resolves a dispute. Delivery progress does not.
    if (stage === 'staffApproved' && goal.list !== 'disputedWork') goal.list = 'awaitingRelease'
    if (stage === 'checkedLive') this.#engineers.delete(engineerKey(goal.engineer))
    this.#changed()
  }

  updateCosts(
    id: string,
    actor: string,
    value: { spentCents: number; committedCents: number; expectedToFinishCents: number },
  ): { warning: string | null } {
    const costs = amounts(value)
    const goal = this.#goals.get(id)
    if (!goal || !this.#mayRecord(actor)) throw Error('Only Phill may update a known goal budget')
    const client = this.#clients.get(goal.clientId)!
    const total = this.#monthTotal(goal.clientId, goal.month, id) + sumCosts(costs)
    if (!positive(total)) throw Error('Invalid cost values: the month total is too large')
    const oldCommitments = goal.committedCents
    const newCommitments = costs.committedCents
    if (newCommitments > oldCommitments && total >= client.costCeilingCents!)
      throw Error('Cost ceiling reached; new commitment refused')
    if (costs.spentCents < goal.spentCents) throw Error('Recorded spend cannot decrease')
    if (!this.#historical && newCommitments > oldCommitments)
      this.#require(this.quoteCosts(id, costs))
    goal.spentCents = costs.spentCents
    goal.committedCents = costs.committedCents
    goal.expectedToFinishCents = costs.expectedToFinishCents
    this.#changed()
    return { warning: warning(total, client.costCeilingCents!) }
  }

  requestClientReview(id: string): void {
    const goal = this.#goals.get(id)
    if (!goal || goal.clientDecision?.decision === 'accept' || !goal.evidence.checkedLive)
      throw Error('Goal must be checked live before review')
    goal.awaitingClientReview = true
    this.#changed()
  }

  acceptGoal(
    id: string,
    value: {
      approver: string
      decision: ClientVerdict
      agreementVersion: string
      evidence: string
    },
  ): void {
    const input = plain(value)
    const goal = this.#goals.get(id)
    const client = goal && this.#clients.get(goal.clientId)
    if (!goal || !client || !goal.awaitingClientReview)
      throw Error('No goal is awaiting client review')
    if (!client.authorisedApprovers.includes(input.approver))
      throw Error('Approver is not authorised')
    if (input.agreementVersion !== client.agreementVersion || !text(input.evidence))
      throw Error('Agreement version or decision evidence does not match')
    const allowed = clientActions('awaiting_client_review', 'client', false)
    if (!allowed.includes(input.decision)) throw Error('Client decision is not available')
    if (VERDICT_RESULT[input.decision] === 'clarification_required') goal.list = 'disputedWork'
    else if (goal.list === 'disputedWork') goal.list = undefined
    goal.clientDecision = { ...copy(input), evidence: input.evidence.trim() }
    goal.decisions.push(copy(goal.clientDecision))
    goal.awaitingClientReview = false
    this.#changed()
  }

  snapshot(clientId: string, month: string) {
    const client = this.#clients.get(clientId)
    if (!client) throw Error('Unknown client')
    const goals = [...this.#goals.values()].filter(
      (g) => g.clientId === clientId && g.month === month,
    )
    const queues = Object.fromEntries(
      LISTS.map((list) => [
        list,
        goals
          .filter(
            (g) =>
              (!g.evidence.released || g.list === 'disputedWork') &&
              (g.list ?? 'newRequests') === list,
          )
          .map((g) => ({ id: g.id, businessResult: g.businessResult, engineer: g.engineer })),
      ]),
    ) as Record<WorkList, Array<{ id: string; businessResult: string; engineer: string }>>
    return copy({
      client: {
        id: client.id,
        legalEntity: client.legalEntity,
        authorisedApprovers: client.authorisedApprovers,
        agreementVersion: client.agreementVersion,
        engineeringCapacity: client.engineeringCapacity,
      },
      privateBudgetCents: {
        estimates: goals.map((g) => ({ id: g.id, estimate: g.privateCostEstimateCents })),
        monthlyFee: client.monthlyFeeCents,
        ceiling: client.costCeilingCents!,
        spent: goals.reduce((n, g) => n + g.spentCents, 0),
        committed: goals.reduce((n, g) => n + g.committedCents, 0),
        expected: goals.reduce((n, g) => n + g.expectedToFinishCents, 0),
      },
      goals: goals.map((g) => ({
        id: g.id,
        result: g.businessResult,
        met: g.clientDecision?.decision === 'accept',
        heldUpBy:
          g.clientDecision?.decision === 'request_changes'
            ? g.clientDecision.evidence
            : g.awaitingClientReview
              ? 'Waiting for an explicit client decision'
              : undefined,
        decisionMaker: g.decisionMaker,
        staffTester: g.staffTester,
        acceptanceChecks: g.acceptanceChecks,
        clientNeeds: g.clientNeeds,
        releaseRoute: g.releaseRoute,
        outOfScope: g.outOfScope,
        engineer: g.engineer,
        stages: copy(g.evidence),
        decisions: copy(g.decisions),
        clientDecision: copy(g.clientDecision),
        waitingForClient: g.awaitingClientReview,
      })),
      queues,
    })
  }
}
