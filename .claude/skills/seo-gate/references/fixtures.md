# Fixtures

Every fixture uses one invented business (Quokka Drainage Demo). It is marked invented in each `client/site.md`. No real client appears anywhere.

| Case | Expect fail | What it plants |
|---|---|---|
| good | none | A page that meets all six checks |
| bad-1 | 1 | A city-swapped clone of a page already on the site |
| bad-2 | 2 | An invented job id (no record) as the only proof in the first 150 words |
| bad-3 | 3 | Two pages sharing a title |
| bad-4 | 4 | A second JSON-LD block with a trailing comma |
| bad-5 | 5 | A link to a URL that is neither a file nor in the keyword map |
| bad-6 | 6 | A statistic with no source tag |
| extra-unverified-evidence | 2 | The proof tag resolves to a record with `status: unverified` |

Each case holds `case.json` (`page`, `expect_fail`), `site/*.html` and `client/`. Each bad case fails only its own check.
