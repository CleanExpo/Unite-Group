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

- `status:` is `verified` or `unverified` (any other value counts as unverified). Only `verified` records satisfy a tag, and only with a source, an area and a date that is today or earlier.
- `source:` where the proof lives (job sheet, photo set, invoice number).
- `date:` DD/MM/YYYY.
- `area:` suburb or town.
- Free text may follow. Ids use letters, digits, `.`, `_`, `-`. An id used twice, or a field given twice in one record, makes the whole file unreadable.
- Set `verified` only after someone has checked the source. Intake writes `unverified` by default.

## site.md

The table that `client-intake` writes. `client-intake/references/layout.md` owns the format.

- A row with no fact, no source or no real DD/MM/YYYY date is ignored, so a tag pointing at it fails.
- A key used twice makes the whole file unreadable. Replace the old row.
- A `domain` row is required: absolute links on that host (with or without `www.`) count as internal.
- Any other key can be cited as `[site:<key>]`. Keys use letters, digits, `-` and `_`.

## keyword-map.md

A Markdown table or list of planned and live URLs. Only the first cell of a table row, or the start of a list item, counts as a known page (a path or a full URL on the client's domain; another domain is ignored). A file that lists no URL at all fails. An address mentioned in a sentence does not count.

```
| URL | Primary keyword | Status |
|---|---|---|
| /services/example | example keyword | planned |
```
