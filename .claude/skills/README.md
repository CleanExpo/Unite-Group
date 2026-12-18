# Nexus skill pack — Integration + Intelligence

The operating doctrine for the Unite-Group Nexus, encoded as Agent Skills.

**The architecture in one line:** MCP connectors are the Integration layer —
they give Claude hands into Vercel, Supabase, Linear, Google, Exa, and
Synthex. Skills are the Intelligence layer — they give those hands judgment,
encoding how the Nexus works so every session builds the same way without
re-explaining. Verification is the third property the pack enforces: no
time-sensitive fact is trusted from memory when a live source exists
(live-verify), and outputs carry an auditable `Verified live <date>` line so
skipped verification is visible. Connectors without skills rot silently (see
the July 2026 telemetry that motivated this pack); skills without connectors
can't act; both without verification drift stale. Together they compound.

## The skills

| Skill | Layer role | Fires when |
|---|---|---|
| `nexus-conventions` | Intelligence — the constitution | Any code, commit, or PR in the monorepo |
| `supabase-schema-gate` | Intelligence gating the Supabase integration | Any code touching a table, before it ships |
| `credential-triage` | Intelligence wrapping the Vercel MCP | Any integration failure, or the weekly health check |
| `live-verify` | Verification wrapping Exa / web search | Any time-sensitive fact: versions, model IDs, limits, pricing, status, "latest" anything |
| `waterline` | Verification — delivery-stage and authority audit | `/waterline`, or before any done/complete/shipped/live claim; binds to the constitution's classes, UNI-2517's lifecycle, and the Ground-Truth Standard's Ladder |
| `keeper-gate` | Verification — the mandatory pre-PR gate | Before opening ANY PR (drafts included), un-drafting, or pushing to a PR branch; full gauntlet on the committed SHA or the PR does not open |
| `humanizer` | Intelligence — output quality on founder-facing prose | Humanising, de-slopping, or reviewing marketing/email/social/course copy. NEVER on code, commits, PR bodies, CI output, `.claude/rules/`, `.claude/skills/`, `docs/constitution/`, `CLAUDE.md` or `AGENTS.md` — those required lines and doctrine are byte-exact by design |
| `marketing` | Intelligence — marketing method (not brand voice) | CRO, AI-search visibility (AEO/GEO), programmatic SEO, buyer psychology, pricing/packaging. Method only; the per-brand skills below always win on voice, claims and brand facts |

Each skill is a folder with a `SKILL.md` (YAML frontmatter + instructions).
Claude loads only the name + description until a task matches, then pulls in
the body — so the pack costs almost nothing until it's needed.

## SEO operating skills (client-neutral)

These hold method only. Every client fact, voice sample and claim guardrail lives in `CLIENT_ROOT/<slug>/` (default `~/clients`, outside every repository). Each skill stops and writes to `_gaps.md` when a fact is missing; none sends a message or publishes.

| Skill | Job |
|---|---|
| `client-intake` | Build and update the client folder (site, voice, experience, keyword map, assets, gaps) with a dated diff; never overwrites a human edit |
| `seo-audit` | Technical, on-page, schema and link audit to a ranked, evidenced fix list; wraps `site-audit` and Firecrawl `seo-audit`; no paid API (a global skill of the same name does use one) |
| `keyword-map` | Queries to URLs; no new URL without the anti-scale test |
| `page-builder` | Build or upgrade one page: verified job first, real author, real photos, source-tagged claims, schema, links; runs `seo-gate` last |
| `gbp-posts` | Weekly Google Business Profile drafts from the newest verified jobs; drafts only |
| `seo-gate` | The deterministic 6-point gate: a script that exits 0 or 1 with a JSON report |

## Per-business context pointers

The six skills below are now thin pointers: brand, voice, key entities and the claims guardrail moved, in full, to `~/clients/<slug>/site.md` and `voice.md`. Each pointer says STOP and write no brand copy when that folder is absent.

Original purpose: brand, voice, key entities, and a strict claims guardrail per portfolio brand,
so agents write on-voice content and never fabricate capabilities. Slugs match
the event-routing org slugs in `credential-triage`. Each inherits the
Unite-Group Nexus human voice and layers brand-specific facts.

| Skill | Brand | Guardrail highlight |
|---|---|---|
| `restore` | RestoreAssist (`restoreassist.app`) | Domain is `.app` not `.com.au`; no invented capabilities |
| `dr` | Disaster Recovery (`disasterrecovery.com.au`) | Consumer front door — keep distinct from `nrpg` |
| `nrpg` | NRPG — National Restoration Practitioners Group (`nrpg.business`) | Contractor/B2B — "Certified Firm" is NRPG's own program |
| `ccw` | Carpet Cleaners Warehouse (`ccwonline.com.au` / `ccw-crm`) | A client, not a portfolio business; never `ccw.com.au` |
| `carsi` | CARSI LMS (`carsi.com.au`) | IICRC/CEC claims are fail-closed and opt-in per course |
| `ato` | ITR Button (`ato-ai.app`) | NOT the government ATO; a TASA s90-5 tool, not a tax agent |

## Installation

**Claude Code (recommended — versions with the code):** commit the three
skill folders into the monorepo under `.claude/skills/`. They ride along
with every checkout and every AI-assisted session in the repo.

**Claude.ai:** upload each skill in Settings → Capabilities (or open a
packaged `.skill` file in chat and click "Save skill"). Requires code
execution to be enabled.

**API:** attach via the code execution tool / skills parameter for any
automated pipeline (e.g. the strategy-daily crons could eventually load the
per-business context skills).

## Roadmap (next skills to add)

- `env-var-canon` — the authoritative environment variable registry
  (prevents the APIFY_API_KEY vs APIFY_API_TOKEN class of drift).
- `synthex-event-contract` — the witness-event handshake and allowed
  `agent_actions` sources.
- `go-live-arming` — the CRM_AUTO_EXECUTE / CRM_DISPATCH_ARMED checklist as
  executable procedure.
- ~~Per-business context skills (`dr`, `nrpg`, `ccw`, `carsi`, `ato`,
  `restore`)~~ — done; see "Per-business context pointers" above.

## Maintenance

Skills are documentation that executes — treat them like code. When a
convention changes (a new gate flag, a new provider, a renamed table),
update the skill in the same PR. The `credential-triage` inventory section
carries a snapshot date; refresh it whenever accounts or providers change.
