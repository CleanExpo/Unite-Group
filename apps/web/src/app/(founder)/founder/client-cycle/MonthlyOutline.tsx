import { currentOutlines, sections, type PrivateCycle } from '@/lib/portal/cycle/outline'
import { assessEvidence } from '@/lib/portal/cycle/monthly-evidence'
import { brisbaneToday, formatPlainDate } from '@/lib/portal/proposals/format'
import styles from './outline.module.css'

type Props = {
  cycle: PrivateCycle
  revision: number
  submit: (form: FormData) => Promise<void>
  approvers: string[]
}

export function MonthlyOutline(props: Props) {
  const history = props.cycle.outlines ?? []
  const current = currentOutlines(props.cycle)
  const months = Array.from(current.keys()).sort().reverse()
  const active = history.at(-1)?.draft.plan.month
  return (
    <details className={styles.outline} open={!!active}>
      <summary>Plan a month and review its value</summary>
      <p>
        Private drafts only. Each new month starts blank. Saving does not approve work, change an
        existing goal or send anything.
      </p>
      {months.map((month) => (
        <details key={month} open={month === active}>
          <summary>{month} · Review the proposed result</summary>
          <OutlineEditor {...props} entry={current.get(month)} />
        </details>
      ))}
      <OutlineEditor {...props} />
      {history.length > 0 && (
        <details>
          <summary>Private revision history</summary>
          {history.map(({ draft: { plan }, observations, at }, i) => (
            <details key={i}>
              <summary>
                Version {i + 1} · {plan.month} · {plan.objective || 'Incomplete outline'} ·{' '}
                {observations.length} observations
              </summary>
              <p>
                Saved {new Date(at).toLocaleString('en-AU', { timeZone: 'Australia/Brisbane' })}{' '}
                AEST · Agreement {plan.agreementVersion}
              </p>
              <p>Included · {plan.inScope.join(' / ')}</p>
              <p>Excluded · {plan.outOfScope.join(' / ')}</p>
              <p>
                Required checks · {plan.checks.mustPass.join(' / ')} · {plan.checks.passMark}
              </p>
              {plan.needed.map((x, j) => (
                <p key={j}>
                  {x.owner} · {x.item} · {formatPlainDate(x.neededBy)}
                </p>
              ))}
              {plan.milestones.map((x, j) => (
                <p key={j}>
                  {plan.unite} · {x.name} · {formatPlainDate(x.date)}
                </p>
              ))}
              {observations.map((x, j) => (
                <p key={j}>
                  {formatPlainDate(x.date)} · {x.finding} · {x.source} · {x.reference}
                </p>
              ))}
            </details>
          ))}
        </details>
      )}
    </details>
  )
}

function OutlineEditor({
  revision,
  submit,
  approvers,
  entry,
  cycle,
}: Props & { entry?: NonNullable<PrivateCycle['outlines']>[number] }) {
  const fields = entry?.fields ?? {}
  const version = <input type="hidden" name="revision" value={revision} />
  const plan = entry?.draft.plan
  const evidence = entry?.observations.at(-1)
  return (
    <>
      {entry && plan && (
        <section>
          <h3>
            {plan.month} · {plan.objective || 'Result to confirm'}
          </h3>
          <p>{entry.draft.next}</p>
          {entry.draft.gaps.length > 1 && (
            <ul>
              {entry.draft.gaps.slice(1).map((g) => (
                <li key={g}>{g}</li>
              ))}
            </ul>
          )}
          {plan.needed.map((x) => (
            <p key={x.item}>
              {x.owner} · {x.item} · {formatPlainDate(x.neededBy)}
            </p>
          ))}
          {plan.milestones.map((x) => (
            <p key={x.name}>
              {plan.unite} · {x.name} · {formatPlainDate(x.date)}
            </p>
          ))}
          {entry.draft.revision && (
            <>
              <p>
                {plan.staffTester} checks {plan.checks.testSet} by {formatPlainDate(plan.verifyBy)}.{' '}
                {plan.checks.signOff.name} decides.
              </p>
              <h4>Evidence for review</h4>
              {plan.kind === 'measure' && (
                <p>
                  Starting result · {plan.baseline.measure} · {plan.baseline.method}
                </p>
              )}
              {evidence && (
                <p>
                  Observed · {evidence.finding} · {evidence.reference}
                </p>
              )}
              <p>{assessEvidence(entry.draft, evidence ?? null, brisbaneToday())}</p>
              <details>
                <summary>Record an observation</summary>
                <form action={submit}>
                  {version}
                  <input type="hidden" name="month" value={plan.month} />
                  <input type="hidden" name="plan" value={entry.draft.revision} />
                  <fieldset>
                    <legend>Check the evidence against {plan.proofSource}</legend>
                    {[
                      'date',
                      'source',
                      'reference',
                      'finding',
                      ...(plan.kind === 'measure' ? ['method'] : []),
                    ].map((key, i) => (
                      <label key={key}>
                        {
                          [
                            'Observation date',
                            'Source',
                            'Evidence reference',
                            'What happened',
                            'Measurement method',
                          ][i]
                        }
                        <input
                          name={key}
                          defaultValue={
                            key === 'source'
                              ? plan.proofSource
                              : key === 'method'
                                ? plan.baseline.method
                                : undefined
                          }
                          max={i ? undefined : brisbaneToday()}
                          type={i ? 'text' : 'date'}
                          maxLength={120}
                          required
                        />
                      </label>
                    ))}
                  </fieldset>
                  <button name="action" value="outline-evidence">
                    Save private evidence
                  </button>
                </form>
              </details>
            </>
          )}
        </section>
      )}
      <details open={entry ? !!entry.draft.gaps.length : !cycle.outlines?.length}>
        <summary>{entry ? 'Revise this month' : 'Start a month with a blank outline'}</summary>
        <form action={submit}>
          {version}
          <fieldset>
            <legend>Monthly proposal</legend>
            <label>
              Month
              <input
                type="month"
                name="month"
                readOnly={!!entry}
                required
                defaultValue={fields.month}
              />
            </label>
            <label>
              Result type
              <select name="kind" defaultValue={fields.kind}>
                <option value="measure">Measured change</option>
                <option value="decision">Research for a decision</option>
              </select>
            </label>
            <label>
              Authorised approver
              <select name="signOffName" defaultValue={fields.signOffName ?? ''}>
                <option value="">Choose a decision-maker</option>
                {approvers.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
          </fieldset>
          {sections.map(([title, rows]) => (
            <fieldset key={title}>
              <legend>{title}</legend>
              {rows.map(([name, label, type]) => (
                <label key={name}>
                  {label}
                  <input
                    type={type ?? 'text'}
                    maxLength={120}
                    name={name}
                    defaultValue={fields[name]}
                  />
                </label>
              ))}
            </fieldset>
          ))}
          <button name="action" value="outline-save">
            Save and check this outline
          </button>
        </form>
      </details>
    </>
  )
}
