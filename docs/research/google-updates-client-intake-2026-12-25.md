# Google updates and client intake, December 2026

> **Status:** research record, 25/12/2026. One video, checked against Google's own pages and against published reports on sites that lost traffic. It changes the client intake. It does not change a price, a hostname or a live client site, and it does not publish a ranking factor Google has not published.

Oldest open founder decision: **F2, 172 days**: "Click Connect Google in the CRM Integrations panel", opened 06/07/2026. Age from `node scripts/founder-queue.mjs` on 25/12/2026. Without it we cannot read Search Console for the connected sites, so we cannot say which of them the updates touched.

The video is [Google Wiped Out Their Traffic](https://www.youtube.com/watch?v=0MhBZujMfbU), Edward Sturm, 24/12/2026. He sells an SEO course, so his method is also his product. His traffic figures are his or his guests' reports, not ours.

## What Google did

| Update | Dates | Google's description |
|---|---|---|
| November 2026 core | 10/11 to 24/11/2026 | broad core update |
| December 2026 core | preannounced 24/11, released 02/12, complete 18/12/2026 | relevance for complex searches; personalised results |
| December 2026 spam | 08/12 to 09/12/2026 | spam update |
| January 2027 core | preannounced 16/12/2026, **not released** | how content is evaluated, including freshness, for longer and more complex searches |

Source: [Search Status Dashboard, ranking history](https://status.search.google.com/products/rGHU1u87FJnkP6W2GwMi/history).

Google says to wait a full week after a core update completes, then compare with the week before it began ([core updates](https://developers.google.com/search/docs/appearance/core-updates)). For December that means 19 to 25/12 against the last week of November. Christmas sits in one and Black Friday in the other, so read the same weeks last year beside them. On 25/12/2026 it is too early to judge December.

## His claims, checked

| Claim | Google's position | What we do |
|---|---|---|
| Focus the site on one audience and need | Agrees: a site should have a primary purpose, and content should show first-hand knowledge ([helpful content](https://developers.google.com/search/docs/fundamentals/creating-helpful-content)) | Ask for the one main customer at intake |
| Mass AI pages sink a site | Agrees on the outcome, not the cause: many pages without added value is scaled content abuse, whoever or whatever wrote them ([spam policies](https://developers.google.com/search/docs/essentials/spam-policies)) | Ask about past bulk pages; a person checks every page |
| Bought links and directory blasts hurt | Agrees: link spam | Ask about past links |
| Do not swap the place name and call it a new page | Agrees: doorway abuse | `keyword-map` runs `anti_scale.py`, which needs a verified job for the area. It compares page text only when given `--draft`, so a person still checks for copies |
| Do not fake authors | Agrees: say who made it and how | `seo-gate` needs a visible author name that matches the schema. It cannot tell whether that person is real, so a person confirms the author |
| Start with about three pages for ready buyers, then grow | No number published | Adopted as a house rule, labelled as ours |
| Delete pages with no clicks for six months | **Disagrees:** deletion is a last resort, for content that cannot be saved | Improve, then merge, then delete |
| Branded searches protect a site | Not confirmed as a ranking factor | Good business, not a promise |
| Google detects AI text or watermarks and demotes it | Not confirmed | Not used |
| Add special files or markup for AI answers | Says it is not needed ([AI optimisation guide](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide)) | Not used |

## What happened to sites that were hit

- Marie Haynes reviewed more than 30 sites after November. Losers had commodity content, buried answers, templates at scale or stale facts. Winners were real practitioners with the answer up front. Service pages often rose while the same site's blog fell. [Search Engine Journal, 09/12/2026](https://searchenginejournal.com/november-core-update-hit-scaled-and-commodity-content-patterns-from-30-sites/600622)
- Consultants told PPC Land that template folders fell hardest while brand and product pages held. One web agency had about 10,000 near-identical city pages. [PPC Land, 28/11/2026](https://ppc.land/look-alike-pages-hit-hardest-in-googles-november-update-consultants-say/)
- Site owners' own reports, including a calculator site with more than 2,500 pages, are collected by [Search Engine Roundtable, 22/12/2026](https://www.seroundtable.com/google-search-holiday-update-hits-42813.html). These are self-reported.

These are patterns seen by analysts. None of them proves why one site fell.

## What changed in the intake

1. `/get-a-website` asks four optional questions: ideal customer, recent jobs, whether Google visits dropped, and past bulk pages, AI articles or paid links. The answers show on the founder's enquiry page.
2. `client-intake` has a search-ready list and an order of work after a drop: `.claude/skills/client-intake/references/search-ready.md`.
3. `keyword-map` starts a new site with about three pages, and refuses a page per wording and self-ranking lists. `seo-audit` improves or merges before it deletes.

## What this does not do

It does not audit a live site, open Search Console, or promise a recovery. The skill edits have not been benchmarked against the plain model (`docs/seo-os/BENCH.md` explains why that matters).

Verified live 25/12/2026: the January 2027 core update is preannounced and not released, and the December 2026 core update completed on 18/12/2026 (stored copy of the page dated 24/12/2026) — https://status.search.google.com/products/rGHU1u87FJnkP6W2GwMi/history
