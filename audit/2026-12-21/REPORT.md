# Full journey audit: Unite-Group, local run (21/12/2026)

Skill: `full-journey-audit` (`~/.claude/skills/full-journey-audit`). Linear: UNI-4175 (parent UNI-4148).
Only `matrix.py` may say LIVE AND PROVEN; a local run never can.

## Step 0

| Item | Value |
|---|---|
| **Metric** | Matrix cells proven by both auditors, out of the cells required (`matrix.py`, `matrix.json`). |
| **Baseline** | 0 of 108 proven (21/12/2026, before this run). |
| **Target** | 108 of 108 proven on the deployed commit in production. This local run aims for every runnable cell passed by both auditors, and every other cell blocked by a named outside step. |
| **Gate 1** | The skill's self-tests, plus a control: the journeys must fail on the old pages. They did: 43 of 60 cells passed on main at `88bfba8b`. |
| **Budget** | One Claude lane and one Cursor lane (`grok-4.7-high`, included usage), local only, inside the 175-minute queue job. No real charges, emails or production data. |

## Builds on

PR #1521 (draft) maps 129 draft journey areas in `docs/journeys/`. This run walks the ones a customer,
card owner or portal client starts from a public page (`JOURNEYS.md`).

## Result

Both lanes walked commit `39f7e5171`. Claude used Playwright (`apps/web/e2e/journeys/`). Cursor used
`cursor-agent` with its own scripts: blind first, then two rounds of challenge (`disagreements.md`).

`python3 ~/.claude/skills/full-journey-audit/scripts/matrix.py audit/2026-12-21/matrix.json` (exit 1):

```
cells 108 | proven 60 | blocked 42 | problems 9
NOT LIVE: environment is 'local', not production
FAIL: J6-founder-desktop-unexpected: FAIL
FAIL: J6-founder-tablet-unexpected: FAIL
FAIL: J6-founder-phone-unexpected: FAIL
FAIL: J7-client-desktop-unexpected: FAIL
FAIL: J7-client-tablet-unexpected: FAIL
FAIL: J7-client-phone-unexpected: FAIL
OPEN DEFECT: UNI-4178: status 'open'
OPEN DEFECT: UNI-4188: status 'open'
NOT PROVEN
```

The 42 BLOCKED lines are left out here; they are in `matrix.json`.

- Passed by both lanes, locally: 60 of 108 cells.
- Failed by both lanes: 6. When sign-in cannot be reached, the founder page shows "Failed to fetch", and the client page says a sign-in link is on its way when none was sent (UNI-4178, sign-in code, Tier 1, not changed here).
- Blocked: 42 (list below).
- The database was a stand-in that keeps rows in memory. It is not the real schema or its access rules.

## Defects found in this run

| Ticket | Sev | What a person sees | Status |
|---|---|---|---|
| UNI-4176 | P2 | Public forms showed the server's own text, thanked the visitor for any success status, and let long text be cut off without a word. The paid buyer's details form did the same; Cursor found that one. | fixed (`6301fde93`..`39f7e5171`) |
| UNI-4177 | P2 | The card management page had no way back after an outage, hid the answer to Save on a phone, and ignored a new link pasted over an old one. | fixed (`10356afb7`, `0c9a84ed4`) |
| UNI-4191 | P2 | After sending a form, the confirmation was off screen and the visitor was left at the footer. Found from Cursor's challenge to Claude's screenshots. | fixed (`39f7e5171`) |
| UNI-4178 | P2 | Sign-in outage wording, above. | open |
| UNI-4188 | P2 | Follow-ups: a retry after a lost reply can store a second lead, some terse wording, gaps in the stand-in store. | open |

Kind table (repeated-finding rule):

| Kind | Instances | Design change |
|---|---|---|
| A success status read as a receipt | six enquiry forms, card management, card details form | One reader for `/api/leads` replies (`lead-reply.ts`); the other two APIs each have one check of the real receipt; `public-form-receipts.test.ts` fails if any public page decides from `.ok` |
| The answer is on the page but off screen | card management, eight public forms | One shared ref, `lib/ui/reveal.ts`; the same guard requires it on every public form's confirmation and refusal; the journeys require the answer to be fully in view |

## Blockers (local)

1. **Signed-in journeys and persistence (30 cells):** they need a migrated throwaway test database and its sign-in service. This headless session's permission layer refused that step.
2. **Stripe test keys** for the card payment journey, J8 (12 cells).
3. **Production re-run** of every cell after Phill merges and the deployment finishes.

Not covered at all: see "Not in this run" in `INVENTORY.md`.
