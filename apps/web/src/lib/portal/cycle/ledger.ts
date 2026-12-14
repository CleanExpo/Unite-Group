import { clientActions, VERDICT_RESULT, type ClientVerdict } from '../projects/state'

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
const positive = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0
const text = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const engineerKey = (id: string) => id.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()
const copy = <T>(v: T): T => structuredClone(v)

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

  constructor(clients: ClientRecord[] = []) {
    for (const client of clients) this.addClient(client)
  }

  addClient(input: ClientRecord): void {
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
  }

  addGoal(input: GoalInput, actor: string): { warning: string | null } {
    if (actor !== 'Phill McGurk') throw Error('Only Phill may record a goal')
    const client = this.#clients.get(input.clientId)
    if (!client) throw Error('Unknown client')
    if (this.#goals.has(input.id)) throw Error('Goal already exists')
    if (
      !/^\d{4}-(0[1-9]|1[0-2])$/.test(input.month) ||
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
      !positive(input.spentCents) ||
      !positive(input.committedCents) ||
      !positive(input.expectedToFinishCents) ||
      (input.list !== undefined && !LISTS.includes(input.list))
    )
      throw Error('Invalid monthly goal')
    if (this.#engineers.has(engineerKey(input.engineer)))
      throw Error('Engineer already has an active outcome')
    const monthGoals = [...this.#goals.values()].filter(
      (g) => g.clientId === input.clientId && g.month === input.month,
    )
    // A new estimate with no allocation yet is entirely outstanding. Never add it twice.
    if (input.spentCents + input.committedCents + input.expectedToFinishCents === 0)
      input = { ...input, expectedToFinishCents: input.privateCostEstimateCents }
    const total =
      monthGoals.reduce((sum, g) => sum + g.spentCents + g.committedCents + g.expectedToFinishCents, 0) +
      input.spentCents +
      input.committedCents +
      input.expectedToFinishCents
    const ceiling = client.costCeilingCents!
    if (total >= ceiling) throw Error('Cost ceiling reached; new commitment refused')
    if (monthGoals.filter((g) => !g.evidence.checkedLive).length >= client.engineeringCapacity)
      throw Error('Client engineering capacity exceeded')
    const goal: GoalRecord = {
      ...copy(input),
      evidence: {},
      decisions: [],
      awaitingClientReview: false,
      clientDecision: null,
    }
    this.#goals.set(goal.id, goal)
    this.#engineers.add(engineerKey(goal.engineer))
    return {
      warning: total >= ceiling * 0.8 ? 'Phill: monthly cost has reached 80% of the ceiling' : null,
    }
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
    if (stage === 'staffApproved') goal.list = 'awaitingRelease'
    if (stage === 'checkedLive') this.#engineers.delete(engineerKey(goal.engineer))
  }

  updateCosts(
    id: string,
    actor: string,
    costs: { spentCents: number; committedCents: number; expectedToFinishCents: number },
  ): { warning: string | null } {
    const goal = this.#goals.get(id)
    if (!goal || actor !== 'Phill McGurk') throw Error('Only Phill may update a known goal budget')
    if (![costs.spentCents, costs.committedCents, costs.expectedToFinishCents].every(positive))
      throw Error('Invalid cost values')
    const client = this.#clients.get(goal.clientId)!
    const others = [...this.#goals.values()].filter(
      (g) => g.clientId === goal.clientId && g.month === goal.month && g.id !== id,
    )
    const total =
      others.reduce((sum, g) => sum + g.spentCents + g.committedCents + g.expectedToFinishCents, 0) +
      costs.spentCents +
      costs.committedCents +
      costs.expectedToFinishCents
    const oldCommitments = goal.committedCents
    const newCommitments = costs.committedCents
    if (newCommitments > oldCommitments && total >= client.costCeilingCents!)
      throw Error('Cost ceiling reached; new commitment refused')
    if (costs.spentCents < goal.spentCents) throw Error('Recorded spend cannot decrease')
    goal.spentCents = costs.spentCents
    goal.committedCents = costs.committedCents
    goal.expectedToFinishCents = costs.expectedToFinishCents
    return {
      warning:
        total >= client.costCeilingCents! * 0.8
          ? 'Phill: monthly cost has reached 80% of the ceiling'
          : null,
    }
  }

  requestClientReview(id: string): void {
    const goal = this.#goals.get(id)
    if (!goal || goal.clientDecision?.decision === 'accept' || !goal.evidence.checkedLive)
      throw Error('Goal must be checked live before review')
    goal.awaitingClientReview = true
  }

  acceptGoal(
    id: string,
    input: { approver: string; decision: ClientVerdict; agreementVersion: string; evidence: string },
  ): void {
    const goal = this.#goals.get(id)
    const client = goal && this.#clients.get(goal.clientId)
    if (!goal || !client || !goal.awaitingClientReview) throw Error('No goal is awaiting client review')
    if (!client.authorisedApprovers.includes(input.approver)) throw Error('Approver is not authorised')
    if (input.agreementVersion !== client.agreementVersion || !text(input.evidence))
      throw Error('Agreement version or decision evidence does not match')
    const allowed = clientActions('awaiting_client_review', 'client')
    if (!allowed.includes(input.decision)) throw Error('Client decision is not available')
    if (VERDICT_RESULT[input.decision] === 'clarification_required') goal.list = 'disputedWork'
    else if (goal.list === 'disputedWork') goal.list = undefined
    goal.clientDecision = { ...copy(input), evidence: input.evidence.trim() }
    goal.decisions.push(copy(goal.clientDecision))
    goal.awaitingClientReview = false
  }

  snapshot(clientId: string, month: string) {
    const client = this.#clients.get(clientId)
    if (!client) throw Error('Unknown client')
    const goals = [...this.#goals.values()].filter((g) => g.clientId === clientId && g.month === month)
    const queues = Object.fromEntries(
      LISTS.map((list) => [
        list,
        goals
          .filter(
            (g) =>
              (!g.evidence.released || g.list === 'disputedWork') && (g.list ?? 'newRequests') === list,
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
