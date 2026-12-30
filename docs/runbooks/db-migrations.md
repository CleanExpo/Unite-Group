# Database migrations to production (UNI-2757)

Merged migration files now reach the production Supabase database through one gated workflow:
`.github/workflows/db-migrations.yml`. Before it existed, migrations were applied by hand, so
production drifted from `main` and nothing noticed.

## How it works

| When | What runs | Touches production? |
| -- | -- | -- |
| Pull request that changes `apps/web/supabase/migrations/**` | Lints file names, replays every migration on a throwaway local Supabase stack, runs the drift check on that stack | No |
| Push to `main` that changes migrations | One job in the `production-db` environment: checks secrets, links, proves identity, shows the plan, fills a release folder with approved files only, dry run, checks that the dry run is the plan, `supabase db push --include-all` from that folder, then a last check: it passes only if the push succeeded and the history gained those files and nothing else | Yes, after a reviewer approves |

All comparison logic is in `scripts/db/migration-drift.mjs`. The file-to-ledger reconciliation lives in
`scripts/db/migration-ledger-map.json`, the single owner of that fact. Tests: `scripts/__tests__/migration-drift.test.mjs`.

Why a map is needed: production recorded some hand-applied migrations under different versions than their
file names, and `supabase db push` refuses to run while the ledger holds versions that have no file.

**The release folder.** `supabase db push` is never pointed at the migrations folder. The job makes a folder that
holds a placeholder for every version already in the production history, plus the approved files. A placeholder never
runs, because its version is already recorded, and it stops the push if it ever does. The recorded files' own SQL is
not in the folder, so the only SQL that can change anything is approved SQL. So an apply needs no history row changed or removed, and a held or unapproved file cannot be applied: it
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
   apply may run in `"approvedFiles"`, and merge that change. Print each entry with
   `node scripts/db/migration-drift.mjs --approval <file>`: it holds the file name and a fingerprint of its SQL, so
   an approval ends if the file is edited. Fill in its empty `"check"`: one line saying how to see afterwards that
   the file did its work, such as "public.portal_projects exists with row security on". An empty one is refused.
   One bad entry refuses the whole list. A pending
   file that is not listed is left out and named in the plan, so arming once never approves a migration merged later: each later migration
   needs its own reviewed change to `approvedFiles`.
   Until then the production job stops at its first check, whatever the environment settings are, because GitHub
   creates a missing environment with no reviewers and a repository-level secret of the same name would satisfy
   the secrets check. The committed switch is the human gate that does not depend on those settings.

Merging step 3 starts a run by itself, because the workflow watches `scripts/db/`. Open that run in the Actions tab
and approve the `production-db` deployment. Do not start a second one by hand unless that run is gone. Files not listed
in `approvedFiles` are not in the folder the push reads.

When the run is green, do the check printed for each file. The job proves that the push succeeded and that the history
holds the approved versions. It does not prove what a file did: some skip their work with a notice when something they
need is missing, and are recorded as done all the same.

When the apply has finished, empty `approvedFiles` in a reviewed change. A file that is already recorded is refused,
not skipped, so a list left full stops the next run with a message naming the file.

If the push fails, the job fails, and nothing in it confirms a release. The last check normally still runs and lists
which approved versions are in the history and which are not. A cancelled run, or one that hits its time limit, may stop
before it. In every such case read the history and look at the objects in the database before deciding what is left.
The job log shows only the file names and the error code, because the log can be public and a database message can quote
a row. The full message is in the Supabase dashboard, under Logs, Postgres.

## Tidying the history (optional, and separate)

No release waits for this. As read on 30/12/2026, 118 history rows had no file here and no known
replacement, another 27 were hand-applied files recorded under a different version, and 11 files were held (count them
again with the commands below before relying on this). To make the history match the files, from a checkout of `main` with the Supabase CLI logged in:

```bash
supabase link --project-ref lksfwktwtmyznckodsau --workdir apps/web
supabase migration list --linked --workdir apps/web > prod-ledger.txt
scripts/db/repair-plan.sh prod-ledger.txt
```

The script only prints. Review the output. All of it changes the migration history table only, never the schema.
- Plan step 1 copies the whole table and checks the copy. Do it before any other step, whichever steps you run: a
  removed row takes the SQL it ran with it.
- Plan step 2 records the hand-applied files under their own file versions, and plan step 3 removes the old rows they
  replace. Run both.
- Plan step 4 is a separate decision: older history rows (early numbered migrations, repair replays, backups) that
  have no file here. After it, the SQL they ran exists only in the copy.
- Plan step 5 lists held files. For each one, check read-only whether its objects already exist in production. If
  they do, record it as applied. If not, remove its entry from `held` in
  `scripts/db/migration-ledger-map.json` in a reviewed change and list it in `approvedFiles`.
  `20260908020000_coaching_seed_klim_spiroski` writes a named client's data and needs its own yes or no before
  it is applied.

## What it refuses to do

- Run from any ref but `main`, or while `armed` is false, or without both secrets, or against a project that is not
  `lksfwktwtmyznckodsau` with the expected migration history.
- Approve a held file, or a file that does not exist, or a file with no result check.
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
- Nothing here works out which files need which. An approved file that needs an earlier, unapproved one may fail, or may
  skip its work with a notice and be recorded as done (`20261025010000_uni3006_revoke_anon_crm` can). Read each file
  for what it needs, approve that too, and do its result check. Do not count on a failed file having changed nothing:
  most are undone, but a file that commits part way, or uses a command that cannot be undone, such as `create index concurrently`, can leave part of its work behind. Check the database before a retry.
- The check after a push compares how the push ended, what it said it did, and the versions in the history. It does not
  read back the objects, and it prints each result check without running it.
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
  `supabase db push` skips a version it has already recorded. The seed is
  mapped to that version, so the release refuses to approve it and never puts it in the release folder. The
  old and new file differ only where no founder exists at all.
- **The other seed.** `20260908020000_coaching_seed_klim_spiroski` got the same skip. It is not in the production
  ledger snapshot and it is held, so it is not an applied migration; plan step 4 above decides what happens to it.
- **The rule stands for everything else.** A later migration that needs the same treatment needs its own entry
  here, naming the file, its ledger version and why a new migration could not do the job.
