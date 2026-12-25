---
type: engineering-requirements
spec: ./spec.md
spec_sha256: f67c293cbb733ef04f0e055cbac899f0a4e481087ca8763f2ba02ac45efd99e2
reviewer: bench
review_round: 1
seated: [boris, eng-failure, eng-observability, eng-test, eng-concurrency, eng-authz]
reviewed_at: 2026-12-25T14:30:00+10:00
status: PASS
categories:
  data_model:         {state: PRESCRIBED, ref: "#data-model", by: boris}
  invariants:         {state: PRESCRIBED, ref: "#invariants", by: eng-authz}
  failure_modes:      {state: PRESCRIBED, ref: "#failure-modes", by: eng-failure}
  interface_contract: {state: PRESCRIBED, ref: "#interface-contract", by: boris}
  concurrency:        {state: PRESCRIBED, ref: "#concurrency", by: eng-concurrency}
  migration:          {state: DEFERRED, reason: "No schema moves. Tasks already queued without a decision change behaviour on deploy, so this comes back before release, when a read-only production count of queued ordinary tasks is available.", by: boris}
  rollback:           {state: PRESCRIBED, ref: "#rollback", by: boris}
  observability:      {state: PRESCRIBED, ref: "#observability", by: eng-observability}
  budget:             {state: DEFERRED, reason: "One extra lookup per claim poll and per board load; this comes back when more than 20 tasks are held at once or a claim scan reaches 100 rows.", by: boris}
  test_oracle:        {state: PRESCRIBED, ref: "#test-oracle", by: eng-test}
notes:
  - "Round 1: six seats read an earlier draft of the spec. Their blocking findings were adopted into the spec sections 9, 10, 12, 13, 14 and 18; the seats have not re-read the amended text."
  - "The seats read files only and ran nothing. No statement here is test evidence."
---

# Engineering requirements: an unsaved approval can never start work

## Data model
By boris. The decision lives in `cc_tasks.metadata.approvalDecision` and is written in the same update as `status`. `cc_approvals.id` equals the decision id, so the existing primary key is what makes the row exactly-once. No column, index or policy changes.

## Invariants
By eng-authz.

- An ordinary task is claimable only with a well-formed `approve` decision for `queued` and a `cc_approvals` row with that id, same founder, task and decision, approver `founder`. Metadata alone is never enough.
- Founder scoping stays on every query and is compared again on the returned row, because the runner's service client is not restricted by row-level security.
- No approval row and no event is written for a transition that did not happen (UNI-2436).
- An `approve` copy is never saved for a held queued task unless the request is itself `approve`; otherwise a late reject would release the task it was meant to stop.
- `createTask` and `mergeTaskMetadata` refuse metadata that names `approvalDecision`.

Writers of `cc_tasks.metadata`, all read for this change:

| Writer | Keeps other keys | Compares `updated_at` |
|---|---|---|
| `intent-store.ts` | yes | yes |
| `idea-research-store.ts` | yes | yes |
| `idea-lifecycle-store.ts` | yes | yes |
| `mission-authority/continuation.ts` | yes | yes |
| `delivery-store.ts` | yes | yes |
| `idea-evidence-store.ts` | database function given the expected metadata | yes |
| `tasks.ts` `mergeTaskMetadata` | yes | no before this change, yes after |

## Failure modes
By eng-failure.

- Status write fails: nothing changed, the caller gets an error.
- Event or approval insert fails after the status write: the task is held, the caller is told to repeat the decision, and the repeat saves only what is missing.
- The save landed but the reply was lost: the repeat meets a duplicate key, reads the row back and succeeds.
- The approvals lookup fails during a claim: the claim throws. It never reports an empty queue.
- The task read fails: throws. Only PGRST116 means missing.

## Interface contract
By boris. `applyApproval` keeps `{ approval, task, conflict }`. `claimNextQueuedTask` still returns the task or null; held tasks are reported through an optional callback. The claim route adds `held` to its response only when tasks were held. The queue list adds `approvalState` to ordinary tasks. `recordApproval` is unchanged because `delivery-prepare.ts` uses it.

## Concurrency
By eng-concurrency.

- The approval write, the claim of an ordinary task and `mergeTaskMetadata` are each conditional on `updated_at`.
- Two equal decisions: one wins the write, the other re-reads, finds the same decision and returns it.
- Two different decisions: the loser re-reads, finds a status it was not told about and gets a conflict.
- A metadata edit during an approval causes a retry, not a false conflict, because the status is still the one the founder saw.
- Retries are capped at 3.

## Migration
Deferred, see the reason above. A task already queued with no decision is held, shown on the board and released by approving it again.

## Rollback
By boris. Reverting alone would release every held task, because the old claim looks at status only. Stop the runner; list held tasks; move each to `blocked`; revert and deploy; confirm none is `queued`; start the runner. Repeat before a second release of this change.

## Observability
By eng-observability. Held is reported separately from empty: the claim route returns the count, and one `approval_held` warning carries ids, count and reasons when the held set changes in that server process. The approve route logs the task id, the decision id and which copy failed. The warning says when the scan was full.

## Budget
Deferred, see the reason above. The claim reads up to 100 queued rows and makes one lookup for all of them.

## Test oracle
By eng-test. A stateful in-memory database double is the oracle. It changes `updated_at` on every update, applies every filter, enforces primary keys, returns copies and throws on anything it does not know. Every "not claimable" test has a control that is claimable. Races are forced with a pause hook that the test asserts has fired. Each guard is removed in a scratch copy and a named test must go red. The double does not prove row-level security, trigger timing or PostgREST behaviour.
