# keyword-map.md format

```
# <slug>: keyword map

Status line: what was mapped, from which sources, on what date (DD/MM/YYYY).

| URL | Primary query | Long-tail | AI-answer question | Volume | Decision |
|---|---|---|---|---|---|
```

- URL: an existing URL, or `NEW (allowed)` after the anti-scale test. Blocked topics never get a row.
- Volume: a number only with a named source and date, otherwise `UNVERIFIED`.
- Decision: `keep`, `upgrade`, `route to <URL>`, or `new page` (only when the test passed, with the job id that qualified it).

Leave out a column that would say the same thing in every row, and say it once above the table. One short list under the table names topics routed into existing pages and topics blocked, so nobody rebuilds them. Observed duplicates or overlapping URLs are listed as observations, not conclusions, until measured.
