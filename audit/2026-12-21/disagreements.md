# Claude and Cursor disagreements, Unite-Group, 21/12/2026

Both lanes ran the runnable cells. Cursor used `cursor-agent --model grok-4.7-high` with
`.cursor/rules/full-journey-audit.mdc` and its own scripts, and did not see Claude's results in the
first round. Its reports are in `evidence/cursor/`: `findings.md` (blind, `10356afb`),
`challenge.md` (`0c9a84ed`) and `final.md` (`39f7e5171`).

No cell ever had a different PASS or FAIL from the two lanes. The disagreements were about whether
Claude's screenshots supported its PASS, and about defects outside the cells. Every row below is
also in `matrix.json` under `disagreements`.

| Round | Cells | Claude | Cursor | Recorded re-run | Who was right |
|---|---|---|---|---|---|
| 2 | J2 happy x3 | PASS (the confirmation was in the page) | the picture shows only the footer, no confirmation | The journeys now require the confirmation to be fully on screen. On the old build `/grow` and `/cards/order` failed at all three sizes, `/contact` at two and `/video/ten-clips` at one. All pass on `39f7e5171`. | Cursor. A person could not see that the form was sent. Ticket UNI-4191, fixed. |
| 2 | J3 invalid x3 | PASS | the picture shows program wording ("invalid message") | Wording changed to a plain sentence, and the journey now requires it; re-run on `39f7e5171`: PASS | Cursor. Ticket UNI-4188, this part fixed. |
| 2 | J5 owner happy x3 | PASS | the picture does not show "Saved." | The picture is now taken while "Saved." shows; re-run on `39f7e5171`: PASS | Cursor on the picture; the page was already right. |
| 2 | J6 unexpected x3 | FAIL | the picture shows the defect | none needed: both lanes FAIL | agree. Ticket UNI-4178, open. |
| 2 | outside the cells: `/cards/thanks` | not checked | the buyer is thanked for a 200 HTML page or an empty 201 | Fixed; `public-form-receipts.test.ts` now covers every public page | Cursor. Ticket UNI-4176, fixed. |
| 3 | J2 unexpected x3 | PASS | the question box in the picture is empty, so it does not show that typing is kept | The test had never typed a question. It now does, on all four forms, and requires the text to be kept: PASS (`evidence/claude/journeys.txt`) | Cursor. The test was too weak; the page was right. |
| 3 | J5 staff invalid x3 | PASS | the picture shows one of three outcomes | none: the other two are checks inside the same test (a 403 from the API and a 404 page), not pictures | both. One picture cannot show all three. |
| 3 | J6 and J7 unexpected x6 | FAIL | the pictures show the defect | none needed: both lanes FAIL | agree. Ticket UNI-4178, open. |

Lesson for the audit spec: "visible" to a test tool means present in the page, not on the screen.
A journey must also check that the answer is in view without scrolling.
