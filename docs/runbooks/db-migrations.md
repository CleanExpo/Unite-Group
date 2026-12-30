# Database migrations to production (UNI-2757)

Merged migration files now reach the production Supabase database through one gated workflow:
`.github/workflows/db-migrations.yml`. Before it existed, migrations were applied by hand, so
production drifted from `main` and nothing noticed.

## How it works

| When | What runs | Touches production? |
| -- | -- | -- |
| Pull request that changes `apps/web/supabase/migrations/**` | Lints file names, replays every migration on a throwaway local Supabase stack, runs the drift check on that stack | No |
| Push to `main` that changes migrations | One job in the `production-db` environment: checks secrets, links, proves identity, shows the plan, fills a release folder with approved files only, dry run, `supabase db push --include-all` from that folder, then checks that only those files were added | Yes, after a reviewer approves |

All comparison logic is in `scripts/db/migration-drift.mjs`. The file-to-ledger reconciliation lives in
`scripts/db/migration-ledger-map.json`, the single owner of that fact. Tests: `scripts/__tests__/migration-drift.test.mjs`.

Why a map is needed: production recorded some hand-applied migrations under different versions than their
file names, and `supabase db push` refuses to run while the ledger holds versions that have no file.

**The release folder.** `supabase db push` is never pointed at the migrations folder. The job makes a folder that
holds one file for every version already in the production history, plus the approved files. Where a recorded version
has no file here, a placeholder stands in. It never runs, because that version is already recorded, and it aborts if
it ever does. So an apply needs no history row changed or removed, and a held or unapproved file cannot be applied: it
is not in the folder. The plan names every file that was left out.

## Founder steps (once, in this order)

1. **Create the environment.** GitHub repository Settings, Environments, New environment, name it exactly
   `production-db`. Tick Required reviewers and add yourself. Under Deployment branches, allow `main` only.
   Do this before step 2: GitHub creates an environment with no reviewers the first time a workflow names it,
   and the secrets are what the job needs, so reviewers must exist before the secrets do.
2. **Add the two secrets to that environment** (Environment secrets, not repository secrets):
   `SUPABASE_ACCESS_TOKEN` (Supabase dashboard, Account, Access Tokens) and `SUPABASE_DB_PASSWORD`
   (production database password). The job fails closed with a clear message if either is missing.
3. **Arm the workflow.** Change `"armed"` to `true` in `scripts/db/production-apply.json`, list every file the
   apply may run in `"approvedFiles"` (file names without `.sql`), and merge that change. A pending
   file that is not listed is left out and named in the plan, so arming once never approves a migration merged later: each later migration
   needs its own reviewed change to `approvedFiles`.
   Until then the production job stops at its first check, whatever the environment settings are, because GitHub
   creates a missing environment with no reviewers and a repository-level secret of the same name would satisfy
   the secrets check. The committed switch is the human gate that does not depend on those settings.

After step 3, re-run the workflow from the Actions tab (Database migrations, Run workflow, branch `main`) and
approve the `production-db` deployment. The files listed
in `approvedFiles` are applied then, and nothing else.

## Tidying the history (optional, and separate)

No release waits for this. Production still records some files under other versions, 118 rows have no file here, and
11 files are held. To make the history match the files, from a checkout of `main` with the Supabase CLI logged in:

```bash
supabase link --project-ref lksfwktwtmyznckodsau --workdir apps/web
supabase migration list --linked --workdir apps/web > prod-ledger.txt
scripts/db/repair-plan.sh prod-ledger.txt
```

The script only prints. Review the output. All of it changes the migration history table only, never the schema.
- Plan step 1 records the hand-applied files under their own file versions, and plan step 2 removes the old rows they
  replace. Each has a known replacement. Run both.
- Plan step 3 is a separate decision: older history rows (early numbered migrations, repair replays, backups) that
  have no file here. Save them first
  with the SQL shown, then run the command.
- Plan step 4 lists held files. For each one, check read-only whether its objects already exist in production. If
  they do, record it as applied. If not, remove its entry from `held` in
  `scripts/db/migration-ledger-map.json` in a reviewed change and list it in `approvedFiles`.
  `20260908020000_coaching_seed_klim_spiroski` writes a named client's data and needs its own yes or no before
  it is applied.

## What it refuses to do

- Run from any ref but `main`, or while `armed` is false, or without both secrets, or against a project that is not
  `lksfwktwtmyznckodsau` with the expected migration history.
- Approve a held file, or a file that does not exist.
- Apply a held file, or a pending file that `approvedFiles` in `scripts/db/production-apply.json` does not name.
- Apply anything on a pull request.

## Known limits

- No endpoint exposes the production database fingerprint, so identity is the linked project ref plus
  history sentinels. Adding a fingerprint to `/api/health` and comparing it here is a follow-up.
- The map's 20 name-matched entries rest on the ledger names, not on an object-by-object check.
- Schema lint baseline: four function errors that were already on main are listed one by one in
  `scripts/db/lint-baseline.json` (UNI-3531). The PR job fails on any other lint error and on any listed entry that
  no longer occurs, so remove an entry in the change that fixes its function. Fixing them is a separate Tier 1
  change that first checks production (for example, whether `public.agent_actions` exists there).
- Replay rule: the history must apply to an empty database, so a migration whose DO block reads application rows
  skips with a NOTICE when they are missing (`migration-drift.mjs --lint` refuses one that can abort). On a database
  built from empty, such a seed is recorded as applied with nothing written, and adding the founder later does not
  re-run it. Seed that data again by hand, under the usual approval, on any rebuilt environment that needs it.
- The lint is an early warning, not the proof. It reads the SQL as text and never runs it, so it cannot follow
  control flow: it checks that a NOTICE-and-RETURN is written before the first aborting RAISE, not that an empty
  database reaches it, and it cannot see a table read through `EXECUTE`, a function or a view. The proof is the
  replay in the pull-request job, which applies every migration in order to an empty database and fails on the
  first one that aborts. A test in `scripts/__tests__/migration-drift.test.mjs` fails if that step, or the lint
  step, is removed, made skippable or allowed to fail, or if the pull-request trigger stops covering the
  migrations folder. The workflow file is also pinned byte for byte in that test, so any change to it fails
  until the pinned digest is updated in the same reviewed change. The same test runs in the general CI job
  (`npm run verify:readiness`), so it does not depend on the workflow it checks.
- `supabase db push` has no per-file exclude, which is why it is given the release folder and not the migrations folder.
- An approved file that needs an earlier, unapproved one fails when it runs, and that file changes nothing. Approve both.
- Project rule: validate each migration on a Supabase database branch before production. This workflow replays
  every migration on a local stack in pull requests, which is not the same thing. Branch validation stays a
  founder-gated step until the owner decides whether the local replay satisfies the rule.

## Recorded exception: one applied migration was edited

The project rule is "Never modify applied migrations, always create a new migration"
(`apps/web/.claude/rules/database/supabase.md`). UNI-2757 breaks it once, on purpose. This section is the record.

- **What changed.** In `20261024230000_card_owner_seed_phill`, the "no founder found" branch now skips with a
  NOTICE and writes nothing, where it used to raise. Nothing else in the file's behaviour changed: conflicting
  founders, or an owner already set to someone else, still fail the migration.
- **Why a new migration could not do it.** The pull-request job replays every file, in order, on an empty database.
  An empty database has no founder, so the old file stopped the replay at this version, before any later file
  could run. `supabase db push` has no per-file exclude, so the file could not be skipped either. The file itself
  is the only place the fix can live.
- **Why production is not affected.** Production already has this seed, recorded under ledger version
  `20261024185219` (the entry in `scripts/db/migration-ledger-map.json`; the row is in
  `scripts/db/__fixtures__/prod-ledger-2026-11-23.txt`). The ledger tracks versions, not file contents, and
  `supabase db push` skips a version it has already recorded. Founder step 3 records the seed under its own file
  version, and the production job refuses to run until that is done, so the edited file is never run there. The
  old and new file differ only where no founder exists at all.
- **The other seed.** `20260908020000_coaching_seed_klim_spiroski` got the same skip. It is not in the production
  ledger snapshot and it is held, so it is not an applied migration; founder step 3 decides what happens to it.
- **The rule stands for everything else.** A later migration that needs the same treatment needs its own entry
  here, naming the file, its ledger version and why a new migration could not do the job.
