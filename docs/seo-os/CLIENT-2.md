# Second client, same skills

19/12/2026. The chain was run for client 2 (`dr`) after the pilot (`ccw`).

## Commands: the only differences are paths inside the client folder

```diff
-C=$CLIENT_ROOT/ccw; PAGE=$C/pilot-uv-guide/draft.html; SITE=$C/_sources/articles-html-2026-12-19
+C=$CLIENT_ROOT/dr; PAGE=$C/pilot/draft.html; SITE=$C/_sources/site-html-2026-12-19
 intake_diff.py start <slug>
 intake_diff.py write <slug> site.md <proposed site.md>
 newest_verified.py $C/experience.md --limit 3
 gate.py --page $PAGE --site $SITE --client $C
```

## Results on the final scripts

| Step | Client 1 | Client 2 |
|---|---|---|
| First save into an empty client folder | saved | saved |
| Verified jobs listed | none on file | none on file |
| Page gate | 5 of 6 | 5 of 6 |
| Failing check | 2: no verified job | 2: no verified job, no named author |

Both pages are drafts and neither may be published. The gate stops them because no job has been verified for either client.

## SKILL.md edits

- **During the client 2 run: 0.** The working tree was clean before and after it.
- **After it: several, and none specific to client 2.** The run and the benchmark found faults, which were fixed for every client. The main one: the first save for any new client was refused, because the empty starter file counted as a human edit. During the original run that needed a manual merge. It is fixed, with a test that fails on the old script.

The scripts above were run again on the final versions. The written steps (audit, keyword map, page draft) were not redone for client 2 after the later wording edits.
