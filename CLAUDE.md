# Unite-Group — THE canonical monorepo

**Read `docs/governance/SOURCE-OF-TRUTH.md` first.** This repo (`CleanExpo/Unite-Group`) is the
single canonical repository for the Unite-Group product and ecosystem. On
12/06/2026 it absorbed the former standalone CRM repository, hermes-workspace,
Unite-Group-Spine, pi-ceo-operator-mcp and brain-1 with full git history. On
15/06/2026 it absorbed Fabel-Prompt-Engineer (→ `apps/spec-board/`), the
fix-queue gate having been met.

## Act on the request

When Phill asks for something, deliver the whole thing, not the smallest version of it: research how the best teams do it, then design it, build the back end, wire it up and test it end to end. Go past the literal ask. Add what he hasn't thought of, and show him what is possible that he didn't know about. Never ask whether to do the next step of something he has already asked for. Stop and ask only before you spend money, change production or live data, use or create a secret, delete something, or merge. If a detail is missing, pick the sensible default, say which one in one line, and keep going.

## Layout

| Path | What it is |
|---|---|
| `apps/web/` | **The product** — Unite-Group. Next.js 16, React 19, Supabase, pnpm workspace. Its own `apps/web/CLAUDE.md` rules (NorthStar, No-Invaders, founder_id scoping, current design tokens) still apply inside it. |
| `apps/workspace/` | Hermes workspace — agent command centre (Vite/React 19) |
| `apps/empire/` | Pi-CEO / Margot voice / CEO activity app — source of voice + activity routes now ported to `apps/web`. Retained for reference only; do not build new features here. |
| `apps/spec-board/` | Fabel-Prompt-Engineer — plain-English vision → verified, build-ready spec (Next.js 16, npm, own Supabase project `yhteftfnoegmdkimzzjd`). Keeps its own lockfile/toolchain. Live founder data (visions/specs/board) untouched by the fold-in. |
| `apps/autopilot-runner/` | `@unite/autopilot-runner` — design/test-only OWNEST policy and adapters plus a one-file refusal container for the permanently retired Linear executor. Presence/heartbeat and all host runtime outputs are deleted; lineage UNI-2143. |
| `packages/spine/` | Unite-Group-Spine — greenfield shared-identity schema (gated, non-prod) |
| `packages/pi-ceo-operator-mcp/` | Portfolio-health MCP server |
| `docs/brain/` | Residual brain files (Drafts, NEXUS.md) — the strategic knowledge vault lives canonically at `~/2nd Brain/2nd Brain` (CleanExpo/brain-1); the stale `2nd Brain/` snapshot was removed 06/07/2026 after its 4 unique files were rescued to the canonical vault |
| `docs/legacy/authority-site/` | Old Authority-Site docs |
| `docs/convergence/` | Migration map + cutover & deletion runbook |
| `.portfolio/PORTFOLIO.yaml` | Portfolio registry SSOT (moved here during convergence) |

## Convergence programme

**COMPLETE as of 20/06/2026.** All `apps/authority-legacy` unique surface has been
ported to `apps/web` (Margot Voice, Notifications inbox, Wiki/knowledge base,
Pi-CEO activity — PRs #355/#356). `apps/authority-legacy` never existed locally
in this checkout; `apps/empire` was the actual source and is retained for reference.
The former standalone CRM repository and its Vercel project were fully wound down
20/06/2026 after all required environment configuration was confirmed in `apps/web`.

## Hard rules

- **Canonical identity**: the current product/project name is **Unite-Group**. Do not reintroduce retired product names into active prompts, docs, statuses, tasks, dashboards, memory, or code. Historical lineage belongs in explicit legacy/history context only.
- **Toolchain**: each package keeps its own lockfile/package manager. The root
  is NOT a pnpm workspace (apps/web is one itself; pnpm cannot nest). Verify
  via root `package.json` scripts (`npm run verify:web` etc.).
- **DB**: validate every schema change/migration on a **Supabase database
  branch** before prod. There is no standing sandbox — the old mirror project
  (`xgqwfwqumliuguzhshwv`) was deleted 15/06/2026 and won't be replaced. Prod
  (`lksfwktwtmyznckodsau`) moves only via a merged, approved branch — never apply
  to prod directly, never autonomously. founder_id scoping only in apps/web.
  See `apps/empire/CLAUDE.md` for the workflow. See `supabase-db-branch` skill for the branch process.
- **No writes to other repos.** `brain-1`, `hermes-workspace`, and
  `pi-ceo-operator-mcp` are frozen pending deletion per the runbook.
  **`CleanExpo/Unite-Group-Spine` was ARCHIVED on GitHub 05/07/2026** (Phill's
  typed instruction) — read-only; the canonical Spine is `packages/spine/` here.
  Full deletion, if ever, still needs runbook gates + Phill's typed approval.
  The retired standalone CRM repository and its Vercel project were deleted on
  20/06/2026 after the approved wind-down. Do not describe them as pending,
  query them as active infrastructure, or start new work against them.
- **Deletion** of any repo/Supabase/Vercel resource: runbook gates + Phill's
  typed approval only. Never autonomous.
- **PR base = `main`, always.** Every pull request must target `main` — never
  stack a PR on another feature branch. Stacked PRs merge into their base
  branch and strand the work there (it never reaches `main`); see the
  mobile-voice incident (PRs #281/#282/#283 stranded on
  `codex/mobile-voice-intake`, recovered via #285). One issue → one branch off
  the latest `main` → one PR into `main`.
- Locale: en-AU | DD/MM/YYYY | AUD | AEST/AEDT.


## More, on demand

These sections moved, word for word, to `docs/agent/claude-reference.md` so they no longer load into every session. Open that file when your task touches one of them:

- AI providers — what already exists (READ BEFORE BUILDING ANY LLM PLUMBING)
- Claude skills — Nexus operating doctrine
- Sub-agent doctrine (persistent specialists)
- Research-output contract
- Session boot contract (UNI-2523)
- Vendor routing: Cursor is the auditor until Codex is back online
- Premium Visual & Motion Standard (HARD RULE — Phill McGurk, 2 Nov 2026)

Review lane: use whichever independent reviewer the release gate currently accepts; the founder's newest instruction in the session wins. Vendor how-to (Cursor/Codex commands, fallback ladder) is under "Vendor routing" in the reference file.

## Review rounds and Claude allowance (founder rule, 24/10/2026)

- Max 2 Codex review rounds on any plan or config. If it still fails after round 2, park the findings in the status file (PAIR-STATUS.md), tell Phill in one line, and keep building.
- Codex reviews the BUILT thing, not repeated plan versions.
- Claude allowance is limited. Use Codex, Sonnet subagents and scripts for grunt work; keep Opus for lead decisions.
