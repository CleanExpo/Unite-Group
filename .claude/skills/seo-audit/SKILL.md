---
name: seo-audit
description: "Use to audit a client's site (technical, on-page, schema, internal links) and return a ranked fix list with evidence, with no paid SEO API."
compatibility: "Uses the account skill site-audit and Firecrawl's seo-audit where connected, or plain page fetches. No paid API."
metadata:
  version: "1.0"
---

# seo-audit

Wraps existing auditors. It writes no crawler.

## Name clash: read this first

A global skill also called `seo-audit` exists and calls a paid DataForSEO API. **This skill does not.** Never call DataForSEO or any paid keyword, backlink or rank API from here. A check that needs paid data is marked NOT MEASURED. If the host resolves the name to the global skill, stop and follow this procedure by hand instead.

## Inputs

`CLIENT_ROOT` (default `~/clients`) and `<slug>`. Read `$CLIENT_ROOT/<slug>/site.md` for the domain, plus `keyword-map.md` and `experience.md`. If `site.md` is missing or holds no domain, STOP: run `client-intake`, write the gap to `_gaps.md`, and draft one question (DRAFT NOT SENT). Send nothing.

## Procedure

1. Technical and crawl: run the account `site-audit` skill on the domain. Add Firecrawl's `seo-audit` where connected and inside the plan; if neither is available, fetch pages directly and say the audit is partial.
2. On-page: titles, meta descriptions, headings, duplicate titles, thin or duplicated body text, missing alt text.
3. Schema: parse every JSON-LD block; list types, errors and mismatches with the page's real entities. Do not recommend FAQPage or HowTo markup as a visibility lever: Google no longer shows those rich results. Prefer LocalBusiness, Service, Article, Person (author), BreadcrumbList, ImageObject. See `references/checks.md`.
4. Internal links: orphan pages, broken links, links to URLs not in `keyword-map.md`.
5. Experience: does each page open with a verified job from `experience.md`? Is there a named author whose markup matches the visible byline? Record mismatches.
6. Rank each finding with `references/ranking.md`.

## Output

A table, one row per fix, ranked:

`Rank | Page URL | Finding | Evidence (what was fetched, what it showed, the date) | Fix | Effort | Needs from client`

Every row needs evidence you actually fetched. A finding with no evidence is dropped, not softened. State what was not checked and why. Any fix that needs a client fact goes to `_gaps.md`. Check time-sensitive search rules with `live-verify` before citing them.
