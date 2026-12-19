# SEO OS recon check

Checked 19/12/2026 (AEST) against `origin/main` at `e9d8ee5ae`, Slack and the live web.
Status values: CONFIRMED (seen directly), CHANGED (differs from the brief), UNVERIFIED (not established).

## Repository

| Fact in the brief | Status | Evidence |
|---|---|---|
| Six per-brand skills hold brand facts inside Skills | CONFIRMED | `.claude/skills/{restore,dr,nrpg,ccw,carsi,ato}/` on main |
| `marketing`, `live-verify`, `humanizer`, `keeper-gate`, `waterline` exist | CONFIRMED | `.claude/skills/` on main |
| Content engine files exist | CONFIRMED | `apps/web/src/lib/content/` on main |
| IndexNow and JSON-LD builders exist | CONFIRMED | `apps/web/src/lib/indexnow.ts`, `cards-jsonld.ts`, `pricing-jsonld.ts` |
| `client_knowledge` migration is archived only | CONFIRMED | Found only in archive and backup folders; no `.ts` file names `client_knowledge_items` |
| `geo-schema.ts` emits `FAQPage` | CONFIRMED | Fixed on branch `fix/geo-content-engine` |
| A bare year passes as evidence | CONFIRMED | Test fails on the old code with "year alone"; fixed on the same branch |
| Unsourced "April 2026 purge, about 45%" claim | CHANGED | Also present twice in `quality-gate.ts`, not only in `geo-checklist.ts`; removed from both |
| Schema types are otherwise valid | CHANGED | `geo-schema.ts` used `Organisation`, which is not a schema.org type; now `Organization` |

## Slack and connectors

| Fact in the brief | Status | Evidence |
|---|---|---|
| Slack intake does not exist; the pilot channel holds three invented requests | CONFIRMED | Read channel C0CSFMKHRF0 |
| Slack connector responds | CONFIRMED | Channel read returned messages |
| Firecrawl connector responds | CONFIRMED | Page scrape returned content |
| Google connectors respond | UNVERIFIED | The shared-drive list returned an empty object, which does not show access works. No Search Console or Business Profile connector was seen |

## Search rules

| Fact in the brief | Status | Evidence |
|---|---|---|
| FAQ rich results ended 7 May 2026 | CONFIRMED | developers.google.com/search/updates |
| Scaled content abuse applies however the content is made | CONFIRMED | developers.google.com/search/docs/essentials/spam-policies: "no matter how it's created" |
| Spam policies name AI Overviews and AI Mode | CHANGED | The page covers attempts to manipulate "generative AI responses in Google Search"; the text retrieved does not use the name AI Mode |
| Spam policies page was revised 28/08/2026 | UNVERIFIED | No revision date in the text retrieved |
| An August 2026 spam update ran | CONFIRMED | status.search.google.com: released 18/08/2026, complete 21/08/2026 (US Pacific dates) |
| That update hit programmatic and AI-padded sites | UNVERIFIED | Google's notice does not say which sites were affected |
| Business Profile posts use API v4 `localPosts`, with recurring posts | CONFIRMED | developers.google.com/my-business reference for `accounts.locations.localPosts` (`RECURRING` state) |
| Business Profile API needs a Basic API Access application | CONFIRMED | developers.google.com/my-business/content/prereqs. It also requires a verified profile active for 60+ days |
| There is no Business Profile sandbox | UNVERIFIED | Not checked |

## Tools

| Item | Status | Evidence |
|---|---|---|
| A global `seo-audit` skill also exists on this Mac | CHANGED | Not in the brief. It uses a paid data service and asks for credentials in chat, so this project's `seo-audit` does not call it |
| `skills-ref` validator is available | UNVERIFIED | Published on PyPI; not installed here, so `skills-ref validate` has not run |
