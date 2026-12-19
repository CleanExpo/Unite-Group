# Signed-out Google Search past result 30

> **Status:** research record, 17/12/2026, for [UNI-4065](https://linear.app/unite-group/issue/UNI-4065/record-the-signed-out-google-search-wall-past-result-30). This note changes no product, subscription, or hostname. The operating limit is in the rank-tracker agent: do not read signed-out Google results past position 30, and do not treat a vendor rank of 31–100 as a live movement after 16/12/2026.


Oldest open founder decision: **F2, 164 days** — “Click Connect Google in the CRM Integrations panel”, opened 06/07/2026. It blocks UNI-2329 and the founder half of UNI-2344.

Source video: [Google Just Broke The Entire SEO Industry Overnight](https://www.youtube.com/watch?v=ESYUKlZw0C0) (Income Stream Surfers, 8:06). The useful claims are the live incognito test, the Semrush and DataForSEO statements, and the Gemini grounding price. The motive (“Google is herding everyone onto Grounding”) and “Google Ads API is completely free” are the creator’s inference, not a Google announcement. The channel is selling a Skool course in the same video.

## What is known

Signed-out Google Search still returns about the first 30 results. A request for page 4, or for a window that starts at result 22, is replaced by a page headed “Sign in to continue” / “Sign in to verify you’re a human and see more results.” There is no results list on that page.

- DataForSEO dates the change from **16/12/2026 00:00 UTC**, and says Google has **not** announced scope or duration. Its Google Organic and Google Web Mode SERP APIs now cap at 30 results / 3 pages, stop retrying past page 3 from 02:23 UTC, and do not charge for pages they do not return. [DataForSEO update](https://dataforseo.com/update/google-serp-results-limited-to-3-pages)
- Keyword.com and AccuRanker first saw it about **00:25 UTC on 16/12/2026**. Keyword.com then hit the wall on **16 of 16** page-4 checks (US, UK, Germany; desktop and mobile). `start=20` still returned results 21–30; `start=21` hit the wall. One of eight desktop page-3 checks hit a CAPTCHA. Customers also sent Portuguese and French screenshots. Keyword.com does not claim this is worldwide or every search type. [Search Engine Journal, 17/12/2026](https://www.searchenginejournal.com/google-rank-trackers-hit-a-sign-in-wall-after-30-results/601921/)
- AccuRanker: daily top 30 stays fresh; ranks 31–100 are copied from the last full 10-page fetch and age each day. AccuSERP charges only for pages returned. [AccuRanker, 16/12/2026](https://www.accuranker.com/blog/google-sign-in-wall-page-4/)
- Semrush, on X: paid Position Tracking still collects the top 100. Organic Research and Domain Analytics updates were **paused for 16/12**, still showing **15/12**. Semrush pointed people at Google Search Console for their own site. That pause was “for today”; this brief does not have a later Semrush post saying it resumed.
- Barry Schwartz reproduced the wall and published the vendor quotes. [Search Engine Roundtable, 16/12/2026](https://www.seroundtable.com/google-search-login-30-results-42783.html)
- This sits on top of two earlier access cuts, not a new ranking formula: Google removed `&num=100` in September 2025 (tools then paged), tested a similar sign-in after a few pages in August 2026, and showed it on a first search in November 2026. On 17/11/2026, Google VP Rajan Patel wrote that he did not believe the prompt was meant for page 1, “but we may be testing something here.” That reply is about the November test, not a confirmation of the 16/12 wall. [Search Engine Roundtable, 17/11/2026](https://www.seroundtable.com/google-sign-in-protections-after-first-search-42557.html)

A rank that vanishes below 30 in a signed-out report is **out of the measured range**. It is not evidence the URL was deindexed. During a live core update, a report that mixes a fresh top 30 with a frozen 31–100 will look like movement that may not have happened.

```mermaid
flowchart TD
  signedOut[SignedOutSearch] --> page1to3[Results1to30]
  page1to3 --> deeper[Page4orStart21]
  deeper --> wall[SignInToContinue]
  gemini[GeminiWithGoogleSearchTool] --> queries[ModelChoosesQueries]
  queries --> bill[EachUniqueNonEmptyQuery]
  bill --> answer[CitedGroundedAnswer]
```

## Same-day ranking news, separate from the wall

Google’s own Search Status Dashboard, not the video:

- **December 2026 core update** was preannounced 24/11/2026 and released **02/12/2026**. On 16/12 Google said the rollout can take up to three weeks and was still active. It covers all locations and languages, including longer questions and personalization. [Incident](https://status.search.google.com/incidents/AXrqxXXdtSjj3672ux7X) and [@googlesearchc](https://x.com/googlesearchc): “On December 2 we released the December 2026 core update. We expect this will be complete in 1–2 weeks from now.”
- **January 2027 core update** was preannounced on 16/12/2026, aimed at freshness and longer questions. Not yet rolling.
- **December 2026 spam update** finished 09/12/2026, per @googlesearchc. Semrush says Google has not said which spam systems it targeted.
- @googlesearchc’s recent posts do **not** mention the sign-in wall. Google has no developer-doc page for it.

## X discussions

Full-archive search on X (`search_posts_all`, and `get_news` by id) failed: the token lacks `developer.billing.write`. Like and repost counts, and status IDs, were not available. The list below is what public timelines and X’s news index showed on 17/12/2026, not a ranked-by-engagement top 20. Profiles: [x.com/semrush](https://x.com/semrush), [x.com/dataforseo](https://x.com/dataforseo), [x.com/rustybrick](https://x.com/rustybrick), [x.com/sejournal](https://x.com/sejournal), [x.com/googlesearchc](https://x.com/googlesearchc), [x.com/lilyraynyc](https://x.com/lilyraynyc).

About the wall:

1. @semrush, about 11 hours before this read: the full Position Tracking vs paused Organic Research / Domain Analytics note, and “this affects every SEO tool that reads Google results.”
2. @dataforseo, about 12 hours: “Starting today, Google doesn't show results past page 3 unless you sign in,” with the 30-result cap and no charge for unreturned pages.
3. @rustybrick, about 8 hours: “Google Search is now forcing users to login after page 3,” linking the Roundtable piece.
4. @sejournal, about 3 hours: “Google Rank Trackers Hit A Sign-In Wall After 30 Results.”
5. X news cluster, updated 17/12/2026 04:47 UTC: [Google Limits Deep Search Results to Signed-In Users](https://x.com/i/trending/2133188889175323080). The summary mixes the wall with the December core update and a January 2027 update; those are separate events.

Checked and not a post about this wall: @ahrefs (product posts only; no wall post in the recent timeline), @AccuRanker (no recent X post; the statement is the blog), @brodieseo (no wall post in the recent timeline; he flagged the November test).

Same 48-hour Google Search thread, not the wall. Included so they are not mistaken for discussion of the login page:

6. @googlesearchc, about 12 hours: December core update released 02/12, expected complete in 1–2 weeks.
7. @rustybrick, several posts about 9–12 hours: Google disclosed the 02/12 start only on 16/12.
8. @rustybrick, about 6 hours: January 2027 core update preannounced, freshness and long questions.
9. @sejournal, about 5 hours: January core update while December is still rolling.
10. @sejournal, about 12 hours: December core update started 02/12.
11. @lilyraynyc, about 5 hours: “Seriously,” under the January preannounce.
12. @lilyraynyc, about 10–11 hours: December core update explains two weeks of swings; Tripadvisor international visibility.
13. @lilyraynyc, 15/12: incognito users hitting a login and refreshing can mint extra queries. Written the day before the wall was widely reported; treat as adjacent, not as a description of the 16/12 page-4 page.
14. @lilyraynyc, 16/12: in 64 “best software” AI Overview queries, self-promoting listicles fell from 37% of cited URLs in June 2026 to 2% in December; vendor pages rose from 12% to 45%. DataForSEO US data. A quality change, not the wall.
15. @rajanpatel, about 23 hours, replying to @lilyraynyc and @dataforseo: “Yes, lots of changes over the course of the year to improve here” — AI Overview quality, not pagination.
16. @rustybrick, about 16 hours: that Patel reply, fewer self-promoting vendor listicles.
17. @glenngabe, about 15 hours, boosted by @rustybrick and @lilyraynyc: algorithmic deindexing of whole sites. Different incident.
18. @semrush, 15/12: December spam update completed in just over 28 hours, 08–09/12; Google has not named the systems.
19. @sejournal, about 13 hours: AI Overviews linked product pages ahead of lists in those 64 searches.
20. @lilyraynyc, 15/12: llms.txt brand instructions did not lift recommendations across six models in her test, including Gemini 3.8 Flash at 33% either way. Adjacent AI-search behaviour, not the wall.

## Google’s own developer docs

These pages do not describe the sign-in wall. They are the docs that govern the two products the video points at: Search ranking, and the paid way to ask Google for web results.

- [A guide to Google Search ranking systems](https://developers.google.com/search/docs/ranking/ranking-systems-guide), last updated **01/12/2026**. Ranking is an ensemble at page level. Named live systems include BERT, RankBrain, neural matching, passage ranking, link analysis and PageRank, freshness, spam detection including SpamBrain, original content, site diversity, reviews, and deduplication. MUM is not used for general ranking. Helpful content, Panda, Penguin, and Hummingbird are retired into the core systems. Nothing on this page is a pagination or sign-in rule.
- [Search Status Dashboard](https://status.search.google.com/): December core update still active as of the 16/12 08:35 PST update; January 2027 core update listed active as a preannounce from 16/12 10:00 PST. No incident for the sign-in wall.
- [Grounding with Google Search, Gemini Developer API](https://ai.google.dev/gemini-api/docs/google-search) and the [AI Studio copy](https://aistudio.google.com/docs/google-search). The model searches, reads, synthesizes, and returns text with inline URL citations plus `google_search_call` / `google_search_result` steps.
- [Vertex / Gemini platform grounding](https://docs.cloud.google.com/gemini/platform/models/tools/grounding/grounding-with-google-search), indexed 16/12/2026. Public web data only. Publishers who disallow `Google-Extended` in robots.txt are not used for this grounding. Up to 2,000 `excludeDomains` per request. Search tools cannot be combined with function calling or RAG retrieval in one `generateContent` request. Display Search Suggestions when the response includes them. Vertex default quota: 1,000,000 grounding prompts per day.
- [Gemini Developer API pricing](https://ai.google.dev/gemini-api/docs/pricing) (page says last updated **30/10/2026**) and the [AI Studio pricing page](https://aistudio.google.com/docs/pricing). The video’s price matches these pages. See below.
- [Google Ads API quotas](https://developers.google.com/google-ads/api/docs/best-practices/quotas), updated **02/12/2026**, and [access levels](https://developers.google.com/google-ads/api/docs/api-policy/access-levels), updated **14/12/2026**.

## What Gemini’s docs actually say

This is the published contract, not a live Gemini completion. A model call was not made. Without the search tool, a Gemini model would not reliably know a Search UI change from yesterday. With the tool, it would be doing the same web retrieval this brief did, and the docs still do not mention the wall.

Pricing, Gemini 3 and newer, paid tier:

- **5,000 free search requests per month**, shared across all Gemini 3 and newer models, then **US$14 per 1,000 search requests**.
- Billing is **per unique non-empty query the model runs**, not per user prompt. Two queries inside one API call are two charges. Empty queries are ignored.
- On Gemini 3 and newer, **uncited intermediate queries count**. The queries listed in `google_search_call` or `groundingMetadata.webSearchQueries` are not the bill. The video’s “my bill spiked because it ran about a hundred searches” matches this rule.
- Gemini 2.5 and older are billed **per grounded prompt**, not per query. After a free allowance, the published rate is **US$35 per 1,000 grounded prompts**. Dynamic retrieval charges only when the response contains at least one web grounding-support URL. Token charges always apply.
- Developer API default cap for Gemini 3 and newer: **1,500 requests per day per project**, reset midnight Pacific. Vertex is the high-volume path at 1,000,000 per day.
- Free tier: Google Search grounding is **not available on Pro**. Flash and Flash-Lite share **500 requests per day** free. The 5,000-per-month figure is the paid-tier allowance.

The one-line system prompt in the video (“only do 2 to 3 searches”) is an operator cap. Google does not enforce it. It can cut a runaway bill. It can also stop the model before it has the answer. Research on when to retrieve is below; a fixed integer is not that research.

Grounding is not a SERP API. It returns a cited answer, not positions 1–100, not rank history, and not keyword volume.

## Google Ads API is not a free SERP replacement

Keyword Planner returns ideas and volume, not ranked URLs.

- `KeywordPlanIdeaService.GenerateKeywordIdeas`, `GenerateKeywordHistoricalMetrics`, and `GenerateKeywordForecastMetrics` are limited to **1 request per second per customer ID**.
- Explorer access **cannot** call Keyword Planner. That needs Basic or Standard. Explorer is 2,880 production operations per day and returns `DEVELOPER_TOKEN_NOT_APPROVED` on these methods. Developer tokens were sunset on 09/09/2026; access is now per Google Cloud project.
- “No per-query dollar price” is not the same as “completely free,” and it does not restore ranks 31–100.

## Research-backed algorithms that actually apply

Google does not publish the ranking function. These are the primary sources for the mechanisms this episode touches.

Ranking and why depth past 30 is a thin slice of demand:

- **PageRank** (Brin and Page, 1998). Google still names link analysis and PageRank as a core system, and says the implementation has changed substantially. [Ranking systems guide](https://developers.google.com/search/docs/ranking/ranking-systems-guide).
- **RankBrain** (deployed 2015) maps words to concepts. **BERT** (Search, 2019; Devlin et al., 2018) handles word combinations and intent. Google says BERT is one system in an ensemble, used for both retrieval and ranking, and is critical on almost every English query. [How AI powers Search](https://blog.google/products-and-platforms/products/search/how-ai-powers-great-search-results/).
- **Neural matching** and **passage ranking** are the other AI systems Google names for matching concepts and sections of a page. MUM is a specific-application model, not general ranking.
- **Cascade position bias** (Craswell, Zoeter, Taylor, WSDM 2008). On a large click log, a parameter-free cascade — people scan from the top and stop at a good result — explained early-rank clicks better than random-click or simple examination models, and fit poorly lower down. Most of the click evidence lives in the ranks the wall still shows. [Paper](https://www.researchgate.net/publication/200110550_An_experimental_comparison_of_click_position-bias_models). Ranks 31–100 still matter for tracking, not because they hold most clicks.
- **SpamBrain** is Google’s named spam classifier. The wall is an access control. Google has not tied it to SpamBrain in any doc found here.

How a grounded model searches, which is the bill:

- **RAG** (Lewis et al., 2020, [arXiv:2005.11401](https://arxiv.org/abs/2005.11401)). A generator conditions on a retrieved non-parametric index instead of weights alone, and can cite what it used. Gemini’s `google_search` tool is this pattern with Google’s index as the retriever. The 2020 paper used a Wikipedia dense index, not Google.
- **ReAct** (Yao et al., 2022, [arXiv:2210.03629](https://arxiv.org/abs/2210.03629)). The model interleaves thoughts with tool calls. That loop is why one prompt can become many billed queries.
- **FLARE** (Jiang et al., EMNLP 2023, [arXiv:2305.06983](https://arxiv.org/abs/2305.06983)). Retrieve when the next sentence looks uncertain, not on a fixed schedule. Their instruction-only variant was less reliable than confidence-triggered retrieval on black-box models.
- **Self-RAG** (Asai et al., 2023, [arXiv:2310.11511](https://arxiv.org/abs/2310.11511)). A trained model emits a retrieve-or-not token, then critiques relevance and support. Factual tasks should retrieve more often; open-ended tasks should retrieve less. A blanket “2 or 3 searches” is the opposite of that result: it ignores whether the question needs evidence.

## Where the video is right, and where it overreaches

Right, and matched to a primary or vendor source:

- Signed-out page 4 shows a human-check sign-in. The opening line “past the fourth page” is the loose version; the wall is **on** page 4, so results stop after page 3.
- Semrush paused Organic Research and Domain Analytics for the day. DataForSEO capped at 30.
- Gemini 3 grounding: 5,000 free searches a month, then US$14 per 1,000, counted per unique query the model runs, including queries it does not show you.

Overreach:

- “This does not affect Google’s tools, so the point is to sell Grounding.” Semrush’s sentence was about tools that **read the public SERP**. Search Console, the Ads API, and Grounding are different products. Google has not said the wall exists to sell Grounding. DataForSEO says there has been no official communication.
- “You don’t need any other tool.” Grounding does not return a rank table. Ads Keyword Planner does not return one either, and Explorer projects cannot call it.
- The 2-to-3 search sentence is a budget control that worked for one product (Harbor). It is not a Google limit and it is not what the retrieval papers recommend.

## Semrush: do not delete it on 25/12/2026

No public Semrush or Adobe page says the product, the SEO toolkit, or customer subscriptions stop on 25/12/2026. Checked 17/12/2026.

- Adobe closed the acquisition on **28/04/2026**. Semrush’s customer FAQ, last updated that day, says there are **no immediate changes** to features, access, support, or billing, and that operations continue. “At this time” is not a sunset date. [FAQ](https://www.semrush.com/news/455963-faq-for-customers-adobe-acquires-semrush/)
- What did stop is the **Agency Growth Kit**, knowledge-base page updated about **09/12/2026**. Client Portal, CRM, and Lead Finder are discontinued. Existing reports stay in the Reporting toolkit. Agency Partners is a separate **US$90/month** add-on. No 25/12 removal date is on that page. [Agency Growth Kit](https://www.semrush.com/knowledge-base/pl/articles/18184145-agency-growth-kit-sunsetting)
- Cancelling a toolkit is not deleting the account. Cancellation takes effect at the **end of the committed term**. The confirmation email link expires in **24 hours**; if it is not clicked, billing continues. Account deletion is a separate support request and, once confirmed, is permanent within **30 days**. Website Monitoring data has a **30-day** grace, then only the oldest free-plan project is kept. [Cancel](https://www.semrush.com/kb/252-canceling-your-account), [refund policy, 20/08/2025](https://www.semrush.com/company/legal/refund-policy/)

If 25/12 is a date in your own Subscription Info, that is your renewal or a cancellation you already filed. This session cannot see that screen. Open Subscription Info and read **Recurring: Active** or **Recurring: Inactive**. Inactive means renewal is already off and access runs to the end of the paid term.

Do not cancel because of the page-4 wall. On 16/12 Semrush said paid Position Tracking was still collecting the top 100, and that Organic Research and Domain Analytics were paused for that day only. That claim is theirs, not re-tested here. The wall does break signed-out scrapers of positions 31–100. A Position Tracking figure below 30 therefore has unverified freshness: label it "freshness unverified", never as stale and never as a live movement, until Semrush or a fresh fetch confirms it. An Organic Research or Domain Analytics figure from 16/12 may still be the 15/12 snapshot.

What Semrush still does that Google does not give you:

- Competitor ranks, keyword databases, and backlinks.
- Their own multi-engine AI visibility studies (Google vs ChatGPT vs others). That is Semrush research, not a Google measurement.

What you can drop Semrush for, if that was the only job:

- Your own site’s Google clicks, impressions, and CTR in AI Overviews and AI Mode. That is now a first-party Search Console report, with API access from 09/12/2026. It has **no query string and no average position**.

Cancel only after you export the projects you still want and you have decided those competitor and backlink jobs are not worth the invoice. Deleting the account is the wrong button for “stop paying.”

## Skills and agents to use

Load these from this repo. They are the method. They are not a rank tracker.

- [`marketing`](../../.claude/skills/marketing/SKILL.md) first. It is the house method for conversion, AI-search visibility (AEO/GEO), and programmatic SEO. It already says Google’s AI features run on core ranking, and that writing a separate “for AI” corpus risks scaled-content abuse. Its Princeton GEO percentages are marked **[UNCONFIRMED]** in the skill. Do not quote them.
- One brand skill beside it when the output is copy or a claim: `restore`, `dr`, `nrpg`, `ccw`, `carsi`, or `ato`. Marketing never writes the brand voice. No brand was named in this request, so none of those is selected yet.
- `live-verify` before any price, model id, quota, or “latest doc” line.
- `humanizer` when the words will be published.
- `waterline` before calling any of this shipped or live.

Do not stand up an agent whose job is to read Google past result 30 while signed out. That is the path the wall just closed, and Google’s spam policies already treat automated queries as abuse.

Use agents in this order:

1. **Search Console, your own property.** Generative AI performance report, Insights query groups, and impression share. API: `searchAnalytics.query` with `"scope": "generativeAi"`. This is the measurement agent for Google Search and Google’s AI Search.
2. **A content agent bound to `marketing` plus the brand skill.** Non-commodity pages, accurate dates, headings that match how people ask. Not a page per fan-out query. Google says that pattern can be scaled content abuse.
3. **Gemini grounding only as a research tool with a query cap.** It answers questions from Google’s index. It does not report your rankings. Budget it (the video’s 2–3 search line is a cap, not a ranking tactic). Developer API default is 1,500 grounded requests a day after the monthly allowance.
4. **Semrush or DataForSEO connectors only if you are still paying them.** Semrush posted a Claude MCP on 14/12. DataForSEO is in the Claude directory. Those agents read the vendor’s database. They do not replace the Google docs below, and their ranks past 30 may be frozen.
5. **Commerce agents only if you sell through Google.** Merchant Center feeds, Business Agent, and Universal Commerce Protocol. Ignore these for a site that does not transact on Google.

`llms.txt` is optional for non-Google engines. Google’s guide of 02/12/2026 says Google Search ignores it: it neither helps nor hurts Google rankings. The marketing skill’s “consider an llms.txt” line is for other systems, and it must not be treated as a Google ranking lever.

## Developer docs for Google Search, AI Search, and GEO

Google’s position, in its own guide last updated **02/12/2026**: AEO and GEO are names other people use. For Google, optimising for generative AI search **is SEO**. There is no separate GEO markup, no required chunk size, and no special schema for AI Overviews.

Canon, newest first:

- [Optimizing for generative AI features](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide) — last updated **02/12/2026**. RAG and query fan-out are how AI Overviews and AI Mode work. Eligibility: indexed, snippet-eligible, and not excluded by the Search generative AI control. Non-commodity content outranks every hack in the guide. Do not build a page per fan-out query. `llms.txt`, chunking, AI-only rewrites, inauthentic mentions, and special schema are explicitly unnecessary for Google.
- [Search Console API: generative AI and platform properties](https://developers.google.com/search/blog/2026/12/search-console-api-ai-platforms) — **09/12/2026**. `scope: generativeAi` returns clicks, impressions, and CTR for AI Overviews and AI Mode. History from **18/05/2026**. Types: `web`, `webMultimodal`, `discover`. Dimensions: page, country, device, date. **No query, no average position.** Do not add these clicks on top of the default report; they are already inside `scope: overall`.
- [Search Analytics query reference](https://developers.google.com/webmaster-tools/v1/searchanalytics/query) — `scope` field, indexed **09/12/2026**.
- [Attribution and factuality](https://developers.google.com/search/docs/fundamentals/gen-ai-attribution-factuality) — indexed **10/12/2026**. Supporting links come from the Search index, then fan-out, then corroboration. YMYL and thin breaking news can suppress an AI answer entirely.
- [Generative AI controls](https://developers.google.com/search/docs/fundamentals/gen-ai-controls) — indexed **24/11/2026**. Three independent switches: Search Console “Search generative AI” control (AI Overviews and AI Mode only; not a ranking signal for the rest of Search); `Google-Extended` in robots.txt (training and **non-Search** grounding, including Gemini app grounding; **not** a Search ranking signal and **not** the switch for AI Overviews); `nosnippet` / `max-snippet` / `data-nosnippet` (can also stop a passage being a direct input to AI Overviews and AI Mode); `noindex` removes the page from Search including those features.
- [Google-Extended](https://developers.google.com/crawling/docs/google-extended) — indexed **24/11/2026**. Not a separate crawler. Disallowing it does not remove you from Google Search. Other sites can still cause your name to be mentioned.
- [Ranking systems guide](https://developers.google.com/search/docs/ranking/ranking-systems-guide) — last updated **01/12/2026**. The ensemble AI Overviews retrieve from. See the earlier section.
- [Helpful, people-first content](https://developers.google.com/search/docs/fundamentals/creating-helpful-content) — indexed **05/10/2026**.
- [Search updates log](https://developers.google.com/search/updates) — December 2026 entries record the AI optimization guide absorbing the old “AI features and your website” page, the new reporting tips, and the UK referrer note.
- [Introducing generative AI performance reports](https://developers.google.com/search/blog/2026/06/gen-ai-performance-reports) — **03/06/2026**, the report the December API exposed.
- [Guide announcement](https://developers.google.com/search/blog/2026/05/a-new-resource-for-optimizing) — **15/05/2026**.

Local and commerce, only if that is the business:

- Google Business Profile and Merchant Center feeds are named in the 02/12 guide as the way products and local facts get into AI answers.
- [Universal Commerce Protocol, Merchant Center](https://developers.google.com/merchant/ucp/guides/overview/merchant-center) — indexed **11/12/2026**. Checkout eligibility is opt-in via `native_commerce(checkout_eligibility)`. Cart transfer is opt-out. Profile at `/.well-known/ucp`.
- Business Agent is a Search chat with the merchant, named in the same guide. The agent-friendly website page is linked from that guide; this session did not extract a stable URL for it beyond the guide itself.
- WebMCP (page tools for browser agents) is a [codelab](https://codelabs.developers.google.com/codelabs/enhancing-ecommerce-web-ai?hl=en), not a Search ranking requirement.

Gemini API docs from the first half of this brief still stand for **using** Google as a retrieval tool. They are not docs for **being found**:

- [Grounding with Google Search](https://ai.google.dev/gemini-api/docs/google-search)
- [Pricing](https://ai.google.dev/gemini-api/docs/pricing) — page stamp **30/10/2026**; the US$14 / 5,000-request figures match the AI Studio pricing page fetched the same day.
- [Vertex grounding](https://docs.cloud.google.com/gemini/platform/models/tools/grounding/grounding-with-google-search)

There is no Google developer doc called GEO. For Google, follow the 02/12 guide. For ChatGPT, Perplexity, Claude, and Copilot, Google does not publish the rules; use `marketing` section 2, re-check each engine’s current crawler token before editing robots.txt, and do not expect `llms.txt` to move Google.

Practical order, same for all three labels:

1. Indexed, snippet-allowed, not opted out of Search generative AI.
2. One non-commodity page per real subject. No fan-out page farm.
3. Prices, facts, and dates in text. Author and “updated” visible.
4. Read Search Console generative AI clicks and impression share before buying another GEO tool.
5. Keep Semrush only for competitor, backlink, and non-Google work you still open.

## What this brief does not establish

- Whether the wall is permanent, global, or present on every search type, image search, or Maps.
- Whether signed-in users are capped.
- Whether Semrush’s 16/12 pause is still in force on 17/12.
- Engagement order of the X posts. Reconnect X with `developer.billing.write` if a true top-20-by-likes list is required.
- A live Gemini answer. The “known knowns” above are the docs, fetched this session.

Verified live 17/12/2026: Semrush’s Adobe FAQ (28/04/2026) and cancellation docs contain no 25/12/2026 shutdown; Agency Growth Kit is already discontinued with no Christmas date; Google’s AI optimization guide (updated 02/12/2026) says GEO/AEO for Google is SEO and that Google Search ignores llms.txt; Search Console API `scope: generativeAi` shipped 09/12/2026 — [Adobe FAQ](https://www.semrush.com/news/455963-faq-for-customers-adobe-acquires-semrush/), [cancel](https://www.semrush.com/kb/252-canceling-your-account), [AI guide](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide), [API post](https://developers.google.com/search/blog/2026/12/search-console-api-ai-platforms).

Grounded 17/12/2026: the 25/12 date is not in Semrush’s public notices, so it can only be this account’s own renewal or an already-filed cancellation; Google’s measurement for your own AI Search clicks is Search Console, not Semrush and not Gemini grounding — sources above.

Waterline: research note only. No subscription was changed. No product change, no rung past “reported.”

## AI website practice, 17/12/2026

The job is a small practice that sells client websites and beats template platforms by measurement and agentic follow-up, with the engine in `apps/web`, the commercial surface in Synthex, and every real event witnessed into the Nexus. The locked product decision is already written. It is not re-opened here. [AI Websites spec, 10/07/2026](../../docs/superpowers/specs/2026-07-10-ai-websites-design.md).

What that spec already decided:

- Native build. Do not resell GoHighLevel.
- Engine in `apps/web`. Synthex is the go-to-market surface.
- First site is `unite-group.in`, on a narrow public prefix, because the app is otherwise founder-gated.
- The site is the foot in the door (free or about $100/month hosting). Recurring revenue is the ladder behind it: the agent, lead capture, drip, then SEO and local facts.
- Acquisition wedge: a Google Business Profile URL becomes copy from the customer’s own words, then a live site. That wedge is specified. It is not evidenced as shipped.
- Voice is browser-only until telephony exists. SMS is deferred.
- A reuse map already names the CRM, drip send path, SendGrid, a separate public ElevenLabs agent, and the Synthex landing-page and workflow code. A new builder that ignores that map is a defect against the spec.

This session did not re-audit whether Phase 2 of that spec is live. Treat the product as specified, not as a launched practice.

### What the measured winners actually did

The numbers below are as published by the vendor or the agency. None of them is an independent audit. None of them is “an agent generated the site and rankings appeared.” The repeated mechanism is: marketing can change the page without an engineering queue, then they test the offer, the form, and the call to action, and they keep the winner.

- Greenhouse, with HappyCog, on Webflow. Up to 40% improvement on demo-request conversion from in-platform tests. Event pages in one week instead of two. 1,000+ pages migrated. Named CMO. [Webflow](https://webflow.com/customers/greenhouse)
- Waste Connections, with Enova. First seven months after migration versus the prior year: 57% more leads, 20% more sales. One button test, “Get prices” versus “Start rental,” 36% conversion lift. Shortening mobile copy, where they say 70% of traffic sits, up to 81% on that test. Named operators. [Webflow](https://webflow.com/customers/waste-connections)
- Zenchef, with Digidop. Pricing-page conversion +12%, visible within two weeks of a layout test. Migration in 1.5 months against a previous pattern of about 4. [Webflow](https://webflow.com/customers/zenchef)
- LegalShield. One embedded-checkout test, 12-point desktop conversion lift. They also say their old testing tool biased results with redirects. [Webflow](https://webflow.com/customers/legalshield)
- Mural. More than 2× visitor-to-trial conversion and 37% more self-serve revenue share. The page does not state the window in the extract read here. [Webflow](https://webflow.com/customers/mural)
- Flow Ninja for Zingly.ai. Named CMO. Six-week Webflow rebuild from a one-page site under 80 monthly visitors. Over the following 12 months they report 900% traffic, a seven-figure pipeline, and 10,000+ new contacts. The pipeline is not broken out from PR and outbound, so the site is the landing point, not a proven sole cause. [Flow Ninja](https://www.flowninja.com/case-studies/zingly-ai)
- SVZ for Liberate AI. Agency-reported +54% qualified enterprise demo requests, 2.6× time on key pages, 3× faster landing pages. Interviews with buyers before the rebuild. [Vendry](https://www.vendry.io/case-study/liberate-ai-lifting-qualified-enterprise-demo-requests-54-with-a-reimagined-brand-and-website-181025)

Weaker, and not a model to copy: Frame Flow’s “+45%” page names no client and no baseline window. Designify’s “+230%” names no method and no denominator. Lio Web’s “3× demos” names no company. Use them as advertisements, not as evidence.

The pattern a small practice can copy without Webflow’s enterprise tier:

1. One primary conversion per page, measured before the redesign and after.
2. The client can approve a change without waiting on a developer for the copy and the call to action.
3. A losing test is killed quickly. Waste Connections and LegalShield both say the money was in the words and in dropping bad ideas.
4. Speed is the published advantage (1 week vs 2, 1.5 months vs 4, 6 weeks to a launch). An agent helps only where it shortens that loop without inventing claims.
5. Google’s 02/12/2026 guide still outranks the agency pattern on content: non-commodity pages, no page-per-fan-out farm, Search Console `generativeAi` before any GEO claim.

Outranking “everyone” is not an available method. Google does not guarantee indexing. Signed-out rank reports below position 30 are walled as of 16/12/2026. The practice competes on qualified leads and test velocity, and it reports those, not a scraped rank past 30.

### Box score, 17/12/2026

Confirmed from a primary doc or from this repo:

- Google Search, AI Overviews, and AI Mode are one SEO system. Guide updated 02/12/2026.
- Own-site AI clicks are measurable in Search Console, API from 09/12/2026, history from 18/05/2026, no query and no average position.
- `llms.txt` is ignored by Google Search.
- The product decision (native, Synthex sells, Nexus witnesses) is written and reuse-mapped.
- The witness door exists: `POST /api/webhooks/synthex` on `https://unite-group.in` with `x-api-key`, 201 only after the row is read back. Unknown event types are still stored. [synthex-event-contract](../../.claude/skills/synthex-event-contract/SKILL.md)
- Slack’s current client pattern is one Slack Connect channel per engagement, a canvas tab for the brief, a list tab for tasks, external people set to “Can only post” unless they must invite others. Paid Slack. Admins may have to approve the invite. Canvases and lists in Connect are an admin switch. [Slack Connect](https://slack.com/help/articles/360035092414-Use-Slack-Connect-to-work-with-other-companies-in-channels-Use-Slack-Connect-to-work-with-other-companies-in-channels-Use-Slack-Connect-to-work-with-other-companies-in-channels-Create-shared-channels), [channels](https://slack.com/help/articles/1500000019361-Keep-work-organized-with-channels), [templates](https://slack.com/help/articles/33223290843667-Guide-to-Slack-channel-templates)

Not built, so not ticked:

- A client console. `apps/web` is the founder command centre. The spec’s public surface is `/aiw` and `/api/aiw/*` only. A client login that shows their leads, their Search Console generative-AI rows, and their open tests does not exist in the paths checked.
- A sold Synthex tier, a GBP-to-site run, and a first external client.
- A Slack channel that writes a witness event. Slack is the client room. The Nexus record is still the webhook. A message in Slack is not a witnessed fact until Synthex posts `lead.captured`, `site.published`, or `revenue.daily` (the last of these is already a known type; the first two can be unknown types and still land).
- Telephony and SMS.
- Any claim that an agent outranks Wix, Squarespace, or Webflow.

Do not tick, because the evidence points the other way:

- Generating a page for every fan-out query.
- Quoting Greenhouse’s 40% or Waste Connections’ 57% as our result.
- Cancelling Semrush on 25/12/2026.
- Using Gemini grounding as the client’s rank tracker.
- Scraping signed-out Google past result 30.

### Operating shape, still research

Sell one outcome: a qualified lead in the CRM within a stated window, with the baseline recorded first. The site, the agent, and the Slack room are how that outcome is delivered. They are not the product name on the invoice.

Setup, in the order the spec already requires:

1. Dogfood on `unite-group.in` until a lead lands in the CRM and a drip sends. No external client before that slice.
2. Brand skill plus `marketing` for any words. No invented reviews, counts, or deadlines.
3. Search Console on the property before launch, `scope: generativeAi` in the client view, and the ordinary Performance report beside it. Do not add the AI clicks on top of the total.
4. One Slack Connect channel per client, created from the project template: canvas (scope, decision log, preview URL), list (open items), workflow only for “new lead” and “test result” notices. Clients post. They do not administer the workspace.
5. Every commercial event is witnessed Nexus-ward through the existing webhook: site published, lead captured, campaign started, payment received. The webhook row is a witness, not the commercial record: its wall mapping keeps the event type, a summary and the time, but not the lead ID, the invoice ID or the amount (`apps/web/src/lib/integrations/synthex-events.ts`, `toAgentEventInput`). Those details stay in the record that owns them (the CRM lead, the invoice in the payment system); which record each one is still has to be named. Slack is a copy of the notification, not the system of record.
6. The client console, when it is built, reads the webhook rows for what happened and when, the owning records for lead and payment details, and the Search Console pull. It is not a second CRM.

Funnel, matched to the spec and to the Waste Connections lesson that the words are the test:

- Conversation starts from a Google Business Profile, not from a cold template gallery.
- The preview is their words, their reviews, one call to action.
- Close is hosting plus the agent. The ladder (local facts, drip, reputation) is offered after the first real lead, not before.
- The first test is the button label and the form length. That is the change that has published numbers. A new visual theme does not.

Skills to load when this leaves research: `marketing`, the brand skill for that client, `synthex-event-contract` before any new event type, `live-verify` before a quota or a price, `waterline` before anyone is told it is live. Customer-visible pages in this repo also sit under the premium visual standard. A generated page of decorative shapes is not done.

Verified live 17/12/2026: the published conversion lifts cited above are vendor or agency reports, and the repeated method is test speed on an owned CMS; Google’s AI-search guide still forbids a page per fan-out query; the Nexus witness path is the Synthex webhook, not Slack — [Greenhouse](https://webflow.com/customers/greenhouse), [Waste Connections](https://webflow.com/customers/waste-connections), [AI guide](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide), [synthex-event-contract](../../.claude/skills/synthex-event-contract/SKILL.md).

Grounded 17/12/2026: the AI-website offer is a shaped spec dated 10/07/2026, not a checked-live product, and no client console or Slack-to-Nexus bridge was found in the paths read — [spec](../../docs/superpowers/specs/2026-07-10-ai-websites-design.md).

Waterline: research note only. No client was signed, no channel was created, no rung past “reported.”

## Depth pass, same day

### What this session can and cannot summon

This session is a cloud VM. It does not have the founder’s PC, desktop, or browser profile, so it cannot take that machine over.

Codex is not available here. `~/.codex` does not exist, so there is no token `exp` to read. The standing order is not to invoke `codex` until that `exp` is unexpired. This pass did not call it.

Claude was used. Two read-only Sonnet passes traced the checkout: one on the AI Websites slice, one on the Synthex, Slack, and portal path. The lead stayed on this session. That is the cross-check this machine can run. A same-vendor read is not a Codex audit.

### What the checkout actually contains

Phase 2 of the AI Websites spec is helpers and one migration, not a website.

- Present: `apps/web/src/lib/aiw/` (public-path matcher, capture schema, corpus chunker, drip idempotency key) and `apps/web/supabase/migrations/20260710120000_aiw_engine.sql` (`aiw_lead_intake`, `aiw_embeddings`, `aiw_drip_queue`). The migration’s own note says the `pg_cron` / `pg_net` runner was left out on purpose.
- Absent: any `apps/web/src/app` route for `/aiw` or `/api/aiw`, any `proxy.ts` public entry, any widget, any voice route, any `ELEVENLABS_AIW_AGENT_ID`, any promotion from intake into `crm_leads`, any embedding writer, any spend cap.
- `isAiwPublicPath()` is segment-safe and tested. Nothing imports it into the gate, so `/aiw` is still founder-gated.
- The nearest chat route, `apps/web/src/app/api/frontdesk/chat/route.ts`, is a different surface. Flag off returns 404. Flag on and unprovisioned returns 503.
- A client portal already exists at `apps/web/src/app/(portal)/portal/`. A business owner signs in, confirms a second factor, and sees tasks, changes, and a board. It does not show Synthex events, Search Console, or Slack.
- Slack in `apps/web/src/lib/notifications/` is one founder Incoming Webhook, default channel `#nexus-alerts`. No per-client channel, no Slack Web API, no `conversations.inviteShared`.
- The Nexus door is `POST /api/webhooks/synthex`. It writes `cc_agent_events` under `FOUNDER_USER_ID` only. It never calls Slack. Unknown event types are stored. The publishing spec, still awaiting approval, says v1 is single-tenant and multi-client tenancy is deferred (BD-1). [synthex-publishing-engine-spec.md](../../docs/specs/synthex-publishing-engine-spec.md)

The fixtures dated 23/11/2026 list the AIW migration. This pass did not query the live database, so “applied in prod” stays unchecked.

### The competitor that already sells the whole bundle

Durable’s own pricing page, read 17/12/2026, is the primary price. Figures are USD as shown, not converted.

- Free: preview, 300 AI credits in total, 10 CRM customers, `*.durable.site`.
- Launch: $25 a month on the card, $22 a month on the yearly comparison. Custom domain up to $20, bookings, CRM, lead reply, 1,000 credits a month. The card says “Get found on Google and ChatGPT” and “Advanced SEO & GEO”.
- Grow: $49 on the card, $41 on the yearly comparison, 4,000 credits, languages, onboarding.
- The GEO block includes `llms.txt` for AI assistants, directory listings, and “AI search ranking”. Google’s guide updated 02/12/2026 says Google Search ignores `llms.txt`. Durable can still be right that some other assistants fetch the file. Copying that line does not move Google.
- The page also says 4.8 Trustpilot stars and 3,000,000+ businesses. Those are Durable’s claims. This pass did not open Trustpilot.

A roundup dated 08/12/2026, citing each vendor’s pricing page that day, puts the classic builders in a band around Wix Light $17.77, Squarespace Basic $19, Framer Basic $10, Webflow Basic $15, all per month on yearly billing. Those four vendor pages were not re-opened in this pass, so that band stays secondary. [Defynd, 08/12/2026](https://defynd.com/ai-website-builders/). Wix’s own blog the same day repeats the Wix and Squarespace figures. [Wix blog](https://www.wix.com/blog/best-ai-website-builder)

The spec’s “about $100 a month hosting, then a services ladder” sits above Durable Launch. The wedge that Durable’s page does not claim is a measured test on the client’s own words, witnessed into a CRM the practice already owns, with Search Console generative-AI rows beside it. A generated site in 30 seconds is the commodity. The Greenhouse and Waste Connections evidence is the test loop after the site exists.

### Slack, precisely

The human path is settled: one Slack Connect channel, canvas, list, external people on “Can only post”. Paid plan. An admin may have to approve.

The API path is not the first build. `conversations.inviteShared` defaults the guest to posting only (`external_limited`). Slack’s older changelog ties programmatic channel management to Enterprise Grid. This pass did not confirm that a Business+ workspace can create the channel from an app. The first client channel is created in the Slack UI. A bot that opens channels waits until the workspace plan is known.

### The sequence that uses the depth

Boiling the ocean as a new multi-client platform fights two documents that already forbid it: AI Websites Phase 2 is single-tenant, and the publishing spec defers agency tenancy until BD-1 is decided.

The deep order is:

1. Finish the specified slice on `unite-group.in`: public `/aiw` with the proxy test, tool-less chat, form into `aiw_lead_intake`, one promotion into `crm_leads` with the expected `founder_id`, one idempotent SendGrid step. Voice stays optional.
2. Before that slice is called live, close the three items the spec’s own judge left unchecked: `pg_cron` and `pg_net` on a database branch, the proxy limiter covering `/api/aiw/*`, and a controlled SendGrid recipient. Spend kill-switch and bot mitigation are armed before any public LLM call.
3. Show that one lead inside the portal that already exists. Do not design a second console.
4. One founder Slack alert on that lead, through the webhook already in settings. A client Slack Connect channel comes when there is an external client.
5. A Synthex witness event for that lead uses the existing webhook and may be an unknown type. It still lands. It does not invent a tenant model.
6. Only after one external client has a baseline, a preview in their own words, and a recorded test on the button or the form, reopen BD-1. That is the moment multi-client stops being a rewrite done too early.

Anything wider — a page per fan-out query, a scraped rank past 30, Gemini as the rank tracker, Durable’s `llms.txt` line as a Google tactic, or quoting another company’s 40% as ours — stays off the list.

Verified live 17/12/2026: Durable Launch is $25/month on the card and $22/month on the yearly comparison, and its GEO list includes `llms.txt`; Google’s guide says Google Search ignores that file — [Durable pricing](https://durable.com/pricing), [AI guide](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide).

Grounded 17/12/2026: two read-only Claude traces found no `/aiw` route, a founder-only Slack webhook, a Synthex receiver that does not call Slack, and a business-owner portal at `/portal` with no marketing feed — checkout read this session, `apps/web/src/lib/aiw/`, `apps/web/src/app/(portal)/portal/page.tsx`, `apps/web/src/lib/notifications/index.ts`.

Waterline: research note only. Codex was not called. No rung past “reported.”

## Front door and craft bench, 17/12/2026

The public hostname sits behind Cloudflare. The application stays on its host. For this estate that host is Vercel. Higgsfield, Artlist, and the ArtCraft tools make the media and the paperwork. They are not a second website platform.

### Cloudflare, the shield

Cloudflare’s own docs describe the proxied record as a reverse proxy: visitors receive an anycast address, the edge applies WAF, cache, and DDoS protection, and only a miss or a dynamic request continues to the origin. Only A, AAAA, and CNAME records can be proxied. MX and TXT stay DNS-only. [Proxy status](https://developers.cloudflare.com/dns/proxy-status/), [How Cloudflare works](https://developers.cloudflare.com/fundamentals/concepts/how-cloudflare-works/)

For a Vercel origin the settings are fixed by Vercel’s proxy guide, read this session:

- SSL/TLS mode is Full (strict). Flexible mode makes Vercel’s HTTP-to-HTTPS redirect loop.
- The origin hostname is a domain on the Vercel project. The proxy sends that name as the Host header and as TLS SNI.
- Caching starts off. When it is turned on, it honours `cache-control` and keeps personalised responses out of the shared cache. Static media is the thing worth caching. HTML that depends on a signed-in owner is not.
- `http://<domain>/.well-known/acme-challenge/*` reaches Vercel on port 80 with no redirect, no cache, and no bot challenge. `https://<domain>/.well-known/vercel/*` is never cached.
- Vercel Verified Proxy Lite recognises Cloudflare from `CF-Connecting-IP`. Without that, Vercel’s firewall sees the edge, not the visitor.
- Vercel’s guide says they would rather visitors connect straight to their CDN, because the extra hop can hide the visitor IP and forwarded abuse still counts as project usage. The shield is still the choice. The hop and the usage risk stay written on the hostname checklist so nobody treats the proxy as free.

Turnstile is already the bot check in this repo (`apps/empire/src/lib/turnstile.ts` posts to `challenges.cloudflare.com/turnstile/v0/siteverify`). The AI Websites spec already names Turnstile on the public chat and capture routes. The public `/api/aiw` routes, when they exist, get Turnstile plus a Cloudflare rate-limit rule in front of the origin spend cap. The edge rule is not a substitute for the spend kill-switch.

Authenticated Origin Pulls are a later hardening step, after the first hostname is proxied and the certificate path is proven. They are not part of the first public page.

### What each named tool is for

- Higgsfield produces the photoreal stills and video. The house preset is `cinematic-au-restoration`. The integration row in `apps/web` is present and unconfigured until the official MCP is authenticated. Every file is listed in `media.manifest.json` with source `generated`, a credit, and alt text. Budgets stay AVIF/WebP at or under 450 KB and video at or under 6 MB.
- Artlist supplies footage, music, sound effects, and templates for a finished project. The Pro license, on Artlist’s own terms, covers client work and websites while the subscription is active, and a project published during that term stays cleared after cancel. The website URL goes on the Clearlist while the plan is active. An asset stays inside the project. It is not resold on its own, and it is not put into a training set. `ARTLIST_API_KEY` is already a named readiness key.
- SignuDoc (`NYLLON-SOFTWARE/SignuDoc`, MIT, described as updated 17/12/2026) is the agreement step: upload a PDF, place fields, send a link, keep a sealed copy and an audit certificate. Its own README says it is not a law firm, not an advanced or qualified eIDAS signature, and not for wills, court documents, or health records. A client statement of work or a change approval can go through it. Whether that signature is enough for an Australian contract is a lawyer’s call, made before the first paid client, not by this plan.
- Storytold is the ArtCraft organisation (`github.com/storytold`, blog `getartcraft.com`). The GitHub API on 17/12/2026 confirms DesignCraft (page and layout editor), PdfCraft, and VectorCraft, all described as from-scratch Rust tools. They run on the bench. DesignCraft is where a layout is tried. PdfCraft is where a PDF is prepared before SignuDoc. The published site does not embed these apps. VectorCraft output does not become decorative SVG on a customer page.

### What the two videos contribute, and where they stop

Codesistency, 12/12/2026, “GPT-6.3 Astra Is Scary Good at Mobile Apps” (`XXIlx_ei9ME`, the 4:01 mark is the design-skills step). The useful sequence is one reference image, then Higgsfield for the pictures, then a design skill so the agent has taste. The video also hardcodes the data, builds the apps in Codex, and adds a 3D game. Hardcoded data stays out of anything a client can see. Codex stays uncalled on this machine. A game is not a client site.

Nico | AI Ranking, 10/12/2026, “Claude + Nano Banana 3” (`p4dd361DRBU`, the 1:49 mark is the transparent-PNG and WebP step). The useful piece is exporting photographic layers as WebP and checking weight before they ship. The video’s 4K and 8K plates, transparent PNG stacks, and scroll-driven 3D parallax miss the media budget and the house rule against heavy runtime WebGL. Those sites are references. They are not the page we publish.

Any further link in the same family gets the same cut. Keep the step that produces a real, licensed, budgeted asset. Leave the demo that ships decoration or invented content.

### Where this sits in the build order

The single-tenant slice on `unite-group.in` is unchanged and still comes first. Cloudflare wraps that hostname before the page is shown to anyone outside the founder: orange-cloud the web records, Full (strict), cache off, Turnstile on the public AI routes, Verified Proxy so Vercel still sees the visitor.

A paying client’s hostname gets the same front door only after three things exist: a SignuDoc statement of work, a manifest of client photos, Artlist clips, and Higgsfield stills inside the budgets, and the one recorded baseline the earlier section already requires. DesignCraft and the reference videos inform the layout. They do not replace the portal, the CRM, or the Synthex witness event.

Verified live 17/12/2026: a proxied Cloudflare record is the reverse proxy in front of the origin, and Vercel documents Full (strict) plus an uncached ACME path when that origin is Vercel — [Cloudflare proxy status](https://developers.cloudflare.com/dns/proxy-status/), [Vercel reverse proxy](https://vercel.com/docs/security/reverse-proxy).

Grounded 17/12/2026: Storytold’s API lists DesignCraft, PdfCraft, and VectorCraft; Artlist’s Pro terms cover a client website published during an active subscription; SignuDoc’s README limits itself to a simple electronic signature — [storytold repos](https://api.github.com/orgs/storytold/repos?per_page=8&sort=pushed), [Artlist license](https://artlist.io/help-center/privacy-terms/artlist-license/), [SignuDoc](https://github.com/NYLLON-SOFTWARE/SignuDoc).

Waterline: research note only. No hostname was proxied, no asset was generated, no agreement was sent.
