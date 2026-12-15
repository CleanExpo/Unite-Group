import { MonthlyOutline } from '@/app/(founder)/founder/client-cycle/MonthlyOutline'
import { recommend } from '@/lib/portal/cycle/recommend'
import {
  carry,
  project,
  latest,
  proposal,
  requestId,
  review,
  type Cycle,
  type Kind,
} from '@/lib/portal/cycle/cycle'
import styles from './cycle.module.css'

const money = (cents: number) =>
  new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD' }).format(cents / 100)
const labels = {
  oldDefects: 'Old defects',
  disputedWork: 'Disputed work',
  newRequests: 'New requests',
  awaitingRelease: 'Awaiting release',
}
const ladder = {
  built: 'Built',
  tested: 'Tested',
  staffApproved: 'Staff approved',
  released: 'Released',
  checkedLive: 'Checked live',
}

export function CycleScreen({
  cycle,
  revision,
  submit,
}: {
  cycle: Cycle
  revision: number
  submit: (data: FormData) => Promise<void>
}) {
  const snapshot = project(cycle)
  const { client, goals, queues, privateBudgetCents: b } = snapshot
  const { total, items, month, budget } = recommend(cycle, snapshot)
  const first = items[0]
  const pct = b.ceiling ? Math.floor((100 * total) / b.ceiling) : 100
  function controls(target: string, hash: string) {
    const last = latest(cycle, target)
    const current = last?.hash === hash ? last : null
    return (
      <div className={styles.actions}>
        {current && (
          <strong>
            {current.action === 'approve' ? 'Approved' : 'Clarification requested'} ·{' '}
            {new Date(current.at).toLocaleString('en-AU', {
              timeZone: 'Australia/Brisbane',
              dateStyle: 'medium',
              timeStyle: 'short',
            })}{' '}
            AEST
          </strong>
        )}
        {current?.action !== 'approve' && (
          <form action={submit}>
            <input type="hidden" name="revision" value={revision} />
            <input type="hidden" name="target" value={target} />
            <input type="hidden" name="hash" value={hash} />
            <button name="action" value="approve">
              Approve
            </button>
            {!current && (
              <button name="action" value="clarify">
                Ask for clarification
              </button>
            )}
          </form>
        )}
      </div>
    )
  }
  function pack(kind: Kind) {
    const run = cycle.runs.find((r) => r.kind === kind)
    const status = (
      <small role={run?.status === 'failed' || run?.status === 'missing' ? 'alert' : undefined}>
        Scheduled draft · {run?.status ?? 'No schedule'}
      </small>
    )
    let item
    try {
      item = review(cycle, kind, snapshot)
    } catch {
      return (
        <>
          {status}
          <p>Waiting for approved result sentences.</p>
        </>
      )
    }
    const { pack: p } = item
    return (
      <>
        {status}
        <h4>{kind === 'mid' ? 'Progress' : 'Goal results'}</h4>
        {p.lines.map((line, i) => (
          <p key={i}>{line}</p>
        ))}
        <h4>{kind === 'mid' ? 'Problems' : 'What held up the work'}</h4>
        {p.problems.length ? (
          p.problems.map((line, i) => <p key={i}>{line}</p>)
        ) : (
          <p>No recorded blockers.</p>
        )}
        {kind === 'mid' && (
          <>
            <h4>Proposed for next month</h4>
            {p.next.length ? (
              p.next.map((line, i) => <p key={i}>{line}</p>)
            ) : (
              <p>No further goals proposed.</p>
            )}
          </>
        )}
        {controls(item.target, item.hash)}
      </>
    )
  }
  return (
    <main className={styles.shell}>
      <header>
        <span>Unite-Group &nbsp; / &nbsp; Founder workspace</span>
        <b>Private pilot · Delivery off</b>
      </header>
      <h1>{client.legalEntity}</h1>
      <p>
        {new Date(cycle.month + '-01T00:00Z').toLocaleDateString('en-AU', {
          month: 'long',
          year: 'numeric',
          timeZone: 'Australia/Brisbane',
        })}{' '}
        · Agreement {client.agreementVersion} · Approvers {client.authorisedApprovers.join(', ')} ·
        Active engineering limit {client.engineeringCapacity}
      </p>
      <section className={styles.budget}>
        <div>
          <small>Monthly fee</small>
          <h2>{money(b.monthlyFee)}</h2>
        </div>
        <div>
          <small>Expected delivery cost</small>
          <h2>{money(total)}</h2>
        </div>
        <div>
          <small>Delivery budget</small>
          <h2>{money(b.ceiling)}</h2>
        </div>
        <div>
          <small>{total > b.ceiling ? 'Over budget' : 'Delivery budget left'}</small>
          <h2>{money(Math.abs(b.ceiling - total))}</h2>
        </div>
      </section>
      {budget !== 'within' && (
        <aside role="alert">
          {budget === 'stop' ? 'New commitments blocked' : 'Cost warning'} · {pct}% of this month’s
          budget · {money(b.spent)} spent + {money(b.committed)} committed + {money(b.expected)} to
          finish.{' '}
          {budget === 'stop'
            ? 'Review scope, timing or fees before taking on more work.'
            : 'Your prior approval is required for any extra commitment.'}
        </aside>
      )}
      <MonthlyOutline
        key={revision}
        cycle={cycle}
        revision={revision}
        submit={submit}
        approvers={client.authorisedApprovers}
      />
      <section className={styles.plan} aria-label="Private planning recommendation">
        <small>Founder recommendation · No automatic carry-forward</small>
        <h2>Plan for {month}</h2>
        {first ? (
          <>
            <h3>{first.title}</h3>
            <p>{first.result}</p>
            <p>{first.reason}</p>
            <p>
              <strong>Next action with {first.owner}</strong>
            </p>
            <p>Agreed check · {goals[first.index].acceptanceChecks.join(' / ')}</p>
            <p>
              {first.selected
                ? 'You selected this goal for the proposal. Client agreement is still required.'
                : 'No new work is authorised by this recommendation.'}
            </p>
            <a href={'#cycle-goal-' + first.index}>Review this goal</a>
            {items.length > 1 && (
              <details>
                <summary>Other priorities ({items.length - 1})</summary>
                {items.slice(1).map((item) => (
                  <p key={item.index}>
                    <a href={'#cycle-goal-' + item.index}>{item.result}</a> · {item.title} ·{' '}
                    {item.owner}
                  </p>
                ))}
              </details>
            )}
          </>
        ) : (
          <p>
            Agree on the business problem, a starting measure and who will verify the result before
            proposing work.
          </p>
        )}
      </section>
      <h2>Monthly goals</h2>
      {goals.map((g, i) => {
        const pending = cycle.pendingCost?.goal === g.id ? cycle.pendingCost : null
        const fields = (
          <>
            <input type="hidden" name="revision" value={revision} />
            <input type="hidden" name="goal" value={g.id} />
          </>
        )
        let proposed
        let option
        try {
          proposed = proposal(cycle, g, snapshot)
          option = carry(cycle, g, snapshot)
        } catch {
          proposed = null
        }
        return (
          <article id={'cycle-goal-' + i} key={g.id}>
            <small>
              Result sentence {i + 1} · {g.decisionMaker} decides · {g.staffTester} tests
            </small>
            <h3>{proposed?.text ?? 'Private wording needs revision before approval.'}</h3>
            <p>
              {Object.entries(ladder)
                .filter(([k]) => g.stages[k as keyof typeof ladder])
                .map(([, label]) => label)
                .join(' · ') || 'Awaiting build'}{' '}
              · {g.met ? 'Accepted' : 'Acceptance pending'}
            </p>
            <details open={!!pending}>
              <summary>Private delivery costs</summary>
              {total >= b.ceiling && (
                <p role="alert">No extra spending. Reduce scope, defer work or renegotiate.</p>
              )}
              {pending && (
                <form action={submit}>
                  {fields}
                  <input type="hidden" name="request" value={requestId(pending)} />
                  <p>
                    <strong>{g.result}</strong> · Goal {g.id}
                  </p>
                  <p>
                    Extra commitment {money(pending.extra)}. Monthly forecast after approval{' '}
                    {money(pending.total)}. The remaining estimate stays unchanged.
                  </p>
                  {pending.requestedRevision === revision &&
                  pending.eventCount === cycle.events.length &&
                  total < b.ceiling ? (
                    <button name="action" value="cost-confirm">
                      Approve extra {money(pending.extra)}
                    </button>
                  ) : (
                    <p>Details changed. Cancel this request and calculate it again.</p>
                  )}
                  <button name="action" value="cost-cancel">
                    Cancel request
                  </button>
                </form>
              )}
              {!cycle.pendingCost &&
                total + 1 < b.ceiling &&
                !queues.disputedWork.some((x) => x.id === g.id) && (
                  <form action={submit}>
                    {fields}
                    <label>
                      Extra commitment in AUD{' '}
                      <input
                        required
                        type="number"
                        step="0.01"
                        min="0.01"
                        max={((b.ceiling - total - 1) / 100).toFixed(2)}
                        name="amount"
                      />
                    </label>
                    <button name="action" value="cost-preview">
                      Review before committing
                    </button>
                  </form>
                )}
              <form action={submit}>
                {fields}
                <label>
                  Revised cost to finish this goal in AUD, excluding existing commitments{' '}
                  <input
                    type="number"
                    min="0"
                    max="9999999999.99"
                    step="0.01"
                    name="amount"
                    required
                  />
                </label>
                {cycle.pendingCost && (
                  <p>Saving a forecast cancels the pending request for this month.</p>
                )}
                <button name="action" value="cost-forecast">
                  Save forecast only
                </button>
              </form>
              {cycle.costLog
                ?.filter((x) => x.goal === g.id)
                .map((x, i) => (
                  <p key={i}>
                    {x.decision === 'forecast'
                      ? 'Cost to finish ' + money(x.remaining)
                      : 'Extra ' + money(x.extra) + ' ' + x.decision}{' '}
                    · {new Date(x.at).toLocaleString('en-AU', { timeZone: 'Australia/Brisbane' })}{' '}
                    AEST
                  </p>
                ))}
            </details>
            <details>
              <summary>Goal details</summary>
              <p>Checks · {g.acceptanceChecks.join(' / ')}</p>
              <p>Needed · {g.clientNeeds}</p>
              <p>Release · {g.releaseRoute}</p>
              <p>Excluded · {g.outOfScope.join(', ')}</p>
              <p>Estimate · {money(b.estimates[i].estimate)}</p>
            </details>
            {proposed && controls(proposed.target, proposed.hash)}
            {option && (
              <form action={submit} className={styles.actions}>
                <input type="hidden" name="target" value={option.target} />
                <input type="hidden" name="hash" value={option.hash} />
                <input type="hidden" name="revision" value={revision} />
                <button name="action" value={option.selected ? 'remove' : 'include'}>
                  {option.selected ? 'Remove from proposal' : 'Propose this goal for next month'}
                </button>
              </form>
            )}
          </article>
        )
      })}
      <h2>Work lists</h2>
      <section className={styles.grid}>
        {Object.entries(labels).map(([key, title]) => {
          const items = queues[key as keyof typeof queues]
          return (
            <article key={key}>
              <h4>
                {title} · {items.length}
              </h4>
              {items.map((item) => (
                <p key={item.id}>{item.businessResult}</p>
              ))}
            </article>
          )
        })}
      </section>
      <h2>Private review drafts</h2>
      <section className={styles.packs}>
        {(['mid', 'end'] as const).map((k) => (
          <article key={k}>
            <h3>{k === 'mid' ? 'Mid-month review' : 'Month-end report'}</h3>
            {pack(k)}
          </article>
        ))}
      </section>
      <p>Approval records your decision only. Client delivery stays off.</p>
    </main>
  )
}
