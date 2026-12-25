# SPM Spec — an unsaved approval can never start work (UNI-2436)

<!-- created 2026-12-25 by the approval-before-queue session -->
<!-- amended 2026-12-25: round 1 bench findings adopted (sections 1, 4, 5, 9, 10, 12, 13, 14, 15, 18) -->

## 1. Task
| Field | Detail |
|---|---|
| Request | Fix `applyApproval`: it moves a task to `queued` before the approval is saved, so a failed save leaves an ordinary task claimable with no approval on record. |
| Lane · tier | Full spec, bench T3 (S=2, approval code). Review tier 1. |
| Target outcome | A runner can claim an ordinary task only when the founder's approval for that approval cycle is saved. |

## 2. Current context
| Field | Detail |
|---|---|
| Branch · base | `worktree-approval-before-queue-3f6e0d` at `e50910bf9` (= `origin/main` at start) |
| Done preflight | `selftest` 9/9, `status` ABSENT, then the spec-work contract was locked |
| Ticket | UNI-2436 (Done) set the present order. Its 17/07/2026 comment says full atomic persistence across the three tables needs a founder-approved database function. No open ticket describes this fault. |

- `[VERIFIED]` `apps/web/src/lib/command-centre/approvals.ts` `applyApproval`: guarded status write, then `recordApproval`, then `appendTaskEvent`. A throw after the first write leaves the status changed.
- `[VERIFIED]` `runner-claim.ts` `claimNextQueuedTask`: only delivery missions are checked for an approval.
- `[VERIFIED]` `api/command-centre/sessions/route.ts`: `status === 'queued'` alone is treated as approved.
- `[VERIFIED]` `tasks.ts` `mergeTaskMetadata`: read, merge, unguarded write. A stale read can put back old metadata.
- `[VERIFIED]` `cc_approvals.id` is `UUID PRIMARY KEY DEFAULT gen_random_uuid()`, so the application may supply it. `cc_approvals` and `cc_task_events` allow insert and select only.
- `[VERIFIED]` `runner-claim.ts` `releaseClaimedTask` clears `claimed_at` for requeue, done and blocked, so `claimed_at` cannot show whether an old approval belongs to this cycle.
- `[UNCONFIRMED]` How many production tasks are queued with no saved decision. Not read: no production access in this task.

## 3. Problem and value
The founder's approval is the control that lets a machine start work. Today a single failed insert bypasses the record of it. Incremental cost: none.

## 4. Desired outcome
A failed approval save never leaves a task claimable; repeating the same decision finishes the save; nothing is recorded for a decision that did not happen. Must not happen: approved work stranded with no way to release it, or held work that looks like an empty queue.

## 5. Scope
In: `approvals.ts`, `tasks.ts` (`mergeTaskMetadata`, `createTask`), `runner-claim.ts` and the claim route response, the approve, sessions and queue-list routes, `QueueBoard.tsx`, tests.
Out: delivery missions, migrations, database functions, the software hand-off lane, `edit` notes, any production read or write.

## 6. Existing capability
Search terms: `applyApproval`, `recordApproval`, `cc_approvals`, `updated_at`, `deterministicTaskEventId`, `'queued'`.
| Capability | Location | Reuse |
|---|---|---|
| Compare-and-swap on status + `updated_at` | `delivery-store.ts` `saveDelivery`, `intent-store.ts` | pattern |
| Exactly-once event by derived key | `tasks.ts` `appendTaskEventOnce` | yes |
| Approval verified at claim, by id | `delivery-store.ts` `verifyDeliveryApproval` | pattern |

## 7. Specialist bench receipt
`T3 (F1 I1 N0 X2 S2)` seats: boris, eng-failure, eng-observability, eng-test, eng-concurrency, eng-authz. Round 1 findings and how each was met: `engineering.md`.

## 8. Judge challenge
Phill asked for this change by name, so "should we" is settled. Hard floors: no irreversible step, a written rollback sequence (section 9), authority is local work only.

## 9. Proposed solution
**The decision travels with the status.** `applyApproval` reads the task, then makes one guarded write that sets `status` and `metadata.approvalDecision` together, conditional on founder, id, status and `updated_at`. `approvalDecision` holds `{ id, decision, approver, note, boardVerdict, at, fromStatus, newStatus }`; `id` is a new UUID.

**The two records are copies of that decision, saved in this order:** the audit event (key derived from the decision id), then the `cc_approvals` row (primary key = the decision id, `at` written from the decision). The approval row is the last write, so once a task is claimable nothing is still missing. A duplicate-key error means the copy already exists; the row is read back and must match on id, founder, task, decision and approver. `at` is never compared.

**Order of checks in `applyApproval`, before anything is saved:**
1. Read the task. Only PGRST116 means missing; any other read error throws. A missing task or a delivery mission is a conflict.
2. If the task is already in the target status and carries the same decision, this is a retry or the loser of a tie: save any missing copies and return the original decision. The original note is kept.
3. If the status is not the one the caller read, or the move is not a legal approval move, conflict: nothing is saved.
4. If the task carries an earlier decision, save its copies before replacing it. If that decision is malformed or its row does not match, log its id and replace it. If the save fails for any other reason, stop.
5. Make the guarded write. Zero rows: start again from 1, at most 3 times, then conflict.

A task that is already `queued` with no decision (queued before this change) gets a new decision through steps 3 to 5 when the founder approves it again.

**Claim.** An ordinary task is claimable only when it carries a well-formed `approve` decision for `queued` and the `cc_approvals` row with that id exists for the same founder, task, decision and approver `founder`. The newest row is never enough, so a queued task with no decision is held until it is approved again. If the lookup fails the claim throws; it never reports an empty queue. The lookup is one query for all candidates. The claim update is also conditional on `updated_at`, so the row checked is the row claimed. Up to 100 queued rows are scanned and `candidateLimit` caps attempted claims, so held tasks do not use up the attempts. One approval covers the runner's own requeues, which are already capped at 3; any other route back to `queued` needs a new decision.

**Held is not empty.** The claim reports held tasks (id and reason: `no_decision`, `malformed`, `row_missing`, `row_mismatch`) separately from an empty queue, the claim route returns the count, and one `approval_held` warning is logged when the held set changes.

**Other reader.** The sessions route applies the same check to ordinary tasks, re-reads the task just before starting, and returns 409 with what to do.

**Metadata writers.** `mergeTaskMetadata` writes conditional on `updated_at`, re-reads and retries up to 3 times, then throws. It and `createTask` refuse metadata that names `approvalDecision`, through one shared check. The other `cc_tasks.metadata` writers already compare `updated_at`; the list is in `engineering.md`.

**Rollback.** Reverting the code alone is unsafe: the old claim looks at status only and would release every held task. Sequence: stop the runner; list every held task; move each to `blocked`; revert and deploy; confirm none is `queued`; start the runner. Do the same before releasing this change a second time, because old code can approve a task again without replacing its stored decision.

## 10. UX requirements
A row whose decision is not saved is marked "Approval not saved" (or "Decision not saved" for reject and defer) with one button that repeats the same decision. The button is needed because the board refreshes after a failed save and the original buttons are gone by then. If the check itself fails the row says "Approval status unknown", never approved. Start is not offered on a held row. When a save fails, the message says the decision took effect, that its record did not save, that a queued task cannot start, and to repeat the decision.

## 11. Technical requirements
No migration, no new environment name, no new dependency. One extra read per claim poll and per board load.

## 12. Security and privacy
Founder scoping stays on every query and is compared again on the returned row; the runner uses the service client, which row-level security does not restrict. Metadata alone cannot make a task claimable. "The runner writes no approvals" is a code convention, not a database guarantee.

## 13. Verification plan
Local only, made-up data, in-memory stateful database double; nothing connects to Supabase. The double changes `updated_at` on every update, applies every filter, returns 23505 and PGRST116, honours order and limit, returns copies and throws on anything unknown. It does not prove row-level security, real trigger timing or PostgREST behaviour. Tests are tagged `[regression]` (must fail on the old source by assertion) or `[preserved]` (pass on both). Each new guard is removed in a scratch copy and a named test must go red. Then type-check, lint, full suite, `next build --webpack` on Node 24.14.1.

## 14. Loop and stress testing
Insert fails for approve, reject, defer; event insert fails; claim in the gap; retry; retry after the save landed but the reply was lost; two approvals together; a late reject after an unsaved approve; approve during a metadata edit; stale metadata write after approval; earlier-cycle approve row; queued before the change; more than five held tasks ahead of an approved one; approvals lookup down; right id with the wrong founder, task, decision or approver; requeue after a claim (claimable again, no new row).

Bypass attempt (stale approval reuse): an old approve row from an earlier cycle plus a failed save in this cycle → must not be claimable.

## 15. Acceptance criteria
- [ ] AC-1 Every `[regression]` test fails by assertion on the source at `e50910bf9` and passes on the new code; every `[preserved]` test passes on both.
- [ ] AC-2 A failed approval save leaves the task unclaimable; a retry then makes that same task claimable with one approval row and one event.
- [ ] AC-3 Two approvals together leave one decision, one row, one event.
- [ ] AC-4 Delivery approval files are unchanged and their tests pass.
- [ ] AC-5 Type-check, lint, full suite and production build pass on Node 24.14.1.
- [ ] AC-6 No migration and no file from the software hand-off lane is in the change.
- [ ] AC-7 The sessions route refuses a held task and starts no session; the board marks a held task and offers the repeat button.

## 16. Goal command
Not used; one session carries this to a local commit.

## 17. Implementation sequence and crew
| Phase | Objective | Crew | State |
|---|---|---|---|
| 1 | Bench | six read-only seats | done, round 1 |
| 2 | Failing tests, fix, checks, commit | this session | idle |
| 3 | Independent review | non-Claude reviewer (Cursor) | idle |

## 18. Session-handoff seed
Named limits: every task already queued when this is released is held until approved again (count unknown; read it before release). The sessions route still has a small window between its last read and the insert; closing it needs a database function. An approved task behind more than 100 held ones is not reached; the log says when the scan is full.

## 19. Recommendation
Proceed to a local build. No founder decision is needed until release.

Grounded 25/12/2026: base commit is `e50910bf918418f403b843a0a023d140a0d7de83` — `git rev-parse HEAD` (exit 0)

`Waterline: Class 1 · Stage BUILD_AUTHORISED (rung 1/12 Design) · A — evidence: this spec`
