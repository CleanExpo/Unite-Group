# Client file formats read by the gate

All three files live in the client folder (outside version control). The gate fails if any is missing.

## experience.md

One record per job. A record starts with a level-2 heading holding the id.

```
## job-0001
status: verified
source: job sheet 0001
date: 10/03/2026
area: Exampleville
```

- `status:` is `verified` or `unverified` (any other value counts as unverified). Only `verified` records satisfy a tag.
- `source:` where the proof lives (job sheet, photo set, invoice number).
- `date:` DD/MM/YYYY.
- `area:` suburb or town.
- Free text may follow. Ids use letters, digits, `.`, `_`, `-`.
- Set `verified` only after someone has checked the source. Intake writes `unverified` by default.

## site.md

The table that `client-intake` writes. `client-intake/references/layout.md` owns the format.

- A row with no fact, no source or no real DD/MM/YYYY date is ignored, so a tag pointing at it fails.
- A `domain` row is required: absolute links on that host (with or without `www.`) count as internal.
- Any other key can be cited as `[site:<key>]`. Keys use letters, digits, `-` and `_`.

## keyword-map.md

A Markdown table or list of planned and live URLs. Every token that starts with `/` (or a full URL on the client's domain) counts as a known path, so an internal link to a planned page resolves.

```
| URL | Primary keyword | Status |
|---|---|---|
| /services/example | example keyword | planned |
```
