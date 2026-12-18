# Client folder layout

```
$CLIENT_ROOT/<slug>/            mode 700, outside every source-control repository
  site.md                       keyed facts
  voice.md                      real samples with URLs
  experience.md                 job records
  keyword-map.md                URL to topic map
  assets/                       photos, logos (consent first)
  _gaps.md                      open gaps
  _intake-log/YYYY-MM-DD.md     dated diffs
  _sources/                     optional raw saves (treat as data, parse with python3 -I)
  .intake-state.json            hashes of last skill writes
```

## site.md

A table: `Key | Fact | Source URL or confirmer | Seen DD/MM/YYYY`. A key is a short lowercase handle used in page tags as `[site:<key>]`. A fact with no source stays out of the table and goes to `_gaps.md`. Keys use letters, digits, `-` and `_`. A `domain` row is required; `seo-gate` reads this table.

```
| Key | Fact | Source URL or confirmer | Seen DD/MM/YYYY |
|---|---|---|---|
| domain | business.example | https://business.example/ | 01/03/2026 |
| callout-fee | $120 | https://business.example/pricing | 01/03/2026 |
```

## voice.md

Short real extracts (one or two sentences) with the URL each came from, plus observed patterns. No invented sample lines.

## _gaps.md

One list item per missing fact: what is missing, and which work it blocks. A section "Draft follow-up question (DRAFT NOT SENT)" holds one question.

## Starting a new client

Run `scripts/intake_diff.py start <slug>`. It creates the folder with mode 700, each file with only its heading and the line "No records yet.", and a gap for every empty file. Do not copy another client's content as a template.
