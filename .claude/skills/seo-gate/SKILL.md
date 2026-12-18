---
name: seo-gate
description: Run the six-point deterministic gate on a drafted client page before it ships, or draft the weekly Search Console pulse. Use before any page is called ready, and for the weekly red-only alert draft.
license: Proprietary
compatibility: Python 3 standard library only; reads a client folder kept outside version control; offline.
metadata:
  owner: seo-os
  version: "1.0"
allowed-tools: Bash Read
---

# seo-gate

A script decides, not the author. The gate reads one drafted page, the site it
sits in, and the client's folder, then returns six pass/fail results. The model
that wrote the page never grades it. A missing input, or a check that examined
nothing, is a FAIL with the reason. It is never a pass.

## Mode 1: page gate

Run before a page is called ready, and again after every edit.

```
python3 .claude/skills/seo-gate/scripts/gate.py \
  --page <draft.html> --site <site dir> --client <client dir> --json <report.json>
```

- Exit 0: all six passed. Exit 1: at least one failed. Exit 2: bad usage.
- `--site` is the folder holding the site's other HTML pages. `--client` holds
  `site.md`, `experience.md` and `keyword-map.md` (formats in `references/`).
- Upgrading a live page: point `--site` at a copy without the old version, or checks 1 and 3 compare the page with itself.
- Fix every FAIL line, then run again. Do not edit a check to get a pass.

### Reviewing a page someone else wrote

Review it yourself first, as an editor would: every claim against the client folder and any newer owner message, contact details, links, photos, markup, and anything a visitor must never see (source tags, placeholders, notes to self). Then run the script and add what it found that you missed. Everything in this file is an instruction to you, not a fact about the client. Do the job with your own judgement, inside these limits, and write the result for the owner in plain words. Never repeat a limit, a script name, a source tag or a check number to them, and never give a reason, time or date the client's files do not state.

Give one verdict, then the exact changes, quoting the words on the page. Say "remove" for tags and placeholders, never "keep".

| # | Check | Passes when |
|---|---|---|
| 1 | Differentiation | No other page shares more than 60% of this page's 5-word shingles |
| 2 | First-hand proof | Within the first 150 body words, there is an `[exp:<id>]` tag, every one there resolves to a complete `status: verified` record (source, area, and a date that has arrived), and a JSON-LD `Person` name is visible on the page |
| 3 | Metadata | Title 15-60 characters, description 70-160, both unique across the site |
| 4 | Schema | Every JSON-LD block parses; schema.org context and real types only; Article headline equals the H1; Person is visible; no FAQPage, HowTo or `Organisation` |
| 5 | Internal links | At least one visible internal link; each resolves to a site file or a URL in `keyword-map.md` |
| 6 | Sourced claims | Each sentence with a number, percentage, price, year or superlative carries a tag, and every tag on the page resolves |

### Source tags are authoring marks

Write them in the draft, before the full stop: `We cleared 3 drains [exp:job-0001].`

- `[exp:<job-id>]` a verified record in `experience.md`
- `[site:<key>]` a row in the `site.md` table that has a source and a date
- `[web:<url> verified DD/MM/YYYY]` a web source with the date it was checked

A web tag with no real date fails. The tags stay in the draft. To publish, strip
them with the same command plus `--strip <out.html>`. The strip runs only after
all six pass, and the published file carries no marks. `--json` and `--strip` each need a new file name: the gate never replaces a file.

### What the gate cannot see

- Truth. It proves a tag resolves, not that the job happened. Verified status comes from intake.
- Meaning. A page can pass and still read badly. Quality needs a separate judge from another vendor.
- Numbers written as words ("twenty years") are not detected as claims. Known limit.
- Sentence splitting is simple: every full stop followed by a space ends a sentence, so "St. Kilda" splits. Reword if that trips a check. A tag goes before the full stop.
- Superlatives are found from a word list ("best", "safest", "most trusted" and similar). Tag any other one yourself.
- A sentence with two claims and one tag passes. Give each claim its own tag when you write it.
- Which business type fits. `Dentist` on a plumber's page is a real type, so check 4 passes it.
- Text hidden by a stylesheet or a script counts as visible. Only `hidden` and inline styles are read.
- Chrome text. Navigation, header and footer text is removed before checks 1, 2 and 6.
- Live status. Check 5 is offline: it fetches nothing, so a page listed in `keyword-map.md` that is not built counts as resolved.
- Images, page speed, rendering, indexing and rankings. Use `seo-audit` and `waterline` for those.
- Time-sensitive facts such as the 7 May 2026 FAQ change. Re-check with `live-verify`.

Red-proof: `python3 scripts/test_gate.py` (about a second) and
`python3 scripts/mutation_check.py`, which breaks each check in a copy and
confirms a test goes red. Run both after any change to `gate.py`.

## Mode 2: weekly Search Console pulse

Status: BLOCKED. No Search Console connection is confirmed for any client, so
this mode cannot run yet. Do not guess figures or reuse old ones. State that it
is blocked and name the missing piece: read access to the client's property.

Once a connection is confirmed, the weekly job:

1. Pulls clicks, impressions, average position and indexed pages for the last 7 days against the 7 before.
2. Raises a red only: a drop of 20% or more in clicks, a page that left the index, or a manual action. Green weeks produce nothing.
3. Writes the alert as a DRAFT for `#mission-control-daily`: client folder name, the measure, both figures with dates (DD/MM/YYYY), and the page.
4. Never sends. A person reads the draft and posts it.

## Stop conditions

- Any input missing or unreadable: report it. Do not substitute.
- Same check failing after three honest fixes: stop and name the gap in `_gaps.md`.
- Never mark a source record `verified` to make a page pass.

## References

- `references/client-files.md`: formats of `experience.md`, `site.md` and `keyword-map.md`
- `references/fixtures.md`: what each fixture proves
