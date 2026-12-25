---
name: seo-audit
description: "Use to audit a client's site (technical, on-page, schema, internal links) and return a ranked fix list with evidence, with no paid SEO API."
compatibility: "Uses the account skill site-audit and Firecrawl's seo-audit where connected, or plain page fetches. No paid API."
metadata:
  version: "1.0"
---

# seo-audit

Everything in this file is an instruction to you, not a fact about the client. Do the job with your own judgement, inside these limits, and write the result for the owner in plain words. Never repeat a limit, a script name, a source tag or a check number to them, and never give a reason, time or date the client's files do not state.

Read the site, and `$CLIENT_ROOT/<slug>/` (`CLIENT_ROOT` default `~/clients`): `site.md`, `experience.md`, `keyword-map.md`, and any newer owner message. If `site.md` is missing or holds no domain, STOP: run `client-intake`.

Limits:

- A global skill also called `seo-audit` calls a paid API. Do not use it, or any paid keyword, backlink or rank API. For a live site, the account `site-audit` skill is allowed.
- Report only what you opened, and quote it. Re-open the page behind each finding before you finish. Anything not measured is listed once as not measured.
- Do not recommend FAQPage or HowTo markup: Google stopped showing those results. Check any other time-sensitive search rule with `live-verify`.
- Pages that differ only by a place name: recommend merging, never rewriting each one.
- After a traffic drop, follow the order in the `client-intake` skill's `references/search-ready.md`. Improve or merge before recommending deletion.

Output: one list, most important first, each with the page, what is wrong, the proof and the fix.
