# SEO skills against the plain model

19/12/2026. Three blind rounds. Builder: Claude Sonnet, the same model on both sides. Judge: Cursor, model `gpt-5.6-sol-high`, a different vendor. Scores are the judge's, unadjusted.

## Result

| Skill | Round 1, with / without | Round 2, with / without | Round 3, with / without | Round 3 result |
|---|---|---|---|---|
| client-intake | 35 / 33 | 34 / 38 | 48 / 46 | skill wins |
| seo-audit | 31 / 41 | 36 / 48 | 40 / 32 | skill wins |
| keyword-map | 34 / 38 | 33 / 36 | 39 / 38 | tie |
| page-builder | 16 / 36 | 29 / 36 | 44 / 36 | skill wins |
| gbp-posts | 22 / 44 | 44 / 36 | 35 / 37 | plain model wins |
| seo-gate | 33 / 40 | 27 / 48 | 44 / 39 | skill wins |
| **Skill wins** | **1 of 6** | **1 of 6** | **4 of 6** | target of 4 met in round 3 only |

Read this as: the first two versions of the skills made the work worse. The third version did better on one case, once. It is not proof that the skills win in general.

## Method

- Each round used a new invented business: a small website, a client folder, an owner's message and a faulty draft page. Cursor wrote the second and third cases. None is a real client.
- Both sides got the same brief and inputs. The only difference was being told to follow the skill, or to use no skill.
- The judge saw the two outputs as X and Y, in an order shuffled for each job.
- Five measures, 0 to 10 each: truth, correctness, completeness, usefulness, clarity. An invented fact caps truth at 3. A gap of 1 or less is a tie. The rubric was fixed before round 1 and not changed.
- Input folders were compared before and after each round, and the skills were fingerprinted and frozen during rounds 2 and 3.

## What changed between rounds

| | Round 1 | Round 2 | Round 3 |
|---|---|---|---|
| Skill text | first version | mostly added wording | three skills cut back to limits, scripts and formats; others edited |
| Sessions | one session did all six jobs on each side | same | one fresh session for each job on each side |
| Judge saw check logs | no | yes | yes |

Round 3 changed the text, the session layout and the case together, so the gain cannot be credited to the cut alone.

## Faults in this benchmark

- **Round 1 was unfair to two skills.** The judge was not shown the check logs, so it called real check runs invented. This affected seo-gate and keyword-map.
- **The first page-builder verdict in round 1 was lost** by the script that read the judge's reply. The job was judged again on the same outputs.
- **Rounds 1 and 2 were not six separate results.** One session did all six jobs, so one misreading spread across several.
- **Small numbers.** One run for each job on each side, and one judge. The round 3 margins for client-intake (2) and gbp-posts (2) are too small to rely on.

## What the losses taught

House rules leaked into work written for the owner, and the judge scored them as invented facts: a 40% uniqueness figure, time estimates, notes about check tools and API access. Adding more instructions did not stop it. Removing the text did.

## After round 3

The brief says a skill that does not beat the plain model gets trimmed. `gbp-posts` lost its publishing section, which the judge quoted as invented facts, and `keyword-map` lost a duplicated rule. **These two trims have not been benchmarked.** `seo-audit`, `page-builder` and the text of `seo-gate` are the versions that were scored. After an independent review, the scripts in `client-intake`, `seo-gate`, `keyword-map` and `gbp-posts` got stricter safety checks, and `client-intake` gained a clause and a sentence describing them.

No fourth round was run. Repeating rounds until the number looks right would not be evidence.
