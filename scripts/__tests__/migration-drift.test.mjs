// scripts/__tests__/migration-drift.test.mjs
//
// Guards for UNI-2757: merged migrations never reached the production database.
//
// Fixture: scripts/db/__fixtures__/prod-ledger-2026-11-23.txt is the production migration ledger as
// read (read-only) on 23/11/2026. Against it the drift script must FAIL, naming the two files whose
// tables are missing in production. The "matching" ledger below is
// worked out here, in the test: the same history as it would be if every file were recorded under its own version.
//
// The ledger fixture is paired with scripts/db/__fixtures__/migration-files-2026-11-23.txt, the exact
// file names in the migrations folder on that day. Tests about that day's state read the frozen list,
// so a migration merged later (with any date in its name) cannot change their answer. Tests about the
// files themselves (lint, replay rule) read the live folder.

import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test, { after } from 'node:test';
import { fileURLToPath } from 'node:url';

import { executedCommands, parseWorkflowYaml, readWorkflowStructure } from '../lib/workflow-yaml.mjs';
import {
  checkIdentity,
  computeDrift,
  didPush,
  DriftInputError,
  dryRunVerdict,
  fingerprint,
  parseApprovals,
  wouldPush,
  lintMigrations,
  replayBlockers,
  parseDbLint,
  parseLintBaseline,
  compareDbLint,
  listMigrationFiles,
  loadMap,
  main as cliMain,
  releasePlan,
  releaseVerdict,
  checkArmed,
  parseLedger,
  verdict,
} from '../db/migration-drift.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const MAP_PATH = join(ROOT, 'scripts/db/migration-ledger-map.json');
const FIXTURE = join(ROOT, 'scripts/db/__fixtures__/prod-ledger-2026-11-23.txt');
const WORKFLOW = join(ROOT, '.github/workflows/db-migrations.yml');

const FILE_LIST = join(ROOT, 'scripts/db/__fixtures__/migration-files-2026-11-23.txt');

const map = loadMap(MAP_PATH);
// The live folder: every lint and replay-rule test reads this, so a new migration is always checked.
const files = listMigrationFiles(join(ROOT, map.migrationsDir));
const todayLedger = parseLedger(readFileSync(FIXTURE, 'utf8'));
const MISSING = ['20261105040000_gates_schema', '20261119090000_portal_projects'];
const FROZEN_NAMES = readFileSync(FILE_LIST, 'utf8').split('\n').map((l) => l.trim()).filter(Boolean);
const FROZEN = new Set(FROZEN_NAMES);

/**
 * The migration files as they stood when the ledger fixture was read (23/11/2026), by exact name.
 * A file added to the folder later is not part of that snapshot, whatever its date. A listed file
 * that has gone is an error, never a smaller snapshot.
 */
function frozenFiles(all) {
  const kept = all.filter((f) => FROZEN.has(f.file));
  if (kept.length !== FROZEN.size) {
    const have = new Set(kept.map((f) => f.file));
    throw new Error(`the frozen file list names files that are not in the migrations folder: ${FROZEN_NAMES.filter((n) => !have.has(n)).join(', ')}`);
  }
  return kept;
}

// Every test that compares files with the frozen ledger (or a ledger derived from it) reads this.
const snapshot = frozenFiles(files);
/** Approvals as production-apply.json holds them: the name, the fingerprint of the SQL that was reviewed, and a result check. */
const CHECK = 'the table exists with row security on';
const approve = (...names) => names.map((file) => ({ file, sha256: fingerprint(snapshot.find((f) => f.file === file)?.sql ?? ''), check: CHECK }));

// The same snapshot as a folder, for runs of the command line tool. The tool reads a folder, so a
// ledger run that read the live folder would change the day main gained a migration.
const FROZEN_DIR = mkdtempSync(join(tmpdir(), 'frozen-migrations-'));
for (const f of snapshot) writeFileSync(join(FROZEN_DIR, `${f.file}.sql`), f.sql);
after(() => rmSync(FROZEN_DIR, { recursive: true, force: true }));

/** Arguments for the tool: a ledger run with no folder named reads the frozen folder. */
function withFrozenDir(argv) {
  return argv.includes('--ledger') && !argv.includes('--dir') ? [...argv, '--dir', FROZEN_DIR] : argv;
}

/**
 * The tool's entry point as every test here calls it. Each ledger in these tests is the frozen one
 * or is derived from it, so a ledger run is given the frozen folder unless the test names another.
 */
const main = (argv, out) => cliMain(withFrozenDir(argv), out);

function capture() {
  const lines = [];
  return { lines, log: (m) => lines.push(String(m)), error: (m) => lines.push(String(m)) };
}

function toText(ledger) {
  return ledger.map((e) => `${e.version} ${e.name ?? ''}`.trim()).join('\n');
}

/** A history that matches the files exactly. Made up for the tests: nothing in this repository changes the real one. */
function matchingLedger() {
  const drift = computeDrift({ files: snapshot, ledger: todayLedger, map });
  const versionOf = new Map(snapshot.map((f) => [f.file, f.version]));
  const orphans = new Set(drift.orphans);
  const kept = todayLedger.filter((e) => !orphans.has(e.version));
  const added = [...drift.mappedApplied, ...drift.held, ...drift.unapplied].map((f) => ({ version: versionOf.get(f), name: f.slice(15) }));
  return [...kept, ...added];
}

// ── The real state ──────────────────────────────────────────────────────────

test('today\'s production ledger: exactly the two missing files are unapplied, and the drift check FAILS', () => {
  const drift = computeDrift({ files: snapshot, ledger: todayLedger, map });
  assert.deepEqual(drift.unapplied, MISSING);
  assert.ok(verdict(drift, 'report').some((w) => w.includes('20261105040000_gates_schema')));
  const out = capture();
  assert.equal(main(['--ledger', FIXTURE], out), 1);
});

test('the seven hand-applied files are recognised under their ledger versions, not reported as missing', () => {
  const drift = computeDrift({ files: snapshot, ledger: todayLedger, map });
  for (const f of [
    '20261016190000_idea_evidence_admission',
    '20261024210000_card_enquiries_feedback',
    '20261024230000_card_owner_seed_phill',
    '20261024090000_alert_delivery_log',
    '20261025100000_card_orders',
    '20261025120000_site_events',
    '20261025200000_card_orders_extra_business',
  ]) {
    assert.ok(drift.mappedApplied.includes(f), `${f} should be applied under another version`);
    assert.ok(!drift.unapplied.includes(f));
  }
});

test('files that cannot be proven applied are HELD, never silently treated as applied', () => {
  const drift = computeDrift({ files: snapshot, ledger: todayLedger, map });
  assert.ok(drift.held.includes('20260908020000_coaching_seed_klim_spiroski'));
  assert.ok(drift.held.includes('20261006000000_public_agent_quota'));
  assert.ok(drift.held.includes('20260807010000_founder_chat_threads'));
  const why = verdict(drift, 'pre-push');
  assert.ok(why.some((w) => w.includes('coaching_seed_klim_spiroski')), 'db push would apply the seed: must block');
});

test('pre-push also blocks on ledger rows with no file, which make `supabase db push` refuse to run', () => {
  const drift = computeDrift({ files: snapshot, ledger: todayLedger, map });
  assert.ok(drift.orphans.length > 100);
  assert.ok(verdict(drift, 'pre-push').some((w) => w.includes('no file')));
});

test('when the history matches the files, report and pre-push both PASS', () => {
  const ledger = matchingLedger();
  const drift = computeDrift({ files: snapshot, ledger, map });
  assert.deepEqual(drift.unapplied, []);
  assert.deepEqual(drift.held, []);
  assert.deepEqual(drift.orphans, []);
  assert.deepEqual(verdict(drift, 'report'), []);
  assert.deepEqual(verdict(drift, 'pre-push'), []);
});

test('with only the two files added report still fails on held files: no false pass', () => {
  const ledger = [...todayLedger, ...MISSING.map((f) => ({ version: f.slice(0, 14), name: f.slice(15) }))];
  const drift = computeDrift({ files: snapshot, ledger, map });
  assert.deepEqual(drift.unapplied, []);
  assert.ok(verdict(drift, 'report').length > 0);
});

test('a brand-new migration file is reported as pending, so a merge that adds one is visible', () => {
  const extra = { file: '20261201000000_new_thing', version: '20261201000000', name: 'new_thing', valid: true };
  const drift = computeDrift({ files: [...snapshot, extra], ledger: matchingLedger(), map });
  assert.deepEqual(drift.unapplied, [extra.file]);
});

test('frozen-ledger tests use the frozen file list: a later-dated and a backdated migration change nothing', () => {
  const later = { file: '20991231235959_added_after_the_snapshot', version: '20991231235959', name: 'added_after_the_snapshot', valid: true, sql: 'select 1;' };
  const backdated = { file: '20260101000000_backdated_from_an_old_branch', version: '20260101000000', name: 'backdated_from_an_old_branch', valid: true, sql: 'select 1;' };
  const grown = [...files, later, backdated];
  assert.deepEqual(frozenFiles(grown).map((f) => f.file), snapshot.map((f) => f.file));
  assert.deepEqual(computeDrift({ files: frozenFiles(grown), ledger: todayLedger, map }).unapplied, MISSING);
  // control: read straight from the grown folder, the same two files do change the result
  const unfrozen = computeDrift({ files: grown, ledger: todayLedger, map }).unapplied;
  assert.ok(unfrozen.includes(later.file) && unfrozen.includes(backdated.file));
});

test('command line ledger runs read the frozen folder, so a migration added later changes nothing', () => {
  assert.deepEqual(listMigrationFiles(FROZEN_DIR).map((f) => f.file), snapshot.map((f) => f.file));
  assert.deepEqual(withFrozenDir(['--ledger', 'x', '--mode', 'report']), ['--ledger', 'x', '--mode', 'report', '--dir', FROZEN_DIR]);
  assert.deepEqual(withFrozenDir(['--ledger', 'x', '--dir', 'elsewhere']), ['--ledger', 'x', '--dir', 'elsewhere'], 'a named folder is kept');
  assert.deepEqual(withFrozenDir(['--lint']), ['--lint'], 'a run with no ledger still reads the live folder');

  const dir = mkdtempSync(join(tmpdir(), 'grown-'));
  try {
    const ledgerFile = join(dir, 'ledger.txt');
    writeFileSync(ledgerFile, toText(matchingLedger().filter((e) => !MISSING.some((f) => f.slice(0, 14) === e.version))));
    const armedFile = join(dir, 'armed.json');
    writeFileSync(armedFile, JSON.stringify({ armed: true, projectRef: map.prodProjectRef, approvedFiles: approve(...MISSING) }));
    const argv = ['--ledger', ledgerFile, '--mode', 'pre-push', '--armed-file', armedFile];
    const out = capture();
    assert.equal(main(argv, out), 0, out.lines.join('\n'));
    assert.match(out.lines.join('\n'), new RegExp(`^files ${FROZEN.size}:`, 'm'));

    // control: the same run against a folder holding one later migration is refused, so the folder matters
    const grown = join(dir, 'migrations');
    mkdirSync(grown);
    for (const f of snapshot) writeFileSync(join(grown, `${f.file}.sql`), f.sql);
    writeFileSync(join(grown, '20991231235959_added_after_the_snapshot.sql'), 'select 1;\n');
    const refused = capture();
    assert.equal(cliMain([...argv, '--dir', grown], refused), 1);
    assert.match(refused.lines.join('\n'), /20991231235959_added_after_the_snapshot is not listed in production-apply\.json approvedFiles/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('every file in the frozen list still exists, so the snapshot cannot silently shrink', () => {
  assert.equal(FROZEN_NAMES.length, 120);
  assert.equal(FROZEN.size, 120, 'no name is listed twice');
  assert.equal(snapshot.length, 120);
  for (const f of MISSING) assert.ok(FROZEN.has(f), `${f} is part of the snapshot`);
  const withoutOne = files.filter((f) => f.file !== MISSING[0]);
  assert.throws(() => frozenFiles(withoutOne), /not in the migrations folder: 20261105040000_gates_schema/);
});

test('a map entry whose ledger version is absent from the ledger does NOT count as applied', () => {
  const dropped = map.mapped[0].ledgerVersion;
  const ledger = todayLedger.filter((e) => e.version !== dropped);
  const drift = computeDrift({ files: snapshot, ledger, map });
  assert.ok(drift.unapplied.includes(map.mapped[0].file));
});

// ── Fail closed on unreadable input ─────────────────────────────────────────

test('an empty or unparseable ledger is an input error (exit 2), never "no drift"', () => {
  assert.throws(() => parseLedger(''), DriftInputError);
  assert.throws(() => parseLedger('   \n'), DriftInputError);
  assert.throws(() => parseLedger('[]'), DriftInputError);
  assert.throws(() => parseLedger('[not json'), DriftInputError);
  assert.throws(() => parseLedger('Error: connection refused'), DriftInputError);
  const dir = mkdtempSync(join(tmpdir(), 'drift-'));
  try {
    const empty = join(dir, 'empty.txt');
    writeFileSync(empty, '');
    const run = spawnSync(process.execPath, [join(ROOT, 'scripts/db/migration-drift.mjs'), '--ledger', empty], { encoding: 'utf8' });
    assert.equal(run.status, 2, run.stdout + run.stderr);
    const missing = spawnSync(process.execPath, [join(ROOT, 'scripts/db/migration-drift.mjs'), '--ledger', join(dir, 'nope.txt')], { encoding: 'utf8' });
    assert.equal(missing.status, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('bad arguments and an empty migrations folder are input errors, never a pass', () => {
  const input = (re) => (e) => e instanceof DriftInputError && re.test(e.message);
  assert.throws(() => cliMain(['--no-such-flag'], capture()), input(/unknown argument --no-such-flag/));
  assert.throws(() => cliMain(['--ledger', FIXTURE, '--mode', 'apply'], capture()), input(/unknown mode apply/));
  assert.throws(() => cliMain(['--ledger'], capture()), input(/--ledger needs a value/));
  assert.throws(() => cliMain([], capture()), input(/--ledger <file> is required/));
  const dir = mkdtempSync(join(tmpdir(), 'empty-migrations-'));
  try {
    assert.throws(() => cliMain(['--lint', '--dir', dir], capture()), input(/no migration files found/));
    assert.throws(() => cliMain(['--ledger', FIXTURE, '--dir', dir], capture()), input(/no migration files found/));
    // the command itself turns an input error into exit 2, not 0 or 1
    const run = spawnSync(process.execPath, [join(ROOT, 'scripts/db/migration-drift.mjs'), '--lint', '--dir', dir], { encoding: 'utf8' });
    assert.equal(run.status, 2, run.stdout + run.stderr);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('parseLedger reads the CLI table, JSON and name lines to the same versions', () => {
  const table = [
    '   Local          | Remote         | Time (UTC)          ',
    '  ----------------|----------------|---------------------',
    '   20260309000000 | 20260309000000 | 2026-03-09 00:00:00 ',
    '                  | 001            | 001                 ',
    '   20261119090000 |                | 2026-11-19 09:00:00 ',
  ].join('\n');
  assert.deepEqual(parseLedger(table).map((e) => e.version), ['20260309000000', '001']);
  // the CLI's own output: code-span cells, "` `" for empty, with or without outer pipes (makeTable + glamour)
  const markdown = [
    '|Local|Remote|Time (UTC)|',
    '|-|-|-|',
    '|`20260309000000`|`20260309000000`|`2026-03-09 00:00:00`|',
    '|` `|`001`|`001`|',
    '|`20261119090000`|` `|`2026-11-19 09:00:00`|',
  ].join('\n');
  assert.deepEqual(parseLedger(markdown).map((e) => e.version), ['20260309000000', '001'], 'reads Remote, not Local, with outer pipes');
  const rendered = [
    '                                                    ',
    '    Local            | Remote           | Time (UTC)            ',
    '  -------------------|------------------|---------------------- ',
    '    `20260309000000` | `20260309000000` | `2026-03-09 00:00:00` ',
    '    ` `              | `001`            | `001`                 ',
    '    `20261119090000` | ` `              | `2026-11-19 09:00:00` ',
  ].join('\n');
  assert.deepEqual(parseLedger(rendered).map((e) => e.version), ['20260309000000', '001'], 'reads Remote without outer pipes');
  assert.throws(() => parseLedger('|`20260309000000`|`20260309000000`|`x`|'), DriftInputError, 'a table with no header is refused');
  assert.deepEqual(parseLedger('[{"version":"20260309000000","name":"a"},"001 b"]').map((e) => e.version), ['20260309000000', '001']);
  assert.deepEqual(parseLedger('20260309000000 a\n001 b').map((e) => e.name), ['a', 'b']);
});

// ── Lint and the map ────────────────────────────────────────────────────────

test('the committed files and map lint clean', () => {
  assert.deepEqual(lintMigrations(files, map), []);
});

test('lint catches a bad name, a duplicate version, a map entry for a missing file and a clash with a real version', () => {
  const bad = [...files, { file: 'Bad Name', valid: false }, { file: '20261105040000_dup', version: '20261105040000', name: 'dup', valid: true }];
  const problems = lintMigrations(bad, {
    ...map,
    mapped: [...map.mapped, { file: 'no_such_file', ledgerVersion: '20990101000000' }, { file: files[0].file, ledgerVersion: files[1].version }],
  });
  assert.ok(problems.some((p) => p.includes('Bad Name')));
  assert.ok(problems.some((p) => p.includes('also used by')));
  assert.ok(problems.some((p) => p.includes('no_such_file')));
  assert.ok(problems.some((p) => p.includes('also a real file version')));
});

test('replay rule: a DO block that reads application rows may not abort on missing data', () => {
  const seedRaises = [
    'do $$ declare v uuid; begin',
    '  select founder_id into v from public.crm_contacts limit 1;',
    "  if v is null then raise exception 'no founder'; end if;",
    'end $$;',
  ].join('\n');
  const seedBareRaise = "do $x$ declare n int; begin select count(*) into n from (select id from auth.users) u; if n = 0 then raise 'none'; end if; end $x$;";
  const seedSkips = [
    'do $$ declare v uuid; begin',
    '  select founder_id into v from public.crm_contacts limit 1;',
    "  if v is null then raise notice 'skipped'; return; end if;",
    '  -- a comment that says raise exception is not code',
    'end $$;',
  ].join('\n');
  const schemaGuard = "do $$ declare n int; begin select count(*) into n from pg_catalog.pg_class where relname = 'x'; if n > 0 then raise exception 'exists'; end if; end $$;";
  const functionBody = "create function public.f() returns void language plpgsql as $$ begin raise exception 'runtime check'; end $$;";
  assert.equal(replayBlockers(seedRaises).length, 1);
  assert.equal(replayBlockers(seedBareRaise).length, 1);
  assert.deepEqual(replayBlockers(seedSkips), []);
  assert.deepEqual(replayBlockers(schemaGuard), []);
  assert.deepEqual(replayBlockers(functionBody), []);
  // forms a narrower rule would miss: an unqualified table, an EXISTS test, a second DO block after a clean one
  const unqualified = "do $$ declare v uuid; begin select founder_id into v from crm_contacts limit 1; if v is null then raise exception 'x'; end if; end $$;";
  const existsTest = "do $$ begin if not exists (select 1 from public.crm_leads) then raise exception 'x'; end if; end $$;";
  const secondBlock = `${schemaGuard}\n\n${seedRaises}`;
  assert.equal(replayBlockers(unqualified).length, 1);
  assert.equal(replayBlockers(existsTest).length, 1);
  assert.deepEqual(replayBlockers(secondBlock).map((p) => p.slice(0, 18)), ['DO block at line 3']);
  // a table name inside a string or comment is not a read
  const quoted = "do $$ declare n int; begin select count(*) into n from pg_class; -- from public.crm_contacts\n if n < 0 then raise exception 'missing from public.crm_contacts'; end if; end $$;";
  assert.deepEqual(replayBlockers(quoted), []);
  // a conflict guard after the empty-database skip is allowed; the same guard before it is not
  const skipThenGuard = "do $$ declare n int; begin select count(*) into n from public.crm_leads; if n = 0 then raise notice 'empty'; return; end if; if n > 1 then raise exception 'conflict'; end if; end $$;";
  const guardThenSkip = "do $$ declare n int; begin select count(*) into n from public.crm_leads; if n > 1 then raise exception 'conflict'; end if; if n = 0 then raise notice 'empty'; return; end if; end $$;";
  assert.deepEqual(replayBlockers(skipThenGuard), []);
  assert.equal(replayBlockers(guardThenSkip).length, 1);
  const problems = lintMigrations([...files, { file: '20990101000000_seed', version: '20990101000000', name: 'seed', valid: true, sql: seedRaises }], map);
  assert.ok(problems.some((p) => p.startsWith('20990101000000_seed.sql: DO block at line 1 reads public.crm_contacts')));
});

// A DO block with no table read that can abort: the replay rule must leave it alone.
const abortsAfter = (stmt) => `do $$ declare v numeric; w numeric; t text; begin ${stmt} if v is null then raise exception 'x'; end if; end $$;`;

test('replay rule: FROM inside an expression or before a function call is not read as a table', () => {
  for (const stmt of [
    'v := extract(epoch from now());',
    'select extract(epoch from now()) into v;',
    'v := extract(dow from current_date);',
    'v := extract(epoch from w_started_at);',
    'v := length(substring(current_user from t));',
    'v := length(trim(both from current_user));',
    'v := length(overlay(current_user placing t from v));',
    'if v is distinct from w then v := 2; end if;',
    'if v is not distinct from w then v := 2; end if;',
    'select count(*) into v from unnest(array[1, 2]) as u;',
    'select count(*) into v from generate_series(1, 3) g;',
    'select count(*) into v from public.some_function(1) f;',
    'select count(*) into v from pg_class c cross join lateral unnest(array[1]) u;',
    'select count(*) into v from pg_class c join lateral (select 1) s on true;',
    'revoke all on schema public from anon;',
    'if w is null then revoke select on all tables in schema public from anon; end if;',
  ]) {
    assert.deepEqual(replayBlockers(abortsAfter(stmt)), [], stmt);
  }
});

test('replay rule: a real table read is still a blocker next to expression FROMs', () => {
  for (const [stmt, table] of [
    ['select extract(epoch from now()) into v from public.crm_contacts;', 'public.crm_contacts'],
    ['select extract(epoch from (select max(created_at) from public.crm_leads)) into v;', 'public.crm_leads'],
    ['select length(trim(both from (select name from crm_leads limit 1))) into v;', 'crm_leads'],
    ['select count(*) into v from unnest(array[1]) u join public.crm_contacts c on true;', 'public.crm_contacts'],
    ['select count(*) into v from pg_class k cross join lateral (select 1 from public.crm_leads) s;', 'public.crm_leads'],
    ['select count(*) into v from only public.crm_contacts;', 'public.crm_contacts'],
    ['select count(*) into v from "public"."crm_contacts";', '"public"."crm_contacts"'],
    ['v := count(*) from public.crm_contacts;', 'public.crm_contacts'],
    ['perform 1 from public.crm_contacts;', 'public.crm_contacts'],
    ['if v is distinct from w then select count(*) into v from public.crm_leads; end if;', 'public.crm_leads'],
    ['delete from public.crm_contacts where false;', 'public.crm_contacts'],
    ['revoke all on schema public from anon; select count(*) into v from public.crm_contacts;', 'public.crm_contacts'],
  ]) {
    const problems = replayBlockers(abortsAfter(stmt));
    assert.equal(problems.length, 1, stmt);
    assert.ok(problems[0].includes(`reads ${table} and`), `${stmt} -> ${problems[0]}`);
  }
  // real SQL: the committed card owner seed, with its empty-database skip turned back into an abort
  const seed = files.find((f) => f.file === '20261024230000_card_owner_seed_phill').sql;
  const aborting = seed.replace(/raise notice '[^']*';\s*return;/i, "raise exception 'no founder';");
  assert.notEqual(aborting, seed, 'the skip was found and replaced');
  assert.deepEqual(replayBlockers(seed), []);
  assert.equal(replayBlockers(aborting).length, 1);
  assert.ok(replayBlockers(aborting)[0].includes('reads public.crm_leads and'));
});

test('replay rule: every table in a FROM list is read, not only the first', () => {
  for (const [stmt, table] of [
    ['select count(*) into v from pg_catalog.pg_class, public.crm_leads;', 'public.crm_leads'],
    ['select count(*) into v from pg_class c, pg_namespace n, crm_leads l where c.oid = n.oid;', 'crm_leads'],
    ['select count(*) into v from unnest(array[1, 2]) u, public.crm_leads;', 'public.crm_leads'],
    ['select count(*) into v from (select 1) s, public.crm_leads l;', 'public.crm_leads'],
    ['select count(*) into v from pg_class c join pg_namespace n on c.relnamespace in (1, 2), public.crm_leads;', 'public.crm_leads'],
    ['if exists (select 1 from pg_class, public.crm_leads) then v := 1; end if;', 'public.crm_leads'],
    ['v := count(*) from pg_class, public.crm_leads;', 'public.crm_leads'],
    ['update pg_temp.scratch set n = 1, m = 2 from pg_class c, public.crm_leads l;', 'public.crm_leads'],
    // a parenthesised join: the first table inside the parentheses is a table too
    ['select count(*) into v from (public.crm_contacts c join pg_class k on true);', 'public.crm_contacts'],
    ['select count(*) into v from ((public.crm_contacts c cross join pg_class k) cross join pg_namespace n);', 'public.crm_contacts'],
    ['select count(*) into v from pg_class c join (public.crm_leads l join pg_type t on true) on true;', 'public.crm_leads'],
    // DELETE and MERGE name the tables they read after USING
    ['delete from pg_catalog.pg_description using public.crm_leads l where false;', 'public.crm_leads'],
    ['delete from pg_catalog.pg_description using pg_class c, public.crm_leads l where false;', 'public.crm_leads'],
    ['merge into pg_catalog.pg_description d using public.crm_leads l on false when matched then do nothing;', 'public.crm_leads'],
  ]) {
    const problems = replayBlockers(abortsAfter(stmt));
    assert.equal(problems.length, 1, stmt);
    assert.ok(problems[0].includes(`reads ${table} and`), `${stmt} -> ${problems[0]}`);
  }
  // the other commas in a statement are not table lists, and a list of catalog tables is still a schema guard
  for (const stmt of [
    'select count(*) into v from pg_class c, pg_namespace n;',
    'select count(*) into v from pg_class c, information_schema.tables t, unnest(array[1]) u;',
    'select c.oid, n.oid into v, w from pg_class c, pg_namespace n;',
    'select count(*), max(oid) into v, w from pg_class group by relkind, relname order by relkind, relname limit 1;',
    'select count(*) into v from pg_class where relkind in (t, t) and relname in (t, t);',
    'select count(*) into v from pg_class c join pg_namespace n using (oid);',
    "select count(*) into v from pg_class c join pg_namespace n on c.reloptions && array['a', 'b'];",
    'select count(*) into v from pg_class c join (pg_namespace n join pg_type t on true) on true;',
    'select oid from pg_class into v, w;',
    'insert into public.audit_log (a, b) select 1, 2 from pg_class on conflict (a) do update set a = 1, b = 2;',
    'delete from pg_catalog.pg_description d using pg_class c join pg_namespace n using (oid) where false;',
    'execute t using v, w;',
    'for r in select c.oid from pg_class c, pg_namespace n loop v := 1; end loop;',
  ]) {
    assert.deepEqual(replayBlockers(abortsAfter(stmt)), [], stmt);
  }
});

test('every committed migration file was read, so the replay rule saw real SQL', () => {
  assert.ok(files.length > 100);
  assert.ok(files.every((f) => typeof f.sql === 'string' && f.sql.length > 0));
});

// ── Schema lint baseline ────────────────────────────────────────────────────

const LINT_FIXTURE = join(ROOT, 'scripts/db/__fixtures__/db-lint-2026-11-23.txt');
const BASELINE_PATH = join(ROOT, 'scripts/db/lint-baseline.json');
const KNOWN_FOUR = [
  'public.get_video_pipeline_stats|42703|column "cnt" does not exist',
  'public.match_business_docs|42703|column p.body does not exist',
  'public.erase_lead_alert_data|42P01|relation "public.agent_actions" does not exist',
  'public.erase_lead_alert_data_for_email|42P01|relation "public.agent_actions" does not exist',
];
const keyOf = (e) => `${e.function}|${e.sqlState}|${e.message}`;

test('db lint: the exact four known errors (real CI output) pass against the committed baseline', () => {
  const found = parseDbLint(readFileSync(LINT_FIXTURE, 'utf8'));
  const baseline = parseLintBaseline(readFileSync(BASELINE_PATH, 'utf8'));
  assert.deepEqual(found.map(keyOf), KNOWN_FOUR, 'warnings are ignored, the four errors are read');
  assert.deepEqual(baseline.map(keyOf), KNOWN_FOUR);
  assert.ok(baseline.every((e) => e.ticket === 'UNI-3531' && e.reason.length > 0));
  assert.deepEqual(compareDbLint(found, baseline), []);
  assert.equal(main(['--db-lint', LINT_FIXTURE], capture()), 0);
});

test('db lint: a planted new error fails, by name', () => {
  const baseline = parseLintBaseline(readFileSync(BASELINE_PATH, 'utf8'));
  const found = [...parseDbLint(readFileSync(LINT_FIXTURE, 'utf8')), { function: 'public.new_fn', sqlState: '42703', message: 'column x does not exist' }];
  const why = compareDbLint(found, baseline);
  assert.deepEqual(why, ['new schema lint error (not in lint-baseline.json): public.new_fn 42703 column x does not exist']);
  // the same error text on a different function is still new: the key is exact
  const moved = [...parseDbLint(readFileSync(LINT_FIXTURE, 'utf8')), { function: 'public.other_fn', sqlState: '42703', message: 'column "cnt" does not exist' }];
  assert.equal(compareDbLint(moved, baseline).length, 1);
  const dir = mkdtempSync(join(tmpdir(), 'dblint-'));
  try {
    const f = join(dir, 'lint.txt');
    const planted = readFileSync(LINT_FIXTURE, 'utf8').replace(/\]\s*$/, ',{"function":"public.new_fn","issues":[{"level":"error","message":"boom","sqlState":"XX000"}]}]');
    writeFileSync(f, planted);
    assert.equal(main(['--db-lint', f], capture()), 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('db lint: a stale baseline entry (its error no longer occurs) fails, so the baseline shrinks', () => {
  const baseline = parseLintBaseline(readFileSync(BASELINE_PATH, 'utf8'));
  const fixed = parseDbLint(readFileSync(LINT_FIXTURE, 'utf8')).filter((e) => e.function !== 'public.match_business_docs');
  const why = compareDbLint(fixed, baseline);
  assert.equal(why.length, 1);
  assert.ok(why[0].startsWith('stale baseline entry, the error no longer occurs: public.match_business_docs'));
  // a clean lint with the four entries still listed fails four times
  assert.equal(compareDbLint(parseDbLint('Linting schema: public\nNo schema errors found\n'), baseline).length, 4);
});

test('db lint: unreadable output and loose baseline entries are input errors, never a pass', () => {
  assert.throws(() => parseDbLint(''), DriftInputError);
  assert.throws(() => parseDbLint('Connecting to local database...\nerror: connection refused'), DriftInputError);
  assert.throws(() => parseDbLint('[ not json'), DriftInputError);
  const entry = { function: 'public.f', sqlState: '42703', message: 'm', reason: 'r', ticket: 'UNI-1' };
  const bad = (e) => JSON.stringify({ entries: [{ ...entry, ...e }] });
  assert.equal(parseLintBaseline(bad({})).length, 1);
  for (const e of [{ function: '*' }, { function: 'public.*' }, { function: 'f' }, { message: '%' }, { message: 'column * does not exist' }, { sqlState: '' }, { sqlState: 'all' }, { reason: '' }, { ticket: 'UNI-TBD' }]) {
    assert.throws(() => parseLintBaseline(bad(e)), DriftInputError, JSON.stringify(e));
  }
  assert.throws(() => parseLintBaseline(JSON.stringify({ entries: [entry, entry] })), DriftInputError);
  assert.throws(() => parseLintBaseline('{}'), DriftInputError);
});

// ── Production identity ─────────────────────────────────────────────────────

test('identity passes for the production ref and history, and fails for another ref, a missing ref or a thin history', () => {
  assert.deepEqual(checkIdentity({ linkedRef: `${map.prodProjectRef}\n`, ledger: todayLedger, map }), []);
  assert.ok(checkIdentity({ linkedRef: 'xgqwfwqumliuguzhshwv', ledger: todayLedger, map }).length > 0);
  assert.ok(checkIdentity({ linkedRef: '', ledger: todayLedger, map }).length > 0);
  assert.ok(checkIdentity({ linkedRef: undefined, ledger: todayLedger, map }).length > 0);
  assert.ok(checkIdentity({ linkedRef: map.prodProjectRef, ledger: [{ version: '20260309000000', name: null }], map }).length > 0);
});

test('identity still passes on a history that matches the files', () => {
  assert.deepEqual(checkIdentity({ linkedRef: map.prodProjectRef, ledger: matchingLedger(), map }), []);
});

// ── The arming switch ───────────────────────────────────────────────────────

test('the arming switch logic: only an exact armed + matching ref passes, in either file state', () => {
  // Deliberately NOT pinned to the committed value: arming is a reviewed commit that flips the file,
  // and a test that required `false` forever would make that commit fail its own required check.
  assert.deepEqual(checkArmed({ armed: { armed: true, projectRef: map.prodProjectRef }, map }), []);
  assert.ok(checkArmed({ armed: { armed: false, projectRef: map.prodProjectRef }, map }).length > 0);
  assert.ok(checkArmed({ armed: { armed: 'true', projectRef: map.prodProjectRef }, map }).length > 0);
  assert.ok(checkArmed({ armed: { armed: true, projectRef: 'other' }, map }).length > 0);
  assert.ok(checkArmed({ armed: null, map }).length > 0);
  assert.ok(checkArmed({ armed: { projectRef: map.prodProjectRef }, map }).length > 0);
});

test('the CLI arming check reads the file it is given: armed passes, disarmed fails, unreadable fails', () => {
  const dir = mkdtempSync(join(tmpdir(), 'armed-'));
  try {
    const on = join(dir, 'on.json');
    const off = join(dir, 'off.json');
    writeFileSync(on, JSON.stringify({ armed: true, projectRef: map.prodProjectRef, approvedFiles: [] }));
    writeFileSync(off, JSON.stringify({ armed: false, projectRef: map.prodProjectRef }));
    assert.equal(main(['--require-armed', '--armed-file', on], capture()), 0);
    assert.equal(main(['--require-armed', '--armed-file', off], capture()), 1);
    assert.throws(() => main(['--require-armed', '--armed-file', join(dir, 'absent.json')], capture()));
    writeFileSync(on, JSON.stringify({ armed: true, projectRef: map.prodProjectRef }));
    assert.throws(() => main(['--require-armed', '--armed-file', on], capture()), DriftInputError, 'armed with no approvedFiles list is refused');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('arming once never approves a later migration: pre-push refuses every pending file not in approvedFiles', () => {
  const later = { file: '20261201000000_later_change', version: '20261201000000', name: 'later_change', valid: true };
  const ledger = matchingLedger().filter((e) => !MISSING.some((f) => f.slice(0, 14) === e.version));
  const drift = computeDrift({ files: [...snapshot, later], ledger, map });
  assert.deepEqual(drift.unapplied, [...MISSING, later.file]);
  // approval names the two reviewed files only: the later migration is refused by name
  const why = verdict(drift, 'pre-push', MISSING);
  assert.deepEqual(why, [`not approved for this apply: ${later.file} is not listed in production-apply.json approvedFiles`]);
  assert.equal(verdict(drift, 'pre-push', []).length, 3, 'an empty list approves nothing');
  assert.deepEqual(verdict(drift, 'pre-push', [...MISSING, later.file]), []);

  // the CLI reads approvedFiles from the arming file; an absent or malformed list is refused
  const dir = mkdtempSync(join(tmpdir(), 'approved-'));
  try {
    const ledgerFile = join(dir, 'ledger.txt');
    writeFileSync(ledgerFile, toText(matchingLedger().filter((e) => !MISSING.some((f) => f.slice(0, 14) === e.version))));
    const write = (name, body) => { const f = join(dir, name); writeFileSync(f, JSON.stringify({ armed: true, projectRef: map.prodProjectRef, ...body })); return f; };
    const run = (armedFile) => main(['--ledger', ledgerFile, '--mode', 'pre-push', '--armed-file', armedFile], capture());
    assert.equal(run(write('both.json', { approvedFiles: approve(...MISSING) })), 0);
    assert.equal(run(write('one.json', { approvedFiles: approve(MISSING[0]) })), 1);
    assert.throws(() => run(write('none.json', {})), DriftInputError);
    assert.throws(() => run(write('bad.json', { approvedFiles: 'all' })), DriftInputError);
    assert.throws(() => run(join(dir, 'absent.json')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('report mode fails on a ledger row with no file, so the post-push check cannot pass over drift', () => {
  const ledger = [...matchingLedger(), { version: '99999999999999', name: 'unknown' }];
  const drift = computeDrift({ files: snapshot, ledger, map });
  assert.deepEqual(drift.orphans, ['99999999999999']);
  assert.ok(verdict(drift, 'report').some((w) => w.includes('99999999999999')));
  const dir = mkdtempSync(join(tmpdir(), 'orphan-'));
  try {
    const f = join(dir, 'ledger.txt');
    writeFileSync(f, toText(ledger));
    assert.equal(main(['--ledger', f, '--mode', 'report'], capture()), 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the committed arming file carries an approvedFiles list', () => {
  const armed = JSON.parse(readFileSync(join(ROOT, 'scripts/db/production-apply.json'), 'utf8'));
  assert.ok(Array.isArray(armed.approvedFiles));
});

// Arming with an empty approvedFiles list approves nothing, so a step that only says "set armed" leaves the apply refusing.
// The check is on the instruction sentence itself: the sentence that tells the reader to set armed must also tell
// them to list the files in "approvedFiles". A mention of approvedFiles in a later, explanatory sentence does not count.
const ARMING = /"armed"`?:?\s*(?:to\s*)?`?true/;
const LISTS_FILES = /\blist\b[^.;]*`"approvedFiles"`/;
const sentences = (text) => text.replace(/\s*\n\s*/g, ' ').split(/;\s+|\.(?:\*\*)?\s+(?=[A-Z(])/);
const armingInstructions = (text) => sentences(text).filter((s) => ARMING.test(s));
const armingProblems = (text) => armingInstructions(text).filter((s) => !LISTS_FILES.test(s)).map((s) => `an arming instruction does not tell the reader to list the files in "approvedFiles": ${s.trim().slice(0, 200)}`);

test('every arming instruction names approvedFiles as well as armed', () => {
  const docs = ['scripts/nexus-runner/README.md', 'docs/runbooks/db-migrations.md'].map((doc) => [doc, readFileSync(join(ROOT, doc), 'utf8')]);
  for (const [doc, text] of docs) {
    assert.ok(armingInstructions(text).length >= 1, `${doc}: no arming instruction found, so this check would prove nothing`);
    assert.deepEqual(armingProblems(text), [], doc);
  }
  // planted defects on the real files: the instruction loses its approvedFiles step while a later sentence still mentions the list
  for (const [doc, text] of docs) {
    const weakened = text.replace(/(\blist\s+every\s+(?:migration\s+)?file\s+the\s+apply\s+may\s+run\s+in\s+)`"approvedFiles"`/, '$1the arming list');
    assert.notEqual(weakened, text, `${doc}: the planted defect did not change the file`);
    const explained = `${weakened}\n\nEach later migration needs its own reviewed change to \`approvedFiles\`.\n`;
    assert.equal(armingProblems(explained).length, 1, `${doc}: an instruction without its approvedFiles step must be rejected`);
  }
  // controls on small samples: found and rejected, found and accepted, not an instruction at all
  assert.equal(armingProblems('1. Set `"armed": true` in the file and merge it.\n\n2. Unrelated step.').length, 1);
  assert.equal(armingProblems('Set `"armed": true` and merge it. The plan step refuses a file that `"approvedFiles"` does not list.').length, 1);
  assert.deepEqual(armingProblems('Change `"armed"` to `true`, and list the files in `"approvedFiles"`.'), []);
  assert.equal(armingInstructions('While `armed` is false the job stops.').length, 0);
});

test('lint refuses a file mapped twice (the later entry would silently win)', () => {
  const problems = lintMigrations(files, { ...map, mapped: [...map.mapped, { file: map.mapped[0].file, ledgerVersion: '20990101000001' }] });
  assert.ok(problems.some((p) => p === `map: ${map.mapped[0].file} is mapped more than once`));
});

test('a held file verified missing in production is applied only after a reviewed map change', () => {
  const target = '20260807010000_founder_chat_threads';
  const repaired = matchingLedger().filter((e) => e.version !== target.slice(0, 14));
  const stillHeld = computeDrift({ files: snapshot, ledger: repaired, map });
  assert.deepEqual(stillHeld.held, [target]);
  assert.ok(verdict(stillHeld, 'pre-push').length > 0, 'while held, db push is blocked');

  const released = { ...map, held: map.held.filter((h) => h.file !== target) };
  const drift = computeDrift({ files: snapshot, ledger: repaired, map: released });
  assert.deepEqual(drift.unapplied, [target]);
  assert.deepEqual(verdict(drift, 'pre-push'), [], 'after the reviewed map change, pre-push passes and db push applies it');
});

// ── The release folder ──────────────────────────────────────────────────────

const stop = (v) => `-- Version ${v} is already in the production history. This placeholder must never run.\ndo $$ begin raise exception 'placeholder for ${v} must never run'; end $$;\n`;
const stops = todayLedger.map((e) => ({ name: `${e.version}_already_recorded.sql`, sql: stop(e.version) }));
const real = (file) => ({ name: `${file}.sql`, sql: snapshot.find((f) => f.file === file).sql });
const byName = (list) => [...list].sort((a, b) => a.name.localeCompare(b.name));

test('the release folder is a stop file for every recorded version plus the approved SQL, file for file and byte for byte', () => {
  const plan = releasePlan({ files: snapshot, ledger: todayLedger, map, approved: approve(MISSING[1]) });
  assert.deepEqual(plan.why, []);
  assert.deepEqual(plan.apply, [MISSING[1]]);
  // the whole folder, names and contents: an extra file, an empty one, a swapped one or a stop that is only a comment all fail here
  assert.deepEqual(byName(plan.staged), byName([...stops, real(MISSING[1])]));
  assert.ok(real(MISSING[1]).sql.length > 100, 'the approved file is not empty, so the comparison means something');
  assert.deepEqual([...plan.leftOut].sort(), [MISSING[0], ...map.held.map((h) => h.file)].sort(), 'every file left out is named');
  // some recorded versions do have a file here: their own SQL must not be in the folder
  assert.ok(snapshot.filter((f) => todayLedger.some((e) => e.version === f.version)).length > 50);
});

test('approving nothing puts nothing but stop files in the folder', () => {
  const plan = releasePlan({ files: snapshot, ledger: todayLedger, map, approved: [] });
  assert.deepEqual([plan.why, plan.apply], [[], []]);
  assert.deepEqual(byName(plan.staged), byName(stops));
});

test('an approval is refused, never skipped, unless its file is waiting and unchanged', () => {
  const why = (approved, ledger = todayLedger) => releasePlan({ files: snapshot, ledger, map, approved }).why;
  const recorded = snapshot.find((f) => todayLedger.some((e) => e.version === f.version)).file;
  const elsewhere = map.mapped.find((m) => todayLedger.some((e) => e.version === m.ledgerVersion) && !todayLedger.some((e) => e.version === m.file.slice(0, 14)));
  assert.deepEqual(why(approve(map.held[0].file)), [`approved file is still held in migration-ledger-map.json: ${map.held[0].file}`]);
  assert.deepEqual(why(approve('20990101000000_nothing')), ['approved file does not exist: 20990101000000_nothing']);
  assert.deepEqual(why(approve(recorded)), [`approved file is already in the production history, take it off approvedFiles: ${recorded}`]);
  assert.deepEqual(why(approve(elsewhere.file)), [`approved file is already in the production history as ${elsewhere.ledgerVersion}, take it off approvedFiles: ${elsewhere.file}`]);
  assert.deepEqual(why([{ file: MISSING[1], sha256: fingerprint('select 1;'), check: CHECK }]), [`approved file has changed since it was approved: ${MISSING[1]}`]);
});

test('one bad approval refuses the whole list, and says what is wrong with it', () => {
  const [good, other] = approve(...MISSING);
  assert.deepEqual(parseApprovals({ approvedFiles: [good, other] }), [good, other]);
  assert.deepEqual(parseApprovals({ approvedFiles: [] }), []);
  const SHAPE = 'must hold exactly "file", "sha256" and "check"';
  const NAME = 'needs a "file" that is a migration name without .sql';
  const PRINT = 'needs a "sha256" that is the fingerprint --approval prints';
  const RESULT = 'needs a "check" of one line, 10 to 300 characters, saying how to see that the file did its work';
  const { check: _check, ...noCheck } = other;
  const { sha256: _sha, ...noPrint } = other;
  // `other` is a different file from `good`, and each entry has one thing wrong, so only the rule named can refuse it
  const bad = {
    'a bare name': [MISSING[1], SHAPE], nothing: [null, SHAPE], 'a number': [7, SHAPE], 'a list': [[other], SHAPE],
    'no fingerprint': [noPrint, SHAPE], 'no check': [noCheck, SHAPE], 'an extra field': [{ ...other, note: 'x' }, SHAPE],
    'a path': [{ ...other, file: `../${other.file}` }, NAME], 'an ending': [{ ...other, file: `${other.file}.sql` }, NAME], 'a name in a list': [{ ...other, file: [other.file] }, NAME],
    'a short fingerprint': [{ ...other, sha256: 'abc' }, PRINT], 'a long fingerprint': [{ ...other, sha256: `${other.sha256}0` }, PRINT],
    'a capital fingerprint': [{ ...other, sha256: 'A'.repeat(64) }, PRINT], 'a fingerprint in a list': [{ ...other, sha256: [other.sha256] }, PRINT],
    'an empty check, as printed': [{ ...other, check: '' }, RESULT], 'a check of spaces': [{ ...other, check: ' '.repeat(20) }, RESULT], 'a check of two lines': [{ ...other, check: `${CHECK}\n${CHECK}` }, RESULT],
    'a check in a list': [{ ...other, check: [CHECK] }, RESULT], 'a check that is too long': [{ ...other, check: 'x'.repeat(301) }, RESULT],
  };
  for (const [label, [entry, words]] of Object.entries(bad)) {
    assert.throws(() => parseApprovals({ approvedFiles: [good, entry] }), (e) => e instanceof DriftInputError && e.message === `approvedFiles entry 2 ${words}: the whole list is refused`, label);
  }
  assert.throws(() => parseApprovals({ approvedFiles: [good, good] }), (e) => e.message === `approvedFiles lists ${good.file} more than once: the whole list is refused`);
  for (const armed of [null, 'x', {}, { approvedFiles: 'all' }]) assert.throws(() => parseApprovals(armed), DriftInputError);
});

// The exact words of Supabase CLI 2.122.0, as printed in a full practice release on a throwaway database.
const DRY = (...names) => `DRY RUN: migrations will *not* be pushed to the database.\nConnecting to remote database...\nWould push these migrations:\n${names.map((n) => ` • ${n}.sql\n`).join('')}Finished supabase db push.\n`;
const PUSH = (...names) => `Connecting to remote database...\nDo you want to push these migrations to the remote database?\n${names.map((n) => ` • ${n}.sql\n`).join('')} [Y/n] \n${names.map((n) => `Applying migration ${n}.sql...\n`).join('')}Finished supabase db push.\n`;

test('the dry run must list the plan, file for file', () => {
  const plan = releasePlan({ files: snapshot, ledger: todayLedger, map, approved: approve(MISSING[1]) });
  assert.deepEqual(wouldPush(DRY(...MISSING)), MISSING);
  assert.deepEqual(dryRunVerdict({ plan, output: DRY(MISSING[1]) }), []);
  assert.deepEqual(dryRunVerdict({ plan, output: DRY(...MISSING) }), [`the dry run would apply a file nobody approved: ${MISSING[0]}`]);
  assert.deepEqual(dryRunVerdict({ plan, output: 'Remote database is up to date.\n' }), [`the dry run would not apply an approved file: ${MISSING[1]}`]);
  const none = releasePlan({ files: snapshot, ledger: todayLedger, map, approved: [] });
  assert.deepEqual(dryRunVerdict({ plan: none, output: 'Remote database is up to date.\n' }), []);
  const UNREAD = 'the dry run output names no file and does not say the database is up to date: it cannot be read';
  for (const output of ['something else', 'Remote database is not up to date.\n', 'Local database is up to date.\n', 'Is it up to date?']) assert.deepEqual(dryRunVerdict({ plan: none, output }), [UNREAD], output);
  assert.deepEqual(dryRunVerdict({ plan, output: DRY(MISSING[1], MISSING[1]) }), [`the dry run names a file more than once: ${MISSING[1]}`]);
  assert.deepEqual(dryRunVerdict({ plan, output: `${DRY(MISSING[1])}Remote database is up to date.\n` }), ['the dry run output names files and also says the database is up to date: it cannot be read']);
});

test('after the push: OK means the push succeeded, applied the approved file, and no other version came or went', () => {
  const check = (after, output = PUSH(MISSING[1]), result = 'success') => releaseVerdict({ files: snapshot, before: todayLedger, after, map, approved: approve(MISSING[1]), output, result });
  const added = { version: MISSING[1].slice(0, 14), name: null };
  assert.deepEqual(didPush(PUSH(...MISSING)), MISSING);
  assert.deepEqual(check([...todayLedger, added]), []);
  assert.deepEqual(check(todayLedger), [`approved and not recorded in the history: ${MISSING[1]}`]);
  assert.deepEqual(check([...todayLedger, added], 'Finished supabase db push.\n'), [`in the history, but the push output does not show who put it there, look at the database: ${MISSING[1]}`]);
  assert.deepEqual(check([...todayLedger, added], PUSH(MISSING[1], '001_already_recorded')), ['the push started a stop file, which changes nothing, so the history had lost a version by then: 001_already_recorded']);
  for (const other of [MISSING[0], '002_somebody_else', '99990101000000_already_recorded']) assert.deepEqual(check([...todayLedger, added], PUSH(MISSING[1], other)), [`the push started a file nobody approved: ${other}`], 'a line that says a file was started is reported as a start, not as a file that ran');
  assert.deepEqual(check([...todayLedger, added], PUSH(MISSING[1], MISSING[1])), [`the push names a file more than once: ${MISSING[1]}`]);
  assert.deepEqual(check([...todayLedger, added], PUSH(MISSING[1]).replace('Finished supabase db push.\n', '')), ['the push output does not say that it finished: it cannot be read']);
  assert.deepEqual(check([...todayLedger.slice(1), added]), [`history version lost: ${todayLedger[0].version}`]);
  assert.deepEqual(check([...todayLedger, added, { version: '20261105040000', name: null }]), ['history version nobody approved: 20261105040000']);
});

test('a push that names no approved file, or two, is still held to everything else', () => {
  const UP = 'Remote database is up to date.\n';
  const row = (v) => ({ version: v, name: null });
  const check = (names, after, output, result = 'success') => releaseVerdict({ files: snapshot, before: todayLedger, after, map, approved: approve(...names), output, result });
  // nothing approved: only a push that says there was nothing to do, over a history that did not move, is OK
  assert.deepEqual(check([], todayLedger, UP), []);
  for (const result of ['failure', 'cancelled']) assert.deepEqual(check([], todayLedger, UP, result), [`the push did not succeed (${result}): nothing is confirmed as released`]);
  assert.deepEqual(check([], todayLedger.slice(1), UP), [`history version lost: ${todayLedger[0].version}`]);
  assert.deepEqual(check([], [...todayLedger, row('20261105040000')], UP), ['history version nobody approved: 20261105040000']);
  for (const output of ['', 'garbage\n', 'Finished supabase db push.\n', 'not Remote database is up to date.\n']) assert.deepEqual(check([], todayLedger, output), ['there was nothing to apply, but the push output does not say that the database is up to date: it cannot be read'], JSON.stringify(output));
  assert.deepEqual(check([], todayLedger, `Applying migration ${MISSING[0]}.sql...\n${UP}`), [`the push started a file nobody approved: ${MISSING[0]}`]);
  // two approved: the finish line is needed once, after the last file, and nothing may contradict it
  const both = [...todayLedger, ...MISSING.map((f) => row(f.slice(0, 14)))];
  const END = 'Finished supabase db push.\n';
  assert.deepEqual(check(MISSING, todayLedger, UP), ['the push found nothing to apply, although files were approved', ...MISSING.map((f) => `approved and not recorded in the history: ${f}`)]);
  assert.deepEqual(check(MISSING, both, PUSH(...MISSING)), []);
  assert.deepEqual(check(MISSING, both, PUSH(...MISSING).replace(END, '')), ['the push output does not say that it finished: it cannot be read']);
  const start = (f) => `Applying migration ${f}.sql...\n`;
  for (const output of [`${UP}${PUSH(...MISSING)}`, `${PUSH(...MISSING)}${END}`, `${END}${start(MISSING[0])}${start(MISSING[1])}`, `${start(MISSING[0])}${END}${start(MISSING[1])}`]) assert.deepEqual(check(MISSING, both, output), ['the push output contradicts itself about whether it finished: it cannot be read'], output);
});

test('the dry run names every file that is missing and every one that is extra, wherever it is', (t) => {
  const r = releaseRun(t);
  const LACKS = (f) => `the dry run would not apply an approved file: ${f}`;
  const EXTRA = (f) => `the dry run would apply a file nobody approved: ${f}`;
  const [a, b] = MISSING;
  const other = '20990101000000_somebody_else';
  const cases = [
    [[a, b], [a], [LACKS(b)]], [[a, b], [b], [LACKS(a)]], [[a, b], [other], [LACKS(a), LACKS(b), EXTRA(other)]], [[a], [a, b], [EXTRA(b)]], [[b], [a, b], [EXTRA(a)]],
    [[a], [a, b, other], [EXTRA(b), EXTRA(other)]], [[], [a, b], [EXTRA(a), EXTRA(b)]],
  ];
  for (const [names, listed, words] of cases) {
    const label = `approved ${names}, listed ${listed}`;
    const plan = releasePlan({ files: snapshot, ledger: todayLedger, map, approved: approve(...names) });
    assert.deepEqual(dryRunVerdict({ plan, output: DRY(...listed) }), words, label);
    r.list(approve(...names));
    const { code, said } = r.dry(DRY(...listed));
    // word for word: a dry run that failed never says OK
    assert.deepEqual([code, said.split('\n')], [1, [...words.map((w) => `RELEASE: ${w}`), 'dry run: FAILED']], label);
  }
  r.list(approve(a, b));
  assert.deepEqual(r.dry(DRY(a, b)), { code: 0, said: 'dry run: OK (it would apply the 2 approved file(s) and nothing else)' });
});

test('only a whole line of the output counts, not one with something before or after it', () => {
  const [a] = MISSING;
  for (const [before, after] of [['LOG: ', ''], ['', ' LOG']]) {
    assert.deepEqual(wouldPush(`${before}\u2022 ${a}.sql${after}\n`), []);
    assert.deepEqual(didPush(`${before}Applying migration ${a}.sql...${after}\n`), []);
    const none = releasePlan({ files: snapshot, ledger: todayLedger, map, approved: [] });
    assert.equal(dryRunVerdict({ plan: none, output: `${before}Remote database is up to date.${after}\n` }).length, 1);
  }
  assert.deepEqual([wouldPush(`   \u2022 ${a}.sql  \n`), didPush(`  Applying migration ${a}.sql...  \n`)], [[a], [a]]);
});

test('a file recorded under another version is refused even when that history row is gone', (t) => {
  const r = releaseRun(t);
  const recorded = map.mapped.filter((m) => todayLedger.some((e) => e.version === m.ledgerVersion) && snapshot.some((f) => f.file === m.file) && !todayLedger.some((e) => e.version === m.file.slice(0, 14)));
  assert.ok(recorded.some((m) => m.file === '20261024230000_card_owner_seed_phill'), 'the seed the runbook names is one of them');
  for (const m of recorded) {
    const ledger = todayLedger.filter((e) => e.version !== m.ledgerVersion);
    const plan = releasePlan({ files: snapshot, ledger, map, approved: approve(m.file) });
    assert.deepEqual(plan.why, [`approved file was applied as ${m.ledgerVersion}, and that version is now missing from the production history, find out why before releasing anything: ${m.file}`]);
  }
  r.list(approve('20261024230000_card_owner_seed_phill'));
  const short = r.text('short.txt', toText(todayLedger.filter((e) => e.version !== '20261024185219')));
  const out = capture();
  assert.equal(main(['--ledger', short, '--mode', 'pre-push', '--armed-file', join(r.dir, 'armed.json'), '--stage', join(r.dir, 'short')], out), 1);
  assert.ok(out.lines.includes('pre-push: FAILED (0 files to apply)'));
  assert.throws(() => readdirSync(join(r.dir, 'short')));
});

test('every lost history row is named, wherever it was in the history', () => {
  const added = { version: MISSING[1].slice(0, 14), name: null };
  const last = todayLedger.length - 1;
  for (const gone of [[0], [1], [Math.floor(last / 2)], [last], [4, 6], [0, 1, Math.floor(last / 2), last - 1, last]]) {
    const after = [...todayLedger.filter((_, i) => !gone.includes(i)), added];
    assert.deepEqual(releaseVerdict({ files: snapshot, before: todayLedger, after, map, approved: approve(MISSING[1]), output: PUSH(MISSING[1]), result: 'success' }),
      gone.map((i) => `history version lost: ${todayLedger[i].version}`), `rows ${gone}`);
  }
});

test('a release of two files that did not succeed says what is known of each one', () => {
  const row = (f) => ({ version: f.slice(0, 14), name: null });
  const LOOK = (f) => `in the history after a push that did not succeed, look at the database before relying on it: ${f}`;
  const NOT = (f) => `approved and not recorded in the history (it may have run in part or still be running, look at the database): ${f}`;
  const WHO = (f) => `in the history, but the push output does not show who put it there, look at the database: ${f}`;
  const [a, b] = MISSING;
  for (const result of ['failure', 'cancelled']) {
    const check = (names, started) => releaseVerdict({ files: snapshot, before: todayLedger, after: [...todayLedger, ...names.map(row)], map, approved: approve(a, b), output: PUSH(...started), result });
    const ended = `the push did not succeed (${result}): nothing is confirmed as released`;
    assert.deepEqual(check([a, b], [a, b]), [ended, LOOK(a), LOOK(b)]);
    assert.deepEqual(check([a], [a, b]), [ended, LOOK(a), NOT(b)]);
    assert.deepEqual(check([], [a, b]), [ended, NOT(a), NOT(b)]);
    assert.deepEqual(check([a, b], [a]), [ended, LOOK(a), WHO(b)], 'a missing line in the output is not proof of who did it');
  }
});

test('a push that did not succeed is never OK, whatever the history and its output say', () => {
  const added = { version: MISSING[1].slice(0, 14), name: null };
  const check = (after, result) => releaseVerdict({ files: snapshot, before: todayLedger, after, map, approved: approve(MISSING[1]), output: PUSH(MISSING[1]), result });
  for (const result of ['failure', 'cancelled']) {
    const ended = `the push did not succeed (${result}): nothing is confirmed as released`;
    // the file started and failed, and something else recorded the same version: the case that once read as released
    assert.deepEqual(check([...todayLedger, added], result), [ended, `in the history after a push that did not succeed, look at the database before relying on it: ${MISSING[1]}`]);
    assert.deepEqual(check(todayLedger, result), [ended, `approved and not recorded in the history (it may have run in part or still be running, look at the database): ${MISSING[1]}`]);
  }
  for (const result of ['', 'skipped', 'SUCCESS', undefined]) assert.throws(() => check([...todayLedger, added], result), /the push result must be one of success, failure, cancelled/);
});

test('a history read with a repeated, broken or unreadable row is refused', () => {
  const table = (...rows) => `  Local | Remote | Time (UTC)\n  ------|--------|-----\n${rows.join('\n')}\n`;
  assert.deepEqual(parseLedger(table('  ` ` | `001` | `001`', '  `20261119090000` | ` ` | `x`')).map((e) => e.version), ['001']);
  assert.throws(() => parseLedger(table('  ` ` | `001` | `001`', '  ` ` | `001` | `001`')), /more than once/);
  assert.throws(() => parseLedger(table('  ` ` | `001` | `001`', '  20261119090000')), /row is broken/);
  for (const cut of ['  `003', '  7', '  ` `', '  `2026']) assert.throws(() => parseLedger(table('  ` ` | `001` | `001`', cut)), /row is broken/, `a cut-off row: ${cut}`);
  assert.deepEqual(parseLedger(`Connecting to remote database...\n${table('  ` ` | `001` | `001`')}\n\n`).map((e) => e.version), ['001'], 'words before the table and empty lines after it are not rows');
  assert.throws(() => parseLedger(`  Time | Local | Remote\n x | y | \`001\`\n x | y`), /row is broken/);
  assert.throws(() => parseLedger('[{"version":"001"},{"name":"no version"}]'), /no version/);
  assert.throws(() => parseLedger('[{"version":"001"},7]'), /not readable/);
  for (const bad of ['[{"version":["001"]}]', '[{"remote":1000}]', '[{"version":1e3}]']) assert.throws(() => parseLedger(bad), /version that is not text/, bad);
  for (const cut of [' | 202611', '002 |', '` ` | `202611', '` ` | `001` | `x` | `y`']) assert.throws(() => parseLedger(table('  ` ` | `001` | `001`', cut)), /row is broken/, `a row with the wrong number of columns: ${cut}`);
  assert.throws(() => parseLedger('[{"version":\nbroken\n}]'), (e) => e.message === 'ledger JSON does not parse', 'what was read is not repeated');
  assert.throws(() => parseLedger('001 a\n001 b'), /more than once/);
});

const inFolder = (dir) => readdirSync(dir).map((name) => ({ name, sql: readFileSync(join(dir, name), 'utf8') }));
/** A scratch folder, and the tool's jobs run against an arming file in it. */
const releaseRun = (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'release-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const armed = join(dir, 'armed.json');
  const text = (name, body) => { writeFileSync(join(dir, name), body); return join(dir, name); };
  const list = (approvedFiles) => text('armed.json', JSON.stringify({ armed: true, projectRef: map.prodProjectRef, approvedFiles }));
  const run = (argv) => { const out = capture(); return { code: main(argv, out), said: out.lines.join('\n') }; };
  const base = ['--armed-file', armed];
  return {
    dir, list, text,
    stage: (name) => run(['--ledger', FIXTURE, '--mode', 'pre-push', ...base, '--stage', join(dir, name)]),
    dry: (body) => run(['--ledger', FIXTURE, '--mode', 'pre-push', ...base, '--dry-run', text('dry.txt', body)]),
    report: (ledger, body, result = 'success') => run(['--ledger', text('after.txt', toText(ledger)), '--mode', 'report', '--since', FIXTURE, ...base, '--pushed', text('push.txt', body), '--push-result', result]),
    requireArmed: () => run(['--require-armed', ...base]),
  };
};

test('the folder on disk is the plan, byte for byte, for one file, for two and for none', (t) => {
  const r = releaseRun(t);
  for (const [label, names] of Object.entries({ none: [], one: [MISSING[1]], two: MISSING })) {
    r.list(approve(...names));
    assert.equal(r.requireArmed().code, 0);
    assert.equal(r.stage(label).code, 0, label);
    assert.deepEqual(byName(inFolder(join(r.dir, label))), byName([...stops, ...names.map(real)]), `approving ${label}`);
    assert.throws(() => r.stage(label), /the release folder is not empty/);
  }
});

test('every reason to refuse a plan stops the folder, the dry run and the last check', (t) => {
  const r = releaseRun(t);
  const recorded = snapshot.find((f) => todayLedger.some((e) => e.version === f.version)).file;
  const elsewhere = map.mapped.find((m) => todayLedger.some((e) => e.version === m.ledgerVersion) && !todayLedger.some((e) => e.version === m.file.slice(0, 14)));
  const [good] = approve(MISSING[1]);
  const added = [...todayLedger, { version: MISSING[1].slice(0, 14), name: null }];
  const refused = {
    'a held file': [approve(map.held[0].file)[0], `approved file is still held in migration-ledger-map.json: ${map.held[0].file}`],
    'a file that does not exist': [approve('20990101000000_nothing')[0], 'approved file does not exist: 20990101000000_nothing'],
    'a recorded file': [approve(recorded)[0], `approved file is already in the production history, take it off approvedFiles: ${recorded}`],
    'a file recorded under another version': [approve(elsewhere.file)[0], `approved file is already in the production history as ${elsewhere.ledgerVersion}, take it off approvedFiles: ${elsewhere.file}`],
    'a changed file': [{ ...approve(MISSING[0])[0], sha256: fingerprint('select 1;') }, `approved file has changed since it was approved: ${MISSING[0]}`],
  };
  for (const [label, [entry, words]] of Object.entries(refused)) {
    r.list([good, entry]);
    // each job is given what it would accept for the good file alone, so only the refused approval can stop it
    const applied = label === 'a changed file' ? MISSING : [MISSING[1]];
    const after = [...todayLedger, ...applied.map((f) => ({ version: f.slice(0, 14), name: null }))];
    for (const [job, { code, said }] of Object.entries({ folder: r.stage('refused'), 'dry run': r.dry(DRY(...applied)), 'last check': r.report(after, PUSH(...applied)) })) {
      assert.equal(code, 1, `${label}: ${job}`);
      assert.deepEqual(said.split('\n').filter((l) => l.startsWith('RELEASE: ')), [`RELEASE: ${words}`], `${label}: ${job}`);
    }
    assert.throws(() => readdirSync(join(r.dir, 'refused')), 'a refused plan writes nothing');
  }
  r.list([good, 'not an approval']);
  for (const job of [() => r.requireArmed(), () => r.stage('refused'), () => r.dry(DRY(MISSING[1])), () => r.report(added, PUSH(MISSING[1]))]) assert.throws(job, /approvedFiles entry 2 must hold exactly/);
  assert.throws(() => readdirSync(join(r.dir, 'refused')));
});

test('the dry run and the last check pass from the command line only when everything agrees', (t) => {
  const r = releaseRun(t);
  r.list(approve(MISSING[1]));
  const added = [...todayLedger, { version: MISSING[1].slice(0, 14), name: null }];
  assert.deepEqual([r.dry(DRY(MISSING[1])).code, r.dry(DRY(...MISSING)).code], [0, 1]);
  const ok = r.report(added, PUSH(MISSING[1]));
  assert.equal(ok.code, 0);
  assert.ok(ok.said.includes(`recorded, result not checked here. Now check ${MISSING[1]}: ${CHECK}`), 'a recorded version is not a result, so the check is printed');
  assert.deepEqual([r.report(todayLedger, PUSH(MISSING[1])).code, r.report(added, 'nothing').code, r.report(added, PUSH(MISSING[1]), 'failure').code], [1, 1, 1]);
  assert.ok(!r.report(added, PUSH(MISSING[1]), 'failure').said.includes('OK'));
  assert.throws(() => r.report(added, PUSH(MISSING[1]), 'skipped'), /the push result must be one of/);
  // the older check without a release folder reads the fingerprint too
  const repaired = r.text('repaired.txt', toText(matchingLedger().filter((e) => e.version !== MISSING[1].slice(0, 14))));
  const plain = () => main(['--ledger', repaired, '--mode', 'pre-push', '--armed-file', join(r.dir, 'armed.json')], capture());
  assert.equal(plain(), 0);
  r.list([{ ...approve(MISSING[1])[0], sha256: fingerprint('select 1;') }]);
  assert.equal(plain(), 1);
});

test('a last check that fails prints no success line and no "now check"', (t) => {
  const r = releaseRun(t);
  r.list(approve(...MISSING));
  const row = (f) => ({ version: f.slice(0, 14), name: null });
  const all = [...todayLedger, ...MISSING.map(row)];
  const good = r.report(all, PUSH(...MISSING));
  assert.equal(good.code, 0);
  // each file with its own instruction, and not another one's
  r.list(approve(...MISSING).map((e, i) => ({ ...e, check: `Look at table number ${i + 1}` })));
  assert.deepEqual(r.report(all, PUSH(...MISSING)).said.split('\n'), ['report: OK (the push succeeded, and the only new versions in the history are the approved files)', ...MISSING.map((f, i) => `recorded, result not checked here. Now check ${f}: Look at table number ${i + 1}`)]);
  r.list(approve(...MISSING));
  const bad = {
    failed: r.report([...todayLedger, row(MISSING[0])], PUSH(...MISSING), 'failure'), 'failed, all recorded': r.report(all, PUSH(...MISSING), 'failure'), cancelled: r.report(all, PUSH(...MISSING), 'cancelled'),
    'one of two': r.report([...todayLedger, row(MISSING[0])], PUSH(...MISSING)), 'none of two': r.report(todayLedger, PUSH(...MISSING)), 'a row lost': r.report(all.slice(1), PUSH(...MISSING)),
  };
  for (const [label, { code, said }] of Object.entries(bad)) {
    assert.equal(code, 1, label);
    const rest = said.split('\n').filter((l) => !l.startsWith('RELEASE: '));
    assert.deepEqual(rest, ['report: FAILED'], label);
  }
  // every reason is printed, not only the first
  const [a, b] = MISSING;
  const LOOK = (f) => `RELEASE: in the history after a push that did not succeed, look at the database before relying on it: ${f}`;
  assert.deepEqual(bad.failed.said.split('\n'), ['RELEASE: the push did not succeed (failure): nothing is confirmed as released', LOOK(a), `RELEASE: approved and not recorded in the history (it may have run in part or still be running, look at the database): ${b}`, 'report: FAILED']);
  assert.deepEqual(bad.cancelled.said.split('\n'), ['RELEASE: the push did not succeed (cancelled): nothing is confirmed as released', LOOK(a), LOOK(b), 'report: FAILED']);
  assert.deepEqual(bad['none of two'].said.split('\n'), [`RELEASE: approved and not recorded in the history: ${a}`, `RELEASE: approved and not recorded in the history: ${b}`, 'report: FAILED']);
  assert.deepEqual(r.report(all.slice(2), PUSH(...MISSING)).said.split('\n'), [`RELEASE: history version lost: ${all[0].version}`, `RELEASE: history version lost: ${all[1].version}`, 'report: FAILED']);
});

test('a refused plan never says that a file will be applied', (t) => {
  const r = releaseRun(t);
  r.list([approve(MISSING[0])[0], { ...approve(MISSING[1])[0], sha256: '0'.repeat(64) }]);
  const { code, said } = r.stage('refused');
  assert.deepEqual([code, said.split('\n')], [1, [`RELEASE: approved file has changed since it was approved: ${MISSING[1]}`, 'pre-push: FAILED (0 files to apply)']]);
  const plain = capture();
  assert.equal(main(['--ledger', FIXTURE, '--mode', 'pre-push', '--armed-file', join(r.dir, 'armed.json')], plain), 1);
  assert.ok(!plain.lines.join('\n').includes('will apply'), 'nor does the older check without a folder');
  r.list(approve(...MISSING));
  // the whole plan as printed: how many, which ones, and every one that is left out
  const waiting = computeDrift({ files: snapshot, ledger: todayLedger, map });
  for (const [label, names] of Object.entries({ none: [], first: [MISSING[0]], second: [MISSING[1]], good: MISSING })) {
    r.list(approve(...names));
    const out = [...waiting.unapplied.filter((f) => !names.includes(f)), ...waiting.held];
    assert.ok(out.length >= map.held.length);
    assert.deepEqual(r.stage(label).said.split('\n'), [`history ${todayLedger.length} versions; ${names.length} file(s) to apply`, ...names.map((f) => `will apply: ${f}`), ...out.map((f) => `left out, not approved: ${f}`), 'pre-push: OK'], label);
  }
});

test('an approval is tied to every character of the file, not to the start of it', () => {
  const file = snapshot.find((f) => f.file === MISSING[1]);
  // worked out here, not with the tool's own function, which a weaker tool would agree with
  const whole = createHash('sha256').update(readFileSync(join(ROOT, map.migrationsDir, `${MISSING[1]}.sql`))).digest('hex');
  const why = (sql, sha256) => releasePlan({ files: snapshot.map((f) => (f === file ? { ...f, sql } : f)), ledger: todayLedger, map, approved: [{ file: MISSING[1], sha256, check: CHECK }] }).why;
  const changed = [`approved file has changed since it was approved: ${MISSING[1]}`];
  assert.deepEqual(why(file.sql, whole), []);
  for (const at of [0, 99, 100, Math.floor(file.sql.length / 2), file.sql.length - 1]) {
    const edited = `${file.sql.slice(0, at)}${file.sql[at] === '!' ? '?' : '!'}${file.sql.slice(at + 1)}`;
    assert.deepEqual(why(edited, whole), changed, `one character changed at ${at}`);
  }
  assert.deepEqual([why(`${file.sql} `, whole), why(file.sql.slice(0, -1), whole)], [changed, changed]);
  const out = capture();
  assert.equal(main(['--approval', `${MISSING[1]}.sql`], out), 0);
  assert.equal(JSON.parse(out.lines.join('')).sha256, whole, 'the printed approval is the same full fingerprint');
});

test('a check is one line of 10 to 300 characters, whatever the characters are', () => {
  const ok = (check) => { try { return parseApprovals({ approvedFiles: [{ ...approve(MISSING[1])[0], check }] }).length === 1; } catch { return false; } };
  assert.deepEqual([9, 10, 300, 301].map((n) => ok('x'.repeat(n))), [false, true, true, false]);
  for (const c of ['\u0000', '\u001b', '\n', '\u2028', '\u2029']) for (const check of [`${c}abcdefghijk`, `abcde${c}fghijk`, `abcdefghijk${c}`]) assert.ok(!ok(check), JSON.stringify(check));
  assert.ok(!ok(' abcdefghijk') && !ok('abcdefghijk '));
});

test('one job is asked for once, and nothing it was given is ignored', (t) => {
  const r = releaseRun(t);
  r.list(approve(MISSING[1]));
  const base = ['--ledger', FIXTURE, '--mode', 'pre-push', '--armed-file', join(r.dir, 'armed.json')];
  assert.throws(() => main(['--lint', '--ledger', '--require-armed'], capture()), /--ledger needs a value/);
  assert.throws(() => main([...base, '--stage', join(r.dir, 'one'), '--stage', join(r.dir, 'two')], capture()), /--stage is given twice/);
  for (const job of [['--lint'], ['--require-armed'], ['--approval', MISSING[1]], ['--db-lint', FIXTURE]]) assert.throws(() => main(['--ledger', FIXTURE, ...job], capture()), /does not read a --ledger/, job[0]);
  assert.throws(() => readdirSync(join(r.dir, 'two')));
});

test('a migration file that is not text is refused, because it cannot be approved as it is', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'bytes-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, '20990101000000_bad.sql'), Buffer.from([0x2d, 0x2d, 0x80, 0x0a]));
  assert.throws(() => listMigrationFiles(dir), /not valid UTF-8 text: 20990101000000_bad.sql/);
  writeFileSync(join(dir, '20990101000000_bad.sql'), Buffer.from([0xef, 0xbb, 0xbf, 0x2d, 0x2d, 0x0a]));
  assert.deepEqual(Buffer.from(listMigrationFiles(dir)[0].sql), Buffer.from([0xef, 0xbb, 0xbf, 0x2d, 0x2d, 0x0a]), 'and every byte of a good one is kept');
});

test('a printed approval is refused until its check is filled in', () => {
  const out = capture();
  assert.equal(main(['--approval', `${MISSING[1]}.sql`], out), 0);
  const printed = JSON.parse(out.lines.join(''));
  assert.deepEqual({ ...printed, check: CHECK }, approve(MISSING[1])[0]);
  assert.throws(() => parseApprovals({ approvedFiles: [printed] }), /needs a "check"/);
});

test('a ledger map that is the wrong shape is refused by name', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'map-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const load = (body) => { writeFileSync(join(dir, 'map.json'), JSON.stringify(body)); return loadMap(join(dir, 'map.json')); };
  assert.deepEqual(load(map), map);
  const [m0] = map.mapped;
  for (const [key, value] of [['mapped', [{ ...m0, ledgerVersion: 'unknown' }]], ['mapped', [m0, m0]], ['held', [map.held[0], map.held[0]]], ['identitySentinels', [map.identitySentinels[0], map.identitySentinels[0]]], ['identitySentinels', ['USD']]]) assert.throws(() => load({ ...map, [key]: value }), new RegExp(`"${key}" that cannot be read`), key);
  const bad = { prodProjectRef: [7, ''], migrationsDir: [null, ''], identitySentinels: ['x', [], [7]], mapped: [{}, [null], [{ file: 'x' }], [{ file: 1, ledgerVersion: '1' }]], held: ['x', [{ file: 'x' }], [7]] };
  for (const [key, values] of Object.entries(bad)) for (const value of values) assert.throws(() => load({ ...map, [key]: value }), (e) => e instanceof DriftInputError && e.message === `ledger map has a "${key}" that cannot be read`, `${key}: ${JSON.stringify(value)}`);
});

test('the command line does one job per run, and says what is wrong without a stack trace', () => {
  const refused = (argv, words) => assert.throws(() => main(argv, capture()), (e) => e instanceof DriftInputError && words.test(e.message), argv.join(' '));
  refused(['--ledger', FIXTURE, '--mode', 'pre-push', '--stage', 'x', '--lint'], /cannot be used together/);
  refused(['--ledger', FIXTURE, '--mode', 'pre-push', '--stage', 'x', '--dry-run', 'y'], /cannot be used together/);
  refused(['--lint', '--require-armed'], /cannot be used together/);
  refused(['--ledger', FIXTURE, '--stage', 'x'], /--stage needs --mode pre-push/);
  refused(['--ledger', FIXTURE, '--dry-run', 'x'], /--dry-run needs --mode pre-push/);
  const after = { '--since': FIXTURE, '--pushed': FIXTURE, '--push-result': 'success' };
  for (const leftOut of Object.keys(after)) refused(['--ledger', FIXTURE, ...Object.entries(after).filter(([k]) => k !== leftOut).flat()], /--since, --pushed and --push-result are needed together/);
  refused(['--ledger', FIXTURE, '--mode', 'pre-push', ...Object.entries(after).flat()], /--since needs --mode report/);
  for (const option of ['--ledger', '--map', '--db-lint', '--lint-baseline', '--dir', '--armed-file', '--mode', '--stage', '--since', '--pushed', '--push-result', '--dry-run', '--approval', '--identity']) {
    for (const value of [[''], [' ']]) refused(['--lint', option, ...value], new RegExp(`^${option} needs a value$`));
    // straight to the tool: the helper used here adds an option of its own at the end
    assert.throws(() => cliMain(['--lint', option], capture()), (e) => e.message === `${option} needs a value`);
  }
  const dir = mkdtempSync(join(tmpdir(), 'bad-'));
  try {
    const bad = join(dir, 'bad.json');
    writeFileSync(bad, '{ nope');
    const shape = join(dir, 'shape.json');
    writeFileSync(shape, JSON.stringify({ ...map, held: 'none' }));
    for (const argv of [['--require-armed', '--armed-file', bad], ['--lint', '--map', bad], ['--lint', '--map', shape], ['--ledger', dir], ['--ledger', join(dir, 'absent')]]) {
      const run = spawnSync(process.execPath, [join(ROOT, 'scripts/db/migration-drift.mjs'), ...argv], { encoding: 'utf8' });
      assert.equal(run.status, 2, argv.join(' '));
      assert.match(run.stderr, /^migration-drift: .+\n$/, 'one line, no trace');
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ── The workflow ────────────────────────────────────────────────────────────
//
// Allow-lists, not deny-lists: the contract names the exact expressions and commands that are approved,
// so a new network-capable command or an inverted condition fails because it is not on the list.

const SHA_RE = /^[^@\s]+@[0-9a-f]{40}$/;
const PROD_IF = "github.event_name != 'pull_request' && github.ref == 'refs/heads/main'";
const PR_IF = "github.event_name == 'pull_request'";
const SECRET_NAMES = ['SUPABASE_ACCESS_TOKEN', 'SUPABASE_DB_PASSWORD'];
const APPROVED_USES = ['actions/checkout', 'actions/setup-node', 'supabase/setup-cli'];
const PR_ALLOWED_COMMANDS = [
  'node --test scripts/__tests__/migration-drift.test.mjs',
  'node scripts/db/migration-drift.mjs --lint',
  'if [ ! -f apps/web/supabase/config.toml ]; then',
  'supabase init --workdir apps/web',
  'fi',
  'supabase start --workdir apps/web',
  'supabase db lint --local --workdir apps/web --level error > db-lint.txt 2>&1 || { cat db-lint.txt; exit 1; }',
  'node scripts/db/migration-drift.mjs --db-lint db-lint.txt',
  'supabase migration list --local --workdir apps/web > local-ledger.txt',
  'node scripts/db/migration-drift.mjs --ledger local-ledger.txt --mode report',
  'supabase stop --no-backup --workdir apps/web',
];
// The text lint, then the replay: `supabase start` applies every migration, in order, to an empty database.
const PR_REQUIRED_COMMANDS = ['node scripts/db/migration-drift.mjs --lint', 'supabase start --workdir apps/web'];
// Everything the pull-request side is allowed to be made of. A setting that is not listed (continue-on-error,
// defaults, shell, env, a narrower trigger) is refused by name, so a new way to skip or soften the replay
// has to be added here on purpose, in a reviewed change to this file.
const WORKFLOW_KEYS = ['name', 'on', 'permissions', 'env', 'jobs'];
const PR_TRIGGER_PATHS = ['apps/web/supabase/migrations/**', 'scripts/db/**', '.github/workflows/db-migrations.yml'];
const PR_JOB_KEYS = ['name', 'if', 'runs-on', 'timeout-minutes', 'steps'];
const REQUIRED_STEP_KEYS = ['name', 'run'];

/** Structural findings about the workflow text. Empty means it satisfies the contract. */
export function workflowProblems(source) {
  const problems = [];
  const s = readWorkflowStructure(source);
  const doc = parseWorkflowYaml(source);
  for (const key of Object.keys(doc)) {
    if (!WORKFLOW_KEYS.includes(key)) problems.push(`the workflow has a top-level setting that is not on the approved list: ${key}`);
  }
  // The replay proves nothing on a pull request it never runs on.
  const trigger = doc.on?.pull_request;
  const sameSet = (a, b) => [...a].sort().join('\n') === [...b].sort().join('\n');
  if (!trigger || Object.keys(trigger).join() !== 'paths' || !Array.isArray(trigger.paths) || !sameSet(trigger.paths, PR_TRIGGER_PATHS)) {
    problems.push(`the pull_request trigger must be these paths and nothing else: ${PR_TRIGGER_PATHS.join(', ')}`);
  }
  for (const job of s.jobs) {
    for (const step of job.steps) {
      if (!step.uses) continue;
      if (!SHA_RE.test(step.uses)) problems.push(`${job.name}: action not pinned to a full SHA: ${step.uses}`);
      if (!APPROVED_USES.includes(step.uses.split('@')[0])) problems.push(`${job.name}: action not on the approved list: ${step.uses}`);
    }
  }
  const pr = s.jobs.find((j) => j.name === 'pr-dry-run');
  const prod = s.jobs.find((j) => j.name === 'apply-production');
  if (!pr || !prod || s.jobs.length !== 2) return [...problems, 'expected exactly the jobs pr-dry-run and apply-production'];

  // Pull-request job: exact condition, no secrets anywhere, and only approved local commands.
  if (pr.raw.if !== PR_IF) problems.push(`pr-dry-run condition must be exactly: ${PR_IF}`);
  if (pr.raw.environment !== undefined) problems.push('pr-dry-run must not use an environment');
  if (/secrets\./.test(JSON.stringify(pr.raw))) problems.push('pr-dry-run must not reference secrets');
  for (const command of executedCommands(pr)) {
    if (!PR_ALLOWED_COMMANDS.includes(command)) problems.push(`pr-dry-run runs a command that is not on the approved local list: ${command}`);
  }
  // The lint reads SQL as text, so it is an early warning only. The proof that the history applies to an
  // empty database is the replay itself, so the job must run both, every time, and stop when either fails.
  for (const key of Object.keys(pr.raw)) {
    if (!PR_JOB_KEYS.includes(key)) problems.push(`pr-dry-run has a setting that is not on the approved list: ${key}`);
  }
  for (const command of PR_REQUIRED_COMMANDS) {
    const at = pr.steps.findIndex((st) => st.run !== null && st.run.split('\n').some((line) => line.trim() === command));
    if (at === -1) {
      problems.push(`pr-dry-run must run: ${command}`);
      continue;
    }
    // A step of its own with nothing but a name and the command: no condition, no continue-on-error, no
    // other shell, and no second command whose exit code could replace this one's.
    const step = pr.raw.steps[at];
    if (pr.steps[at].run.trim() !== command || Object.keys(step).some((key) => !REQUIRED_STEP_KEYS.includes(key))) {
      problems.push(`pr-dry-run must run this as a step of its own, with only a name and the command: ${command}`);
    }
  }

  // Production job: exact condition, gated environment, secrets only on steps, never on the job.
  if (prod.raw.if !== PROD_IF) problems.push(`apply-production condition must be exactly: ${PROD_IF}`);
  if (prod.raw.environment !== 'production-db') problems.push('apply-production must run in the production-db environment');
  // One apply at a time, and a started apply is never cancelled half way through.
  // The workflow reader keeps every scalar as text, so the value to match is the string 'false'.
  if (prod.raw.concurrency?.group !== 'db-migrations-production' || prod.raw.concurrency?.['cancel-in-progress'] !== 'false') {
    problems.push('apply-production must hold the db-migrations-production concurrency group with cancel-in-progress: false');
  }
  const mapRef = JSON.parse(readFileSync(MAP_PATH, 'utf8')).prodProjectRef;
  if (prod.raw.env?.PROD_PROJECT_REF !== mapRef) problems.push('PROD_PROJECT_REF must equal prodProjectRef in the ledger map');
  if (/secrets\./.test(JSON.stringify(prod.raw.env ?? {}))) problems.push('secrets must be given to steps, not to the job');
  for (const name of [...source.matchAll(/secrets\.([A-Za-z_]+)/g)].map((m) => m[1])) {
    if (!SECRET_NAMES.includes(name)) problems.push(`unexpected secret ${name}`);
  }
  for (const step of prod.steps.filter((st) => st.uses)) {
    if (/secrets\./.test(JSON.stringify(step))) problems.push(`secret given to an action: ${step.uses}`);
  }

  const steps = prod.steps;
  const idx = (re) => steps.findIndex((st) => st.run && re.test(st.run));
  const found = {
    arming: idx(/--require-armed/),
    secrets: idx(/Missing secret/),
    link: idx(/supabase link/),
    ledger: idx(/migration list --linked/),
    identity: idx(/--identity/),
    plan: idx(/--mode pre-push --stage /),
    dry: idx(/db push[^\n]*--dry-run/),
    compare: idx(/--dry-run dry-run\.txt/),
    apply: steps.findIndex((st) => st.run && /db push/.test(st.run) && !/--dry-run/.test(st.run)),
    after: idx(/--mode report/),
  };
  for (const [label, i] of Object.entries(found)) if (i === -1) problems.push(`apply-production lacks the ${label} step`);
  if (Object.values(found).every((i) => i !== -1)) {
    const order = ['arming', 'secrets', 'link', 'ledger', 'identity', 'plan', 'dry', 'compare', 'apply', 'after'].map((k) => found[k]);
    if (order.some((v, k) => k > 0 && v <= order[k - 1])) problems.push('apply-production steps are out of order: arming, secrets, link, ledger, identity, plan, dry run, compare, apply, check');
    const firstCli = steps.findIndex((st) => st.uses?.startsWith('supabase/setup-cli'));
    if (found.arming > firstCli || found.secrets > firstCli) problems.push('arming and secrets checks must run before the Supabase CLI is installed');
  }
  const needSecrets = [found.secrets, found.link, found.ledger, found.dry, found.apply, found.after];
  for (const i of needSecrets) {
    if (i === -1) continue;
    const raw = prod.raw.steps[i];
    const names = Object.keys(raw.env ?? {});
    for (const n of SECRET_NAMES) if (!names.includes(n)) problems.push(`step "${raw.name}" is missing ${n}`);
  }
  // db push applies whatever its folder holds, so it may only ever be given the filled release folder.
  for (const i of [found.dry, found.apply]) if (i !== -1 && !/ --workdir db-release > (?:dry-run|push)\.txt 2>&1 \|\| status=\$\?$/m.test(steps[i].run)) problems.push('db push must read the release folder, never the migrations folder');
  if (found.plan !== -1 && !/ --stage db-release\/supabase\/migrations /.test(steps[found.plan].run)) problems.push('the plan step must fill the release folder');
  if (found.after !== -1 && !/ --since prod-ledger\.txt --pushed push\.txt --push-result "\$PUSH_RESULT"$/m.test(steps[found.after].run)) problems.push('the last check must compare with the history read before the push, with what the push said it did, and with how it ended');
  if (found.after !== -1 && prod.raw.steps[found.after].env?.PUSH_RESULT !== '${{ steps.apply.outcome }}') problems.push('the last check must be told by GitHub how the push ended');
  if (found.apply !== -1 && /\b(?:cat|tee|head|tail|less)\b/.test(steps[found.apply].run)) problems.push('the push step must not print the whole database output: the log can be public');
  if (found.after !== -1 && prod.raw.steps[found.after].if !== "always() && steps.apply.outcome != 'skipped'") problems.push('the last check must run after a failed push as well');
  if (found.apply !== -1 && prod.raw.steps[found.apply].id !== 'apply') problems.push('the apply step must be named apply, because the last check asks how it ended');
  for (const [i, step] of prod.raw.steps.entries()) if (i !== found.after && step.if !== undefined) problems.push(`step "${step.name ?? step.uses}" must not have a condition`);
  for (const step of prod.raw.steps) if (step['continue-on-error'] !== undefined) problems.push(`step "${step.name ?? step.uses}" must not be allowed to fail`);
  if (steps.some((st) => st.run && /--no-verify|--yes\b|--force\b/.test(st.run))) problems.push('no confirmation bypass flags');
  return problems;
}

test('the workflow satisfies its contract (pinned SHAs, local-only PR job, exact conditions, arming, identity before apply)', () => {
  assert.deepEqual(workflowProblems(readFileSync(WORKFLOW, 'utf8')), []);
});

test('the workflow contract FAILS on planted defects (negative controls)', () => {
  const good = readFileSync(WORKFLOW, 'utf8');
  const mutations = {
    'an unpinned action': (t) => t.replace(/supabase\/setup-cli@[0-9a-f]{40}/, 'supabase/setup-cli@v1'),
    'an unapproved action': (t) => t.replace(/actions\/setup-node@[0-9a-f]{40}/, 'evil/setup-node@' + 'a'.repeat(40)),
    'no environment gate': (t) => t.replace('environment: production-db\n', ''),
    'no concurrency guard': (t) => t.replace('    concurrency:\n      group: db-migrations-production\n      cancel-in-progress: false\n', ''),
    'an apply that can be cancelled part way': (t) => t.replace('cancel-in-progress: false', 'cancel-in-progress: true'),
    'another concurrency group': (t) => t.replace('group: db-migrations-production', 'group: db-migrations-${{ github.sha }}'),
    'a wrong project ref': (t) => t.replace('PROD_PROJECT_REF: lksfwktwtmyznckodsau', 'PROD_PROJECT_REF: xgqwfwqumliuguzhshwv'),
    'a secret on the PR job': (t) => t.replace('timeout-minutes: 30\n    steps:\n      - uses: actions/checkout', 'timeout-minutes: 30\n    env:\n      X: ${{ secrets.SUPABASE_DB_PASSWORD }}\n    steps:\n      - uses: actions/checkout'),
    'a secret on the production job': (t) => t.replace('PROD_PROJECT_REF: lksfwktwtmyznckodsau', 'PROD_PROJECT_REF: lksfwktwtmyznckodsau\n      SUPABASE_DB_PASSWORD: ${{ secrets.SUPABASE_DB_PASSWORD }}'),
    'a remote push on the PR job': (t) => t.replace('supabase start --workdir apps/web', 'supabase db push --linked'),
    'a curl write on the PR job': (t) => t.replace('supabase start --workdir apps/web', 'curl -sSf https://example.invalid/write -d @apps/web/supabase/migrations/20261105040000_gates_schema.sql'),
    'an extra secret': (t) => t.replace('${{ secrets.SUPABASE_DB_PASSWORD }}', '${{ secrets.OTHER_TOKEN }}'),
    'apply before the identity proof': (t) => t.replace('Prove this is the production database', 'Apply early').replace('node scripts/db/migration-drift.mjs --ledger prod-ledger.txt --identity db-release/supabase/.temp/project-ref', 'supabase db push --linked --include-all'),
    'no arming step': (t) => t.replace('node scripts/db/migration-drift.mjs --require-armed', 'echo skipped'),
    'production on any ref': (t) => t.replace(PROD_IF, "github.event_name != 'pull_request'"),
    'production condition OR-ed with pull_request': (t) => t.replace(PROD_IF, `github.event_name == 'pull_request' || github.ref == 'refs/heads/main'`),
    'production condition inverted': (t) => t.replace("github.ref == 'refs/heads/main'", "github.ref != 'refs/heads/main'"),
    'a push from the migrations folder': (t) => t.replace('supabase db push --linked --include-all --skip-vault --workdir db-release', 'supabase db push --linked --include-all --skip-vault --workdir apps/web'),
    'no comparison of the dry run': (t) => t.replace('--mode pre-push --dry-run dry-run.txt', '--mode pre-push'),
    'a last check that ignores what the push said': (t) => t.replace(' --pushed push.txt', ''),
    'a last check that is not told how the push ended': (t) => t.replace(' --push-result "$PUSH_RESULT"', ''),
    'a last check that is told the push succeeded': (t) => t.replace('PUSH_RESULT: ${{ steps.apply.outcome }}', 'PUSH_RESULT: success'),
    'a push step that prints everything the database said': (t) => t.replace('          if [ "$status" -ne 0 ] &&', '          cat push.txt\n          if [ "$status" -ne 0 ] &&'),
    'a last check that a failed push skips': (t) => t.replace("        if: always() && steps.apply.outcome != 'skipped'\n", ''),
    'a push that is allowed to fail': (t) => t.replace('        id: apply\n', '        id: apply\n        continue-on-error: true\n'),
    'a release folder that is not filled by the plan': (t) => t.replace(' --stage db-release/supabase/migrations', ''),
    'a last check with nothing to compare': (t) => t.replace(' --since prod-ledger.txt', ''),
    'a force flag': (t) => t.replace('--include-all --skip-vault --workdir', '--include-all --force --skip-vault --workdir'),
  };
  for (const [label, mutate] of Object.entries(mutations)) {
    const mutated = mutate(good);
    assert.notEqual(mutated, good, `mutation "${label}" did not change the workflow`);
    assert.ok(workflowProblems(mutated).length > 0, `a workflow with ${label} must be rejected`);
  }
});

// Moves one whole step, so the order is the only thing wrong and only the order check can catch it.
test('the production steps must stay in order (negative controls)', () => {
  const good = readFileSync(WORKFLOW, 'utf8');
  const cut = good.indexOf('  apply-production:');
  const [head, ...parts] = good.slice(cut).split(/(?=^      - (?:name|uses): )/m);
  const at = (words) => { const i = parts.findIndex((p) => p.includes(words)); assert.notEqual(i, -1, words); return i; };
  const ORDER = 'apply-production steps are out of order: arming, secrets, link, ledger, identity, plan, dry run, compare, apply, check';
  const rebuilt = (list) => good.slice(0, cut) + head + list.join('');
  assert.equal(rebuilt(parts), good, 'taking the job apart and putting it together changes nothing');
  const names = ['name: Link to', 'name: Read the production ledger', 'name: Prove this is', 'name: Show the plan', 'name: Dry run of', 'name: Check that the dry run', 'name: Apply\n', 'name: Check that only'];
  for (let i = 0; i < names.length; i += 1) {
    for (let k = i + 1; k < names.length; k += 1) {
      const list = [...parts];
      const [a, b] = [at(names[i]), at(names[k])];
      [list[a], list[b]] = [list[b], list[a]];
      assert.deepEqual(workflowProblems(rebuilt(list)), [ORDER], `${names[k].trim()} and ${names[i].trim()} the wrong way round`);
    }
  }
  // the two checks that need no database come before anything is installed, and in that order
  const FIRST = 'arming and secrets checks must run before the Supabase CLI is installed';
  const [arming, secrets, cli] = [at('name: Require the repository arming'), at('name: Require the production secrets'), at('uses: supabase/setup-cli')];
  const swapped = (x, y) => { const list = [...parts]; [list[x], list[y]] = [list[y], list[x]]; return workflowProblems(rebuilt(list)); };
  assert.deepEqual(swapped(arming, secrets), [ORDER]);
  assert.deepEqual(swapped(secrets, cli), [FIRST]);
  assert.deepEqual(swapped(arming, cli), [ORDER, FIRST]);
});

test('the shell in the push steps passes on a failure, keeps the output, and shows no database message', () => {
  const steps = parseWorkflowYaml(readFileSync(WORKFLOW, 'utf8')).jobs['apply-production'].steps;
  const dir = mkdtempSync(join(tmpdir(), 'shell-'));
  try {
    const said = `${PUSH(MISSING[1])}NOTICE: a customer row\nERROR: duplicate key (email)=(someone@example.invalid) (SQLSTATE 23505)\n`;
    writeFileSync(join(dir, 'said'), said);
    writeFileSync(join(dir, 'supabase'), '#!/bin/sh\ncat said; echo "said on err" >&2; exit "$STUB_EXIT"\n', { mode: 0o755 });
    for (const [name, file] of [['Dry run of db push', 'dry-run.txt'], ['Apply', 'push.txt']]) {
      const { run } = steps.find((s) => s.name === name);
      for (const code of [0, 3]) {
        // GitHub runs a step with `bash -e`
        const r = spawnSync('bash', ['-e', '-c', run], { cwd: dir, encoding: 'utf8', env: { PATH: `${dir}:${process.env.PATH}`, STUB_EXIT: String(code) } });
        assert.equal(r.status, code, `${name} must end as the command ended`);
        assert.equal(readFileSync(join(dir, file), 'utf8'), `${said}said on err\n`, 'the file keeps everything');
        // a dry run runs no SQL, so its output holds no rows and is shown whole
        const shown = name === 'Apply'
          ? `Applying migration ${MISSING[1]}.sql\nFinished supabase db push\n(SQLSTATE 23505)\n${code ? '::error::The push did not succeed. The database gave the error code above. Its full message should be in the Supabase dashboard: Logs, Postgres.\n' : ''}`
          : `${said}said on err\n`;
        assert.equal(r.stdout + r.stderr, shown);
      }
    }
    // a push that failed before the database said anything does not send anybody to the database logs for the reason
    for (const said of ['', 'Connecting to remote database...\nfailed to connect\n', `Applying migration ${MISSING[1]}.sql...\nunexpected EOF\nAt statement: 0\n/* a clash gives (SQLSTATE 23505) */ select 1\n`]) {
      writeFileSync(join(dir, 'said'), said);
      const r = spawnSync('bash', ['-e', '-c', steps.find((s) => s.name === 'Apply').run], { cwd: dir, encoding: 'utf8', env: { PATH: `${dir}:${process.env.PATH}`, STUB_EXIT: '3' } });
      const words = said.includes('Applying')
        ? `Applying migration ${MISSING[1]}.sql\n::error::The push did not succeed. It lost the database after the last file above had started. That file may have run, in part or in full, and may still be running. Look at the database before trying again.\n`
        : '::error::The push did not succeed, and no error code came back from the database, so the database logs may have nothing about it. It may never have connected. Check the two secrets and the Supabase status page, and look at the history before trying again.\n';
      assert.deepEqual([r.status, r.stdout + r.stderr], [3, words]);
    }
    // output with none of the known words does not turn a good push into a failed step
    writeFileSync(join(dir, 'said'), 'nothing known\n');
    const quiet = spawnSync('bash', ['-e', '-c', steps.find((s) => s.name === 'Apply').run], { cwd: dir, encoding: 'utf8', env: { PATH: `${dir}:${process.env.PATH}`, STUB_EXIT: '0' } });
    assert.deepEqual([quiet.status, quiet.stdout + quiet.stderr], [0, '']);
    // a history that cannot be read stops the last check, whatever comes after it
    writeFileSync(join(dir, 'node'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    const last = steps.find((s) => s.name === 'Check that only the approved files were added').run;
    const r = spawnSync('bash', ['-e', '-c', last], { cwd: dir, encoding: 'utf8', env: { PATH: `${dir}:${process.env.PATH}`, STUB_EXIT: '3' } });
    assert.equal(r.status, 3);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the pull-request job must keep its lint and its empty-database replay (negative controls)', () => {
  // The replay is what proves a migration applies to an empty database; the text lint cannot. Each planted
  // defect leaves every remaining command on the approved list, so only the required-step check can catch it.
  const good = readFileSync(WORKFLOW, 'utf8');
  const START = '      - name: Start a throwaway local stack (applies every migration in order)\n        run: supabase start --workdir apps/web\n';
  const LINT = '      - name: Lint migration file names and the ledger map\n        run: node scripts/db/migration-drift.mjs --lint\n';
  const PR_STEPS = "    if: github.event_name == 'pull_request'\n    runs-on: ubuntu-latest\n";
  const PR_PATHS = '  pull_request:\n    paths:\n      - "apps/web/supabase/migrations/**"\n';
  const OWN_STEP = 'pr-dry-run must run this as a step of its own, with only a name and the command: ';
  const TRIGGER = 'the pull_request trigger must be these paths and nothing else: apps/web/supabase/migrations/**, scripts/db/**, .github/workflows/db-migrations.yml';
  const mutations = {
    'no replay step': [(t) => t.replace(START, ''), 'pr-dry-run must run: supabase start --workdir apps/web'],
    'a replay that is allowed to fail': [(t) => t.replace(START, `${START}        continue-on-error: true\n`), `${OWN_STEP}supabase start --workdir apps/web`],
    'a replay that can be skipped': [(t) => t.replace(START, `${START}        if: \${{ false }}\n`), `${OWN_STEP}supabase start --workdir apps/web`],
    'a replay under another shell': [(t) => t.replace(START, `${START}        shell: sh\n`), `${OWN_STEP}supabase start --workdir apps/web`],
    'a replay followed by another command in the same step': [(t) => t.replace(START, '      - name: Start a throwaway local stack (applies every migration in order)\n        run: |\n          supabase start --workdir apps/web\n          supabase stop --no-backup --workdir apps/web\n'), `${OWN_STEP}supabase start --workdir apps/web`],
    'no lint step': [(t) => t.replace(LINT, ''), 'pr-dry-run must run: node scripts/db/migration-drift.mjs --lint'],
    'a lint that is allowed to fail': [(t) => t.replace(LINT, `${LINT}        continue-on-error: true\n`), `${OWN_STEP}node scripts/db/migration-drift.mjs --lint`],
    'a job that is allowed to fail': [(t) => t.replace(PR_STEPS, `${PR_STEPS}    continue-on-error: true\n`), 'pr-dry-run has a setting that is not on the approved list: continue-on-error'],
    'a job with its own default shell': [(t) => t.replace(PR_STEPS, `${PR_STEPS}    defaults:\n      run:\n        shell: sh\n`), 'pr-dry-run has a setting that is not on the approved list: defaults'],
    'a workflow with its own default shell': [(t) => t.replace('\npermissions:\n', '\ndefaults:\n  run:\n    shell: sh\n\npermissions:\n'), 'the workflow has a top-level setting that is not on the approved list: defaults'],
    'a pull request trigger that leaves out the migrations folder': [(t) => t.replace(PR_PATHS, '  pull_request:\n    paths:\n'), TRIGGER],
    'a pull request trigger with an ignore list': [(t) => t.replace(PR_PATHS, `  pull_request:\n    paths-ignore:\n      - "apps/web/supabase/migrations/2026*"\n    paths:\n      - "apps/web/supabase/migrations/**"\n`), TRIGGER],
    'a pull request trigger limited to one branch': [(t) => t.replace(PR_PATHS, `  pull_request:\n    branches:\n      - release\n    paths:\n      - "apps/web/supabase/migrations/**"\n`), TRIGGER],
    'no pull request trigger': [(t) => t.replace('  pull_request:\n    paths:\n      - "apps/web/supabase/migrations/**"\n      - "scripts/db/**"\n      - ".github/workflows/db-migrations.yml"\n', ''), TRIGGER],
  };
  for (const [label, [mutate, expected]] of Object.entries(mutations)) {
    const mutated = mutate(good);
    assert.notEqual(mutated, good, `mutation "${label}" did not change the workflow`);
    assert.deepEqual(workflowProblems(mutated), [expected], label);
  }
});

// Byte for byte. The contract above names the ways to weaken the workflow that someone thought of. It cannot
// name the rest: an input to an action, a value in `env`, a reordered step. So no change to the workflow
// file passes on its own. An intended change updates this digest in the same reviewed change, next to the
// contract it has to satisfy.
const WORKFLOW_SHA256 = '9dc761c84f437618690de7536f4a5bcaa49798bc0374357c8bfa9fb302a7bb50';
const workflowDigest = (source) => createHash('sha256').update(source).digest('hex');

test('the workflow file is pinned byte for byte: no change to it passes without a reviewed change here', () => {
  const good = readFileSync(WORKFLOW, 'utf8');
  assert.equal(
    workflowDigest(good),
    WORKFLOW_SHA256,
    'the workflow changed: check the change against the contract in this file, then update WORKFLOW_SHA256 in the same change',
  );
  // Changes the structural contract accepts, which is why the digest exists. The first would replay nothing:
  // the checkout would leave the migrations folder out.
  const accepted = {
    'a checkout that leaves the migrations folder out': (t) => t.replace('          persist-credentials: false\n', '          persist-credentials: false\n          sparse-checkout: scripts\n'),
    'a new value in the shared env block': (t) => t.replace('  NODE_VERSION: "24"\n', '  NODE_VERSION: "24"\n  EXTRA_SETTING: "1"\n'),
    'another Supabase CLI version': (t) => t.replace('SUPABASE_CLI_VERSION: "2.122.0"', 'SUPABASE_CLI_VERSION: "1.0.0"'),
  };
  for (const [label, mutate] of Object.entries(accepted)) {
    const mutated = mutate(good);
    assert.notEqual(mutated, good, `mutation "${label}" did not change the workflow`);
    assert.deepEqual(workflowProblems(mutated), [], `${label}: the structural contract accepts this`);
    assert.notEqual(workflowDigest(mutated), WORKFLOW_SHA256, label);
  }
});
