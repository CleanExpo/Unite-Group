# December 2026 video intake: websites and search

> **Status:** research record, 17/12/2026, for [UNI-4077](https://linear.app/unite-group/issue/UNI-4077/record-the-december-2026-website-and-seo-video-intake). Seven public videos, read as transcripts this session. This note does not change a price, a subscription, a hostname, or the model roster. It does not publish a ranking factor Google has not published.

Oldest open founder decision: **F2, 165 days** — “Click Connect Google in the CRM Integrations panel”, opened 06/07/2026. Age from `node scripts/founder-queue.mjs` on 17/12/2026. It blocks UNI-2329 and the founder half of UNI-2344.

What we are building is a site a person can trust at the first glance, on a stack we operate, measured with the free consoles Google and Bing already give us. The glass and the official inventory are the subject of UNI-4076. This note is the intake from the videos below: what we take, what we skip, and what we refuse.

## The seven videos

| Video | Who | Date | What it is |
| --- | --- | --- | --- |
| [Steal This Simple AI SEO Plan](https://www.youtube.com/watch?v=awp4EyVZr_o) | Ahrefs | 15/12/2026 | Twelve common AI-SEO tasks, sorted with Ahrefs’ own data and with Google’s docs. Four stay, three get rewritten, five are skipped. |
| [Leave WordPress](https://www.youtube.com/watch?v=c9vxmsXuhNI) | Convology | 14/12/2026 | A migration off WordPress onto Astro, GitHub, and Cloudflare. His claim is 80 client sites. The stack is his. The discipline is the part we can use. |
| [UI Design Is Solved](https://www.youtube.com/watch?v=9Wwi9zzH5kA) | Ras Mic | 14/12/2026 | Extract a reference site’s type, colour, spacing, and components, then iterate until the page is no longer a copy. |
| [Build a Design System](https://www.youtube.com/watch?v=dwvcgFAP6EE) | Mikey | 17/12/2026 | Write the visual rules once, then build every page from those rules so the model cannot invent a new button. |
| [Google's New Quality Rater Guidelines](https://www.youtube.com/watch?v=vm9oxWoc8CU) | Edward Sturm | 17/12/2026 | Commentary on the 10/12/2026 rater PDF, plus a demonstration of a mass content system we will not copy. |
| [How AI Decides Which Brand to Recommend](https://www.youtube.com/watch?v=KuqscRaIG8c) | Edward Sturm with Steve Toth | 15/12/2026 | Six 2027 tactics. Two are measurement. The rest are either anecdotes or properties we will not disguise. |
| [SEO vs GEO](https://www.youtube.com/watch?v=NC0_rDRDVC4) | Ryan Doser with Ryan Darani | 17/12/2026 | An argument that the work is still content, links, and a fast honest site, wrapped around tactics this practice refuses. |

Numbers in the Ahrefs video are Ahrefs’ measurements, not ours and not Google’s. One creator’s “80 sites” or “five times the impressions” is that creator’s report.

## What we take for the website

**The visual rules exist before the second page.** Mikey’s failure mode is the one we already see in generated sites: the homepage is fine, and the about page invents a new button. The fix is a design system the model is not allowed to restyle while it adds a route or a form. Change one token when one token is wrong. Do not regenerate the system to move a padding value.

**A reference is a start, and then we leave it.** Ras Mic’s loop is: collect pages we wish we had made, extract type, colour, radius, and spacing, build one page, comment on what is still a copy, update the system, then build the rest. Version one that still looks like the reference does not ship. The house visual rules still win: real photos and video, no code-drawn decoration, the approved type, the media budgets. Extracting Apple’s site and shipping Apple’s site is a copy, not a design system.

**A migration looks at the site the way a visitor does.** Convology’s useful sequence:

1. Read the sitemap. Copy the words as they are. Do not let the model fill a gap with a sentence the old page did not contain.
2. Download the images and keep which page they belong to. Screenshot the templates that actually differ. One screenshot covers thirty pages that share a layout.
3. Do not give the model a WordPress admin password. That path pulls the plugin code across with the words.
4. Start with the homepage. Keep the content. Raise the first viewport only as far as the glass rules allow.
5. Put webhook URLs and other secrets in the host’s secret store. They do not go in the repository.
6. Before launch, a person reads a table of old title, new title, old description, new description. Then a Lighthouse pass for speed and accessibility. Then one hostname, with the other hostname redirected.
7. The client can change words and photos. The client does not restyle the system. We either make the change for them, or we give them that limited editor. We do not hand over the repository and stay responsible for the design.

His framework is Astro on Cloudflare. The product in this repository is `apps/web`, Next.js. This note does not switch frameworks. It takes the sequence.

**A generated site still has to be HTML a crawler can read, with secrets unreadable.** The Doser interview describes builder defaults that ship a lot of JavaScript, and env files left where a crawler can fetch them. The case he cites is unnamed, so it stays his report. The rule does not need that case: the words of the page are in the HTML, the secret is not in the source, and a person checks both before the domain moves.

## What we take for search

Ahrefs’ plan, in their order, matches the official pages already collected for UNI-4076.

1. **The crawler can reach the page.** For Google’s AI Overviews and AI Mode, Ahrefs cites Google: the page has to be indexed and eligible to show with a snippet. Nothing extra. OpenAI’s search crawler (`OAI-SearchBot`) and OpenAI’s training crawler (`GPTBot`) are different switches. Ahrefs says a block of either can be an accident, and that Cloudflare’s default in July 2025 was to block AI crawlers. That default is their report. The action is ours: read `robots.txt` and the CDN, and write down each block as a choice.
2. **Read Search Console’s generative AI report.** Ahrefs says that report was on every site as of 31/08/2026, by page, country, and device, at no charge. It is the measurement. A prompt typed once after an edit is not.
3. **Answer the next question on the same URL.** Ahrefs’ March 2026 figure: 37.9% of URLs cited in AI Overviews also ranked in the top 10 for that query. Google’s own guide says the AI features use the core ranking systems, and that they run related searches. Cover those questions on the page that owns the topic. A separate URL per wording is the page farm Google calls scaled content abuse.
4. **Publish the facts only we have, on our own URL.** Ahrefs’ reading of 66.6 million logged-out ChatGPT responses: when a search was limited to one site, three in four of the most common targets were a brand’s own website, and in September “official” was the most common search word after “2026”. They also report that a detailed invented story beat an official FAQ on most of the tools they tried. That is why the facts have to be specific, sourced, and on the page, and why an invented story is not a tactic. Steve Toth’s anecdote belongs here and stays an anecdote: one enterprise About page received five times the AI-search impressions of that brand’s homepage. The About page carries the legal name, the place, the services, the prices in text, and the evidence of the work. A second file written only for a model is a duplicate of that page.
5. **Earn the mention.** Ahrefs’ study of 75,000 brands found that brands people mention more often are brands AI mentions more often, and that YouTube mentions had the strongest link of the things they measured. They call it a correlation. The rewrite of “seed Reddit with aged accounts” is: do work worth covering, and publish a real video of work we actually did. A synthetic listicle with a rented voice is not that video.
6. **Test one change on a few pages.** Ahrefs cites an April 2026 lab in which a generic GEO checklist, applied one tactic at a time to generated pages, did not beat the untouched pages on GPT-4o mini (untouched 13.34, best checklist item 12.21, the paper’s own per-page method 18.31). Other studies they mention found gains that differ by field. A 15-point checklist rolled across the site is the thing that failed their lab.
7. **Average it over weeks, per product.** Ahrefs tracked 43,000 keywords. Back-to-back AI Overviews for the same keyword shared 54.5% of cited URLs. A page cited more than once still appeared on about one day in three between its first and last citation. AI Overviews and AI Mode shared 13.7% of citations. Search Console is the free place to watch the average. Clicks in that report are not, by themselves, people. The Doser interview treats a large share of those clicks as bots. He does not publish the log line. We watch conversions beside the clicks, and we do not celebrate a click line we have not checked.

**Dates, claims, and queries with more than one requirement.** Google’s Search Quality Rater Guidelines PDF dated 10/12/2026 is 189 pages and replaces the 11/09/2025 PDF of 182 pages. Google told Search Engine Roundtable this is a minor update and that it makes no change to the rating guidance. The changelog adds clarifications: how to read a query, Needs Met for multi-part queries, and page-quality notes on outdated content and mildly misleading content. Old content can still rate high when it is clearly historical. Outdated medical advice presented as current may rate low. [Search Engine Roundtable, 10/12/2026](https://www.seroundtable.com/google-search-quality-raters-guidelines-updated-42734.html).

The video treats that PDF as a crackdown and quotes a line about fake dates. This session did not diff the PDF, so that sentence stays the video’s quotation. The working rule is older than the PDF and already matches the claims guardrail: move a published date when the page changed in substance. If nothing changed, leave the date, or show a last-reviewed date. A wrong opening hour, a discontinued product offered as current, and a bio that says “expert” with no evidence are the edits. Mild exaggeration on a service page is the same failure as a false price.

A multi-part query is one intent with several requirements. The video’s example is hiking boots that are waterproof, wide, and under a price. A page that drops one of those requirements has not answered the search. Write the requirements down and tick them on the page that should win.

Marie Haynes’ notes, as Sturm relays them, add two build choices. Where the searcher is trying to do the thing, build the thing they can use: a booking, a quote that uses real prices. An article about the booking is the weaker page, and a field of unused calculators is a page farm. Where a table or a short list answers faster than an essay, use the table. A diagram is a real image under the house media rules, not a decorative shape drawn in code.

**Pronoun queries in the free consoles.** Toth’s usable tactic is to read Search Console and Bing Webmaster Tools for commercial queries that contain “me”, “my”, or a place, and to treat them as later turns of a buying conversation. That is a content list. It is not a scraper, and it stops at the consoles. A signed-out Google check still stops at position 30.

## What we skip until the evidence changes

- `llms.txt` as a Google or AI-visibility lever. Ahrefs: of roughly 38,000 valid files on sites in their webmaster tools, 97% received no request for the file in a month. Google says Search ignores the file. A file for coding agents is a separate decision, and only if the customers are developers.
- Publishing more pages because a monthly count feels small. Ahrefs: across 75,000 brands, page count had almost no relationship with how often AI mentioned the brand.
- A target chunk length. Google says the systems find the passage. Clear sections are ordinary writing.
- A target word count. Ahrefs: on 174,048 pages already cited in AI Overviews, the correlation between length and citation position was 0.04. Google says there is no ideal length.
- Structured data added only to chase an AI citation. Ahrefs compared 1,885 pages that added schema with 4,000 similar pages that did not, and saw no major uplift on the platforms they watched. Keep the types that match the visible page and can earn a rich result.
- A dedicated page whose only reader is supposed to be a model.
- Agent protocols (markdown negotiation, WebMCP, an “agent ready” score) as an SEO project. They are not a lever in the Google guide this practice follows.
- One HAR capture as a rank. Toth uses it to see which queries a session fan-out fetched and which URLs it cited. A session is personalised. It can teach a person what a single query did. It is not a measurement product, and it is not a reason to record anyone else’s browser.

## What we refuse

The Doser interview and the close of the rater video describe a working set of tricks: reusing an exact-match domain, attaching a profile to someone else’s place, networks of sites passing links, canonical chains, list positions sold as editorial, a fictional person tied to a real person’s address, click manipulation, fake takedown notices, and traffic sent to push a page down. Darani also describes a weekend system that screenshots a site so the research looks human, generates hundreds of sites, and sends the outreach itself.

Those are not deliverables. They sit under the spam policies already named for this practice: expired-domain abuse, link spam, scaled content abuse, scraped content, and site reputation abuse. Seeding mentions through aged forum accounts is the same refusal. Ahrefs rewrote that task for the same reason. A test of a fictional brand stays off a client project. Burning a test site is still a site we would be asking Google to treat as spam.

The interview’s own warning is the one we keep: a builder who leaves tokens in the source gets them read, and a link network inside a product tends to rise for a few months and then fall. We will not rent that shape.

## Deliverables the next build can pick up

This note does not build them. A later session can take one line.

1. Design tokens exist before the second page of a client site, and a generated page that still matches its reference does not ship.
2. A migration checklist: sitemap, verbatim copy, images kept with their pages, no admin credential in the model, secrets outside the repository, a title table a person signs, Lighthouse, one hostname redirected to the other.
3. An About page with the legal name, the place, the services, prices in text, evidence of the work, and a last-reviewed date.
4. A service-page test: write the query as requirements and tick each one on the page.
5. A freshness rule in the editor: the published date moves only when the words changed in substance.
6. A claims pass on every service page: no “expert” without evidence, no mild exaggeration, no price the business cannot honour.
7. A weekly read of Search Console’s generative AI report and of Bing Webmaster Tools, with conversions beside clicks. Any signed-out Google check stops at position 30.
8. One real video of work the business did, when that work exists.
9. A written crawler choice: Googlebot allowed, `OAI-SearchBot` yes or no on purpose, `GPTBot` a separate yes or no.

## What this does not do

It does not migrate a site, install a design tool, open a console, or block a crawler. It does not quote Ahrefs’ percentages as our results. It does not treat the 10/12/2026 rater PDF as a new algorithm. Google called it a minor update.

Verified live 17/12/2026: the rater PDF dated 10/12/2026 is 189 pages, replaces the 11/09/2025 PDF, and Google described the update to Search Engine Roundtable as minor and as making no change to the rating guidance; the changelog adds multi-part query guidance and page-quality notes on outdated and mildly misleading content — [Search Engine Roundtable](https://www.seroundtable.com/google-search-quality-raters-guidelines-updated-42734.html). The seven video transcripts were fetched the same day from the URLs in the table above.

Grounded 17/12/2026: the product surface in this checkout is `apps/web`; the marketing skill is the method file this note points at; UNI-4076 is the glass and the official Google and Bing inventory, on its own branch — `apps/web`, `.claude/skills/marketing/SKILL.md`.

Waterline: research record. Not a live site, not a ranking change, and not a framework change.
