---
name: keyword-map
description: "Use to map a client's target queries to URLs and decide whether a topic gets a new page or is routed into an existing one, using the anti-scale test."
compatibility: "Needs python3 (standard library only) for the anti-scale script. Live SERP checks via Firecrawl or web search where connected. No paid API."
metadata:
  version: "1.0"
---

# keyword-map

Produces and maintains `$CLIENT_ROOT/<slug>/keyword-map.md` (`CLIENT_ROOT` default `~/clients`).

## Inputs and stops

Read `site.md`, `experience.md` and the current `keyword-map.md`. If the folder or `site.md` is missing, STOP: run `client-intake`, write the gap to `_gaps.md`, draft one question (DRAFT NOT SENT), send nothing. Search volumes, difficulty and rankings are UNVERIFIED unless a named measurement source gave them: write the word UNVERIFIED, never an estimate.

## Procedure

1. List the client's existing URLs (from the audit or sitemap) and the topic each covers. One row per URL.
2. Gather candidate queries in three groups: primary (what a buyer searches), long-tail (specific situations), and AI-answer (the question an assistant would be asked). Take them from the client's own pages, `experience.md`, and live SERP observation with the date. Do not invent queries.
3. For each query, choose the best existing URL. A query with no good home is a candidate for a new URL: apply the anti-scale test below.
4. Write the map (format in `references/format.md`). Mark every number as measured with its source, or UNVERIFIED.

## Anti-scale test (no new URL without it)

A new location, service or topic page is allowed only if both hold:

1. `experience.md` has at least one record with `status: verified` whose `area:` matches that page's area or topic.
2. At least 40% of the planned body text is unique against the site's other pages (5-word shingles).

Run `python3 scripts/anti_scale.py --experience <experience.md> --area "<area>" --draft <draft.txt> --site <dir of existing page text>`. Exit 0 = allowed, 1 = route to an existing page, 2 = bad input (treat as not allowed). With no draft yet, run it with only the experience check; the 40% test is repeated by `seo-gate` on the real page.

If the test fails, do not build the page. Route the topic into the best existing URL and say which. Never create city-swapped or templated page sets, however many places the client serves.

## Output

The updated `keyword-map.md`, a list of topics routed to existing pages, and a list of topics blocked pending a verified job (each also in `_gaps.md`).
