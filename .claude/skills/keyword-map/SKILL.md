---
name: keyword-map
description: "Use to map a client's target queries to URLs and decide whether a topic gets a new page or is routed into an existing one, using the anti-scale test."
compatibility: "Needs python3 (standard library only) and the seo-gate skill beside it for the anti-scale script. Live SERP checks via Firecrawl or web search where connected. No paid API."
metadata:
  version: "1.0"
---

# keyword-map

Everything in this file is an instruction to you, not a fact about the client. Do the job with your own judgement, inside these limits, and write the result for the owner in plain words. Never repeat a limit, a script name, a source tag or a check number to them, and never give a reason, time or date the client's files do not state.

Maintains `$CLIENT_ROOT/<slug>/keyword-map.md` (`CLIENT_ROOT` default `~/clients`; table in `references/format.md`). Read the site's pages, `site.md`, `experience.md`, the current map and any newer owner message. If `site.md` is missing, STOP: run `client-intake`.

Limits:

- No new place, service or topic page unless `python3 scripts/anti_scale.py --experience <experience.md> --area "<area>"` exits 0: it needs a verified job there. Otherwise send the topic to the best existing page and say what proof would change that. Never make pages that differ only by a place name.
- A new site starts with about three pages for people ready to buy. Propose more only once those are indexed and answer the search.
- One page answers all the wordings of one need. No page per wording, no "what is" page off the main service, no "best" or "alternatives" list that ranks the client first.
- Search volume, difficulty and rankings are UNVERIFIED unless a named source gave them.
- Queries come from the client's pages, job records or dated search results, not invention.

Output: the decision first, then the map, then any fault on a mapped page that would stop it ranking.
