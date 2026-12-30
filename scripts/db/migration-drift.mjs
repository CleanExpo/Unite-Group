#!/usr/bin/env node
/**
 * Migration drift check (UNI-2757).
 *
 * WHY. Migration files reached `main` and the deployed code, but never reached the production
 * database, and nothing noticed: the ledger versions in production differ from the file versions
 * (migrations were once applied by hand), so "is every file applied?" could not be answered by
 * comparing names. This script is the one place that answers it. The workflow, the repair plan and
 * the tests all call it; none of them re-implements the comparison.
 *
 * FAIL CLOSED. A ledger that cannot be read, or reads as empty, exits 2. An empty production
 * ledger would otherwise look like "every file is unapplied" or, worse, like "no drift".
 *
 * It never touches a database. It reads a ledger (text from `supabase migration list`, a JSON array,
 * or `version name` lines) and the migration files on disk.
 *
 * Exit codes: 0 clean, 1 drift or a blocker found, 2 unreadable input or bad usage.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..', '..');
const FILE_RE = /^(\d{14})_([a-z0-9_]+)\.sql$/;
const VERSION_RE = /^\d{3,14}$/;
// eslint-disable-next-line no-control-regex
const ANSI_RE = /\u001b\[[0-9;]*m/g;

export class DriftInputError extends Error {}

/** Reads a ledger in any supported shape. Throws DriftInputError when nothing usable is found. */
export function parseLedger(text) {
  const raw = String(text ?? '').replace(ANSI_RE, '').trim();
  if (!raw) throw new DriftInputError('ledger is empty: refusing to treat an unreadable read as an empty ledger');
  const entries = [];
  if (raw.startsWith('[')) {
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (e) {
      throw new DriftInputError(`ledger JSON does not parse: ${e.message}`);
    }
    for (const item of parsed) {
      if (typeof item === 'string') entries.push(splitVersionName(item));
      else if (item && typeof item === 'object') {
        const version = item.version ?? item.remote ?? null;
        if (!version) throw new DriftInputError(`ledger row has no version: ${JSON.stringify(item).slice(0, 200)}`);
        entries.push({ version: String(version).trim(), name: item.name ?? null });
      } else throw new DriftInputError(`ledger row is not readable: ${JSON.stringify(item)}`);
    }
  } else if (raw.includes('|')) {
    // `supabase migration list` renders a markdown table (CLI internal/migration/list makeTable, then
    // glamour's ASCII style): every cell is a code span such as `20260309000000`, an empty cell is
    // "` `", and outer pipes may or may not be present. The column is found from the header, never
    // assumed: the Local column lists files on disk, and reading it would compare the files to themselves.
    const cells = (line) => line.split('|').map((c) => c.trim().replace(/^`+|`+$/g, '').trim());
    let remote = -1;
    for (const line of raw.split('\n')) {
      if (/^[\s|+\-─│┼]*$/.test(line)) continue;
      // Inside the table every other line is a row. One without a column mark is a row that was cut off, whatever its length.
      if (!line.includes('|')) {
        if (remote !== -1) throw new DriftInputError(`ledger table row is broken: ${line.trim().slice(0, 200)}`);
        continue;
      }
      if (remote === -1) {
        if (/\blocal\b.*\bremote\b/i.test(line)) remote = cells(line).findIndex((c) => /^remote$/i.test(c));
        if (remote === -1) throw new DriftInputError('ledger table has no Local | Remote header before its rows: refusing to guess which column is the database');
        continue;
      }
      const version = cells(line)[remote];
      if (version === undefined) throw new DriftInputError(`ledger table row is broken: ${line.trim().slice(0, 200)}`);
      if (version) entries.push({ version, name: null });
    }
  } else {
    for (const line of raw.split('\n')) {
      if (line.trim()) entries.push(splitVersionName(line.trim()));
    }
  }
  for (const e of entries) {
    if (!VERSION_RE.test(e.version)) throw new DriftInputError(`ledger entry is not a migration version: ${JSON.stringify(e.version)}`);
  }
  if (entries.length === 0) throw new DriftInputError('ledger parsed to zero entries: refusing to continue');
  const seen = new Set();
  for (const e of entries) {
    if (seen.has(e.version)) throw new DriftInputError(`ledger holds version ${e.version} more than once: the read cannot be trusted`);
    seen.add(e.version);
  }
  return entries;
}

function splitVersionName(line) {
  const i = line.indexOf(' ');
  return i === -1 ? { version: line, name: null } : { version: line.slice(0, i), name: line.slice(i + 1).trim() };
}

/** Reads a JSON file, and says which file is broken instead of printing a stack trace. */
function readJson(path, what) {
  const text = readFileSync(path, 'utf8');
  try {
    return JSON.parse(text);
  } catch {
    throw new DriftInputError(`${what} is not valid JSON: ${path}`);
  }
}

export function loadMap(path) {
  const map = readJson(path, 'the ledger map');
  if (!map || typeof map !== 'object') throw new DriftInputError('the ledger map is not an object');
  for (const key of ['prodProjectRef', 'migrationsDir', 'identitySentinels', 'mapped', 'held']) {
    if (map[key] === undefined) throw new DriftInputError(`ledger map is missing "${key}"`);
  }
  const text = (v) => typeof v === 'string' && v !== '';
  const shapes = {
    prodProjectRef: text(map.prodProjectRef),
    migrationsDir: text(map.migrationsDir),
    identitySentinels: Array.isArray(map.identitySentinels) && map.identitySentinels.length > 0 && map.identitySentinels.every(text),
    mapped: Array.isArray(map.mapped) && map.mapped.every((m) => text(m?.file) && text(m?.ledgerVersion)),
    held: Array.isArray(map.held) && map.held.every((h) => text(h?.file) && text(h?.kind) && text(h?.reason)),
  };
  for (const [key, ok] of Object.entries(shapes)) if (!ok) throw new DriftInputError(`ledger map has a "${key}" that cannot be read`);
  return map;
}

export function listMigrationFiles(dir) {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.sql')) continue;
    const m = FILE_RE.exec(entry.name);
    const sql = readFileSync(join(dir, entry.name), 'utf8');
    files.push(m ? { file: entry.name.slice(0, -4), version: m[1], name: m[2], valid: true, sql } : { file: entry.name.slice(0, -4), valid: false, sql });
  }
  return files.sort((a, b) => a.file.localeCompare(b.file));
}

const DO_BLOCK_RE = /\bdo\s+(\$[A-Za-z_]*\$)([\s\S]*?)\1/gi;
// Single-quoted strings and comments, blanked before scanning (newlines kept so line numbers hold).
const NOISE_RE = /'(?:[^']|'')*'|--[^\n]*|\/\*[\s\S]*?\*\//g;
// Tokens of a DO body: quoted identifiers, words, := and single punctuation marks.
const TOKEN_RE = /"(?:[^"]|"")*"|[A-Za-z_][\w$]*|:=|\S/g;
const IDENT_RE = /^(?:"|[A-Za-z_])/;
// A FROM inside parentheses names a table only when those parentheses hold a query of their own.
const QUERY_WORDS = new Set(['select', 'delete', 'update']);
// Where a PL/pgSQL statement starts: after one of these, the next word is the statement's first word.
const STATEMENT_BREAKS = new Set([';', 'then', 'else', 'loop', 'begin']);
// Statements whose FROM names a role, cursor, file, server or setting, never a table.
const FROM_IS_NOT_A_TABLE = new Set(['revoke', 'fetch', 'move', 'copy', 'import', 'alter']);
// Statements whose USING starts a list of tables that are read (everywhere else USING holds columns, values or an expression).
const USING_NAMES_TABLES = new Set(['delete', 'merge']);
// A parenthesis after FROM or JOIN that opens with one of these holds a query; anything else is a parenthesised join.
const SUBQUERY_STARTS = new Set(['select', 'values', 'with']);
// Clause words that end a table list at the depth it started, so a comma after one is not another table.
const TABLE_LIST_ENDS = new Set(['where', 'group', 'having', 'order', 'limit', 'offset', 'fetch', 'for', 'union', 'intersect', 'except', 'window', 'returning', 'into', 'set', 'values', 'conflict', 'when']);
// What the problem line names when an item in a table list is neither a name, a function call nor a query.
const UNREADABLE_ITEM = 'a table list item this check cannot read';
// RAISE at any level that aborts: EXCEPTION, the bare-message form (defaults to EXCEPTION), SQLSTATE, USING, or a re-raise.
const ABORTING_RAISE_RE = /\braise\b(?!\s+(?:debug|log|info|notice|warning)\b)/i;
// The empty-database skip: a non-aborting RAISE followed directly by RETURN.
const SKIP_RE = /\braise\s+(?:debug|log|info|notice|warning)\b[^;]*;\s*return\s*;/i;

function isCatalog(relation) {
  const parts = relation.replace(/["\s]/g, '').toLowerCase().split('.');
  const schema = parts.length > 1 ? parts[0] : null;
  if (schema === 'pg_catalog' || schema === 'information_schema') return true;
  return schema === null && parts[0].startsWith('pg_');
}

/**
 * The table items that start at tokens[start], the token after FROM, JOIN, USING or a comma in a table list.
 * Only two shapes are known to name no table here: a function call, and a parenthesis that opens a query
 * (its own FROMs are read when the scan reaches them). A plain name is a table. A parenthesis that opens
 * anything else is a parenthesised join, so its first item is read the same way. Whatever is left cannot
 * be classified and is counted as a read, so a shape this check does not know makes the lint stricter.
 */
function tableItems(tokens, lower, start) {
  let i = start;
  for (;;) {
    if (lower[i] === 'only') i += 1;
    if (lower[i] === 'lateral') i += 1;
    if (tokens[i] !== '(') break;
    if (SUBQUERY_STARTS.has(lower[i + 1])) return [];
    i += 1;
  }
  if (!IDENT_RE.test(tokens[i] ?? '')) return [UNREADABLE_ITEM];
  const parts = [tokens[i]];
  while (tokens[i + 1] === '.' && IDENT_RE.test(tokens[i + 2] ?? '')) {
    parts.push(tokens[i + 2]);
    i += 2;
  }
  return tokens[i + 1] === '(' ? [] : [parts.join('.')];
}

/**
 * Every relation a DO body reads through a table list: FROM a, b; a JOIN b; DELETE ... USING a, b;
 * MERGE ... USING a.
 *
 * The word FROM also appears where no table follows, so it is read in context instead of by pattern:
 *  - inside parentheses it names a table only when those parentheses hold their own SELECT, DELETE or
 *    UPDATE. That leaves out extract(epoch from now()), substring(x from 2), trim(both from x) and any
 *    other function written with FROM, without naming them, while a subquery inside one still counts;
 *  - at statement level it names a table (PL/pgSQL allows FROM after any expression, as in
 *    `v := count(*) from t`), except after IS [NOT] DISTINCT and in the statements listed in
 *    FROM_IS_NOT_A_TABLE.
 *
 * A table list runs from its FROM or USING to the next clause word, statement break or closing
 * parenthesis at the same depth. Every comma at that depth inside it starts another item, and every item
 * is read by tableItems, which counts anything it cannot classify as a read.
 *
 * A FROM or an item this cannot place is counted as a read, which can only make the lint stricter (for
 * example `set search_path from current` in a CREATE FUNCTION reads as a table named current).
 *
 * This reads SQL as text and does not run it, so it is an early warning and not the proof. Reads it
 * cannot see: SQL built as a string for EXECUTE, a table reached only through a function or a view, a
 * DELETE or MERGE whose statement starts with WITH, and a FROM in a statement whose CASE branch starts
 * with a column named like one of the FROM_IS_NOT_A_TABLE words. The pull-request job replays every
 * migration on an empty database, and that replay is the check that catches those.
 */
function relationReads(body) {
  const tokens = body.match(TOKEN_RE) ?? [];
  const lower = tokens.map((t) => t.toLowerCase());
  const reads = [];
  // One entry per open parenthesis or square bracket (an array holds commas that are not tables); groups[0] is statement level.
  const groups = [{ query: false, list: false }];
  let first = null; // first word of the current statement
  let atStart = true;
  let joinOpen = false; // a statement-level JOIN is waiting for its ON or USING (col, ...)
  for (let i = 0; i < tokens.length; i += 1) {
    const t = lower[i];
    const topLevel = groups.length === 1;
    if (t === '(' || t === '[') {
      groups.push({ query: false, list: false });
    } else if (t === ')' || t === ']') {
      if (!topLevel) groups.pop();
    } else if (topLevel && STATEMENT_BREAKS.has(t)) {
      atStart = true;
      first = null;
      joinOpen = false;
      groups[0].list = false;
      continue;
    } else if (QUERY_WORDS.has(t)) {
      groups[groups.length - 1].query = true;
    }
    if (topLevel && atStart && t !== '(') {
      first = t;
      atStart = false;
    }
    const group = groups[groups.length - 1];
    let names = t === 'join' || (t === ',' && group.list);
    if (t === 'from') {
      const distinct = lower[i - 1] === 'distinct' && (lower[i - 2] === 'is' || (lower[i - 2] === 'not' && lower[i - 3] === 'is'));
      names = !distinct && (topLevel ? !FROM_IS_NOT_A_TABLE.has(first) : group.query);
      if (names) group.list = true;
    } else if (t === 'using' && topLevel) {
      // After a JOIN, USING holds column names. In DELETE and MERGE it starts the list of tables read.
      names = !joinOpen && USING_NAMES_TABLES.has(first);
      if (names) group.list = true;
      joinOpen = false;
    } else if (TABLE_LIST_ENDS.has(t)) {
      group.list = false;
    }
    if (topLevel && t === 'join') joinOpen = true;
    if (topLevel && t === 'on') joinOpen = false;
    if (names) reads.push(...tableItems(tokens, lower, i + 1));
  }
  return reads;
}

/**
 * Replay rule: the history must apply to an EMPTY database (the PR job does exactly that).
 * A top-level DO block that reads any non-catalog relation is a data seed or a data check. On an
 * empty database those rows are always missing, so such a block must skip with a NOTICE and
 * return BEFORE any aborting RAISE. An aborting RAISE after that skip only runs on a populated
 * database (a conflict guard) and is allowed. Schema guards that read only the catalog (pg_* or information_schema) and
 * RAISE inside function bodies (run later, at call time) are not affected.
 *
 * What this does and does not establish. It reads the SQL as text and never runs it, so it catches the
 * common mistake early and names the file and line. It cannot decide whether a block is safe: it does not
 * follow control flow, so it checks only that a NOTICE-and-RETURN is written before the first aborting
 * RAISE, not that an empty database reaches it (`if false then raise notice ...; return; end if;` passes
 * here). The proof is the replay: the pull-request job starts a local stack, which applies every migration
 * in order to an empty database and fails on the first block that aborts. A test holds that step in the
 * workflow, so this rule is never the only check.
 * Returns a list of problems for one file's SQL.
 */
export function replayBlockers(sql) {
  const text = sql.replace(NOISE_RE, (s) => s.replace(/[^\n]/g, ' '));
  const problems = [];
  for (const m of text.matchAll(DO_BLOCK_RE)) {
    const body = m[2];
    const reads = relationReads(body).filter((r) => !isCatalog(r));
    const abort = body.search(ABORTING_RAISE_RE);
    const skip = body.search(SKIP_RE);
    if (reads.length && abort !== -1 && (skip === -1 || skip > abort)) {
      const line = text.slice(0, m.index).split('\n').length;
      problems.push(`DO block at line ${line} reads ${reads[0]} and can RAISE at an aborting level before any NOTICE-and-RETURN skip; on an empty database it must skip first, so the history replays`);
    }
  }
  return problems;
}

/** Static checks on the file set and the map. Returns a list of problems (empty means clean). */
export function lintMigrations(files, map) {
  const problems = [];
  const seen = new Map();
  for (const f of files) {
    if (!f.valid) {
      problems.push(`${f.file}.sql: name must match <14-digit version>_<lower_snake_name>.sql`);
      continue;
    }
    if (seen.has(f.version)) problems.push(`${f.file}.sql: version ${f.version} is also used by ${seen.get(f.version)}.sql`);
    seen.set(f.version, f.file);
    if (typeof f.sql === 'string') for (const p of replayBlockers(f.sql)) problems.push(`${f.file}.sql: ${p}`);
  }
  const names = new Set(files.map((f) => f.file));
  const claimed = new Map();
  const mappedOnce = new Set();
  for (const m of map.mapped) {
    if (!names.has(m.file)) problems.push(`map: mapped file ${m.file} does not exist`);
    if (mappedOnce.has(m.file)) problems.push(`map: ${m.file} is mapped more than once`);
    mappedOnce.add(m.file);
    if (seen.has(m.ledgerVersion)) problems.push(`map: ledger version ${m.ledgerVersion} is also a real file version`);
    if (claimed.has(m.ledgerVersion)) problems.push(`map: ledger version ${m.ledgerVersion} is claimed by ${claimed.get(m.ledgerVersion)} and ${m.file}`);
    claimed.set(m.ledgerVersion, m.file);
  }
  const mappedFiles = new Set(map.mapped.map((m) => m.file));
  for (const h of map.held) {
    if (!names.has(h.file)) problems.push(`map: held file ${h.file} does not exist`);
    if (mappedFiles.has(h.file)) problems.push(`map: ${h.file} is both mapped and held`);
  }
  return problems;
}

/**
 * Classifies every file against the ledger.
 *  applied        ledger holds the file's own version
 *  mappedApplied  the map says it was applied under another version, and the ledger holds that version
 *  held           not in the ledger; the map says it must not be applied unreviewed (db push WOULD apply it)
 *  unapplied      not in the ledger and not held: what `supabase db push` will apply
 *  orphans        ledger versions with no file of that version; `supabase db push` refuses to run while any exist
 */
export function computeDrift({ files, ledger, map }) {
  const ledgerVersions = new Set(ledger.map((e) => e.version));
  const mapByFile = new Map(map.mapped.map((m) => [m.file, m]));
  const heldFiles = new Map(map.held.map((h) => [h.file, h]));
  const valid = files.filter((f) => f.valid);
  const result = { applied: [], mappedApplied: [], held: [], unapplied: [], orphans: [] };
  for (const f of valid) {
    const mapped = mapByFile.get(f.file);
    if (ledgerVersions.has(f.version)) result.applied.push(f.file);
    else if (mapped && ledgerVersions.has(mapped.ledgerVersion)) result.mappedApplied.push(f.file);
    else if (heldFiles.has(f.file)) result.held.push(f.file);
    else result.unapplied.push(f.file);
  }
  const fileVersions = new Set(valid.map((f) => f.version));
  result.orphans = [...ledgerVersions].filter((v) => !fileVersions.has(v)).sort();
  return result;
}

/**
 * Why a mode fails. Empty list means pass.
 * `approved` (pre-push only) is the list of files the reviewed production-apply.json names for this
 * apply. When given, every file db push would apply must be on it, so arming once never approves a
 * migration merged later: each new file needs its own reviewed, human-merged approval.
 */
export function verdict(drift, mode, approved = null) {
  const why = [];
  if (mode === 'pre-push') {
    for (const f of drift.held) why.push(`held file would be applied unreviewed by db push: ${f}`);
    if (approved !== null) {
      const ok = new Set(approved);
      for (const f of drift.unapplied) if (!ok.has(f)) why.push(`not approved for this apply: ${f} is not listed in production-apply.json approvedFiles`);
    }
    if (drift.orphans.length) why.push(`${drift.orphans.length} ledger version(s) have no file; db push refuses to run until they are repaired (see repair-plan.sh)`);
  } else {
    for (const f of drift.unapplied) why.push(`not applied: ${f}`);
    for (const f of drift.held) why.push(`held and not applied: ${f}`);
    if (drift.orphans.length) why.push(`${drift.orphans.length} ledger version(s) have no file: ${drift.orphans.slice(0, 5).join(', ')}${drift.orphans.length > 5 ? ', ...' : ''}`);
  }
  return why;
}

/**
 * Ledger-only repair commands. Prints text; nothing here runs them.
 *
 * Orphans are split by provenance. A "replaced" orphan is the old ledger version of a file in the map:
 * its replacement is known, so reverting it loses nothing. A "legacy" orphan has no file and no
 * replacement in this repository (early numbered migrations, repair replays, backups). Reverting one
 * deletes real history, so it is printed as a separate decision, never as part of the routine plan.
 * Every plan starts with a full copy of the table: a history row holds the SQL it ran, and removing a
 * replaced row loses that SQL just as surely as removing a legacy one. No release waits for any of this.
 */
export function repairPlan(drift, map, files, ledger = []) {
  const problems = lintMigrations(files, map);
  if (problems.length) throw new DriftInputError(`refusing to print a repair plan from an inconsistent map: ${problems.join('; ')}`);
  const versionOf = new Map(files.filter((f) => f.valid).map((f) => [f.file, f.version]));
  const mappedByFile = new Map(map.mapped.map((m) => [m.file, m]));
  const replacedVersions = new Set(drift.mappedApplied.map((f) => mappedByFile.get(f).ledgerVersion));
  const toApply = drift.mappedApplied.map((f) => versionOf.get(f));
  const replaced = drift.orphans.filter((v) => replacedVersions.has(v));
  const legacy = drift.orphans.filter((v) => !replacedVersions.has(v));
  const nameOf = new Map(ledger.map((e) => [e.version, e.name]));
  const cmd = (status, versions) => `supabase migration repair --workdir apps/web --linked --status ${status} ${versions.join(' ')}`;
  const lines = [
    '# Ledger-only repair for the production database. These commands change the migration history table, never the schema.',
    '# Printed by scripts/db/migration-drift.mjs --repair-plan. Nothing here has been run.',
  ];
  if (!toApply.length && !replaced.length && !legacy.length && !drift.held.length) return [...lines, '', '# Nothing to repair.'].join('\n');
  lines.push('', '# 1. FIRST, copy the whole table (Supabase SQL editor). Every step below adds or removes rows, and a removed row takes the SQL',
    '#    it ran with it. A version and a name alone cannot be put back, so the copy keeps every column:',
    '#      create table supabase_migrations.schema_migrations_saved_<date> as table supabase_migrations.schema_migrations;',
    '#    Then check the copy. Both numbers must be the same, and not 0, before going on:',
    '#      select (select count(*) from supabase_migrations.schema_migrations) as live, (select count(*) from supabase_migrations.schema_migrations_saved_<date>) as saved;',
    '#    To put rows back, insert them from the copy.',
    '#    (scripts/db/__fixtures__/prod-ledger-2026-11-23.txt lists versions and names only. It is not a backup.)');
  if (toApply.length) {
    lines.push('', `# 2. Record ${toApply.length} hand-applied file(s) under their own file version:`, cmd('applied', toApply));
    for (const f of drift.mappedApplied) lines.push(`#    ${versionOf.get(f)} ${f.slice(15)} (was recorded as ${mappedByFile.get(f).ledgerVersion})`);
  }
  if (replaced.length) {
    lines.push('', `# 3. Remove the ${replaced.length} old ledger row(s) that step 2 replaces. The SQL each one ran stays only in the copy from step 1.`, cmd('reverted', replaced));
  }
  if (legacy.length) {
    lines.push('', `# 4. DECISION NEEDED. ${legacy.length} ledger row(s) have no file and no replacement in this repository (early numbered migrations, repair replays, backups).`,
      '#    Releases do not need this. Removing them deletes real migration history (the schema is untouched), including the SQL each row',
      '#    ran, which would then exist only in the copy from step 1.',
      cmd('reverted', legacy));
    for (const v of legacy.filter((x) => nameOf.get(x))) lines.push(`#    ${v} ${nameOf.get(v)}`);
  }
  if (drift.held.length) {
    lines.push('', '# 5. Held files. Do NOT run these blindly. For each, check read-only whether its objects exist in production.',
      '#    Exists: record it with `supabase migration repair ... --status applied <version>`.',
      '#    Missing: remove its entry from "held" in scripts/db/migration-ledger-map.json in a reviewed change, then approve it in scripts/db/production-apply.json.');
    for (const f of drift.held) {
      const h = map.held.find((x) => x.file === f);
      lines.push(`#    ${f} [${h.kind}]: ${h.reason}`);
    }
  }
  return lines.join('\n');
}

/** The fingerprint an approval is tied to: the exact SQL that was reviewed. */
export const fingerprint = (sql) => createHash('sha256').update(sql).digest('hex');

/**
 * The approvals in production-apply.json: `[{ "file": name without .sql, "sha256": fingerprint of that file,
 * "check": how to see afterwards that it did its work }]`.
 * The check is needed because a recorded version is not a result: some files skip their work with a NOTICE when
 * something they need is missing, and are recorded all the same. The job prints it. It does not run it.
 * One bad entry refuses the whole list. Skipping it and releasing the rest would release something nobody approved as
 * a set, and a file may need the one that was skipped.
 */
export function parseApprovals(armed) {
  if (!armed || typeof armed !== 'object' || !Array.isArray(armed.approvedFiles)) throw new DriftInputError('production-apply.json needs an "approvedFiles" list: nothing is approved');
  const seen = new Set();
  return armed.approvedFiles.map((entry, i) => {
    const keys = entry && typeof entry === 'object' && !Array.isArray(entry) ? Object.keys(entry).sort().join() : '';
    const refuse = (what) => { throw new DriftInputError(`approvedFiles entry ${i + 1} ${what}: the whole list is refused`); };
    if (keys !== 'check,file,sha256') refuse('must hold exactly "file", "sha256" and "check"');
    if (typeof entry.file !== 'string' || !FILE_RE.test(`${entry.file}.sql`)) refuse('needs a "file" that is a migration name without .sql');
    if (typeof entry.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(entry.sha256)) refuse('needs a "sha256" that is the fingerprint --approval prints');
    if (typeof entry.check !== 'string' || !/^\S[^\p{Cc}]{8,298}\S$/u.test(entry.check)) refuse('needs a "check" of one line, 10 to 300 characters, saying how to see that the file did its work');
    if (seen.has(entry.file)) throw new DriftInputError(`approvedFiles lists ${entry.file} more than once: the whole list is refused`);
    seen.add(entry.file);
    return { file: entry.file, sha256: entry.sha256, check: entry.check };
  });
}

/** Stands in for a version the history already holds. If it ever runs, it stops the push before anything after it. */
const placeholder = (version) => ({
  name: `${version}_already_recorded.sql`,
  sql: `-- Version ${version} is already in the production history. This placeholder must never run.\ndo $$ begin raise exception 'placeholder for ${version} must never run'; end $$;\n`,
});

/**
 * The release folder: exactly what `supabase db push` may see for this apply.
 *
 * `db push` refuses to run while the database history holds a version with no file, and it would apply every file the
 * history does not hold. So it is never pointed at the migrations folder. It gets a folder of its own, holding:
 *  - a placeholder for every version already in the history, never that version's own SQL. If a history row vanished
 *    between the read and the push, `db push` would run the file standing for it, so that file must be one that stops;
 *  - the approved files. The only SQL in the folder that can change anything is SQL somebody approved.
 * Every approved file must be waiting to be applied. One that is already recorded, under its own version or another,
 * is refused and not skipped: "nothing to do" would read as "released".
 */
export function releasePlan({ files, ledger, map, approved }) {
  const drift = computeDrift({ files, ledger, map });
  const why = [];
  const known = new Map(files.filter((f) => f.valid).map((f) => [f.file, f]));
  const held = new Set(map.held.map((h) => h.file));
  const recordedAs = new Map(map.mapped.map((m) => [m.file, m.ledgerVersion]));
  for (const { file, sha256 } of approved) {
    if (!known.has(file)) why.push(`approved file does not exist: ${file}`);
    else if (drift.applied.includes(file)) why.push(`approved file is already in the production history, take it off approvedFiles: ${file}`);
    else if (drift.mappedApplied.includes(file)) why.push(`approved file is already in the production history as ${recordedAs.get(file)}, take it off approvedFiles: ${file}`);
    else if (held.has(file)) why.push(`approved file is still held in migration-ledger-map.json: ${file}`);
    else if (fingerprint(known.get(file).sql) !== sha256) why.push(`approved file has changed since it was approved: ${file}`);
  }
  const ok = new Set(approved.map((a) => a.file));
  const apply = drift.unapplied.filter((f) => ok.has(f));
  const staged = [
    ...ledger.map((e) => placeholder(e.version)),
    ...apply.map((f) => ({ name: `${f}.sql`, sql: known.get(f).sql })),
  ];
  return { why, apply, leftOut: [...drift.unapplied.filter((f) => !ok.has(f)), ...drift.held], staged };
}

/** The files `supabase db push --dry-run` says it would apply. */
export const wouldPush = (text) => [...String(text).replace(ANSI_RE, '').matchAll(/^\s*•\s+(\S+)\.sql\s*$/gm)].map((m) => m[1]);
/** The files `supabase db push` says it started to apply. */
export const didPush = (text) => [...String(text).replace(ANSI_RE, '').matchAll(/^\s*Applying migration (\S+)\.sql\.\.\.\s*$/gm)].map((m) => m[1]);

const repeats = (list) => [...new Set(list.filter((f, i) => list.indexOf(f) !== i))];
/** One whole line of the output, word for word. "not up to date" is not "up to date". */
const saysLine = (text, words) => String(text).replace(ANSI_RE, '').split(/\r?\n/).some((l) => l.trim() === words);

/** Before the push: the Supabase CLI's own list must be the plan, file for file. */
export function dryRunVerdict({ plan, output }) {
  const listed = wouldPush(output);
  const why = [
    ...plan.why,
    ...plan.apply.filter((f) => !listed.includes(f)).map((f) => `the dry run would not apply an approved file: ${f}`),
    ...listed.filter((f) => !plan.apply.includes(f)).map((f) => `the dry run would apply a file nobody approved: ${f}`),
    ...repeats(listed).map((f) => `the dry run names a file more than once: ${f}`),
  ];
  const nothing = saysLine(output, 'Remote database is up to date.');
  if (!listed.length && !nothing) why.push('the dry run output names no file and does not say the database is up to date: it cannot be read');
  if (listed.length && nothing) why.push('the dry run output names files and also says the database is up to date: it cannot be read');
  return why;
}

/** How GitHub says the push step ended. */
const PUSH_RESULTS = ['success', 'failure', 'cancelled'];

/**
 * After an apply. Empty means one thing only: the push succeeded, it applied the approved files and nothing else, and
 * the history gained exactly those and lost nothing.
 *
 * All three are needed. "Applying migration X" is printed when a file starts, not when it ends, so after a push that
 * did not succeed no line and no history row proves a file was released: something else may have recorded that version.
 * Then this never passes. It only lists what is in the history, for the person who has to look.
 */
export function releaseVerdict({ files, before, after, map, approved, output, result }) {
  if (!PUSH_RESULTS.includes(result)) throw new DriftInputError(`the push result must be one of ${PUSH_RESULTS.join(', ')}, not ${JSON.stringify(result)}`);
  const plan = releasePlan({ files, ledger: before, map, approved });
  const expected = new Set(plan.apply.map((f) => f.slice(0, 14)));
  const was = new Set(before.map((e) => e.version));
  const is = new Set(after.map((e) => e.version));
  const pushed = didPush(output);
  const recorded = plan.apply.filter((f) => is.has(f.slice(0, 14)) && pushed.includes(f));
  const ended = [];
  if (result !== 'success') {
    ended.push(`the push did not succeed (${result}): nothing is confirmed as released`);
    for (const f of recorded) ended.push(`in the history after a push that did not succeed, look at the database before relying on it: ${f}`);
  } else if (plan.apply.length && !saysLine(output, 'Finished supabase db push.')) ended.push('the push output does not say that it finished: it cannot be read');
  return [
    ...plan.why,
    ...ended,
    ...plan.apply.filter((f) => !is.has(f.slice(0, 14))).map((f) => `approved and not applied: ${f}`),
    ...plan.apply.filter((f) => is.has(f.slice(0, 14)) && !pushed.includes(f)).map((f) => `in the history, but not applied by this release: ${f}`),
    ...pushed.filter((f) => !plan.apply.includes(f)).map((f) => `the push ran a file nobody approved: ${f}`),
    ...repeats(pushed).map((f) => `the push names a file more than once: ${f}`),
    ...[...was].filter((v) => !is.has(v)).map((v) => `history row lost: ${v}`),
    ...[...is].filter((v) => !was.has(v) && !expected.has(v)).map((v) => `history row nobody approved: ${v}`),
  ];
}

/** The repository arming switch: a committed file only a reviewed, human-merged change can flip. */
export function checkArmed({ armed, map }) {
  const why = [];
  if (!armed || typeof armed !== 'object') why.push('production-apply.json is unreadable: refusing to apply');
  else {
    if (armed.armed !== true) why.push('production apply is not armed: scripts/db/production-apply.json has "armed": false');
    if (armed.projectRef !== map.prodProjectRef) why.push('production-apply.json projectRef does not match the ledger map');
  }
  return why;
}

/** Production identity: the linked project ref and the ledger history must match what this repo expects. */
export function checkIdentity({ linkedRef, ledger, map }) {
  const why = [];
  if (!linkedRef) why.push('no linked project ref was read: refusing to guess which database this is');
  else if (linkedRef.trim() !== map.prodProjectRef) why.push(`linked project ref ${linkedRef.trim()} is not the production ref in the ledger map`);
  const have = new Set(ledger.map((e) => e.version));
  for (const s of map.identitySentinels) if (!have.has(s)) why.push(`ledger lacks identity sentinel ${s}: this does not look like the Unite-Group production history`);
  return why;
}

// ── Schema lint baseline (UNI-2757, UNI-3531) ───────────────────────────────
//
// `supabase db lint` reports errors in function bodies. Errors that were already on main are listed,
// one by one, in lint-baseline.json; the check fails on any error NOT listed (a new regression) and on
// any listed entry that no longer occurs (a fix, so the entry must be removed). An allow-list that
// must match exactly, never a mute: no wildcards, no "ignore all".

const lintKey = (e) => `${e.function}|${e.sqlState}|${e.message}`;

/** Reads lint-baseline.json. Throws DriftInputError on any malformed, duplicate or wildcard entry. */
export function parseLintBaseline(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new DriftInputError('lint baseline is not valid JSON');
  }
  if (!data || !Array.isArray(data.entries)) throw new DriftInputError('lint baseline needs an "entries" array');
  const seen = new Set();
  return data.entries.map((e, i) => {
    for (const field of ['function', 'sqlState', 'message', 'reason', 'ticket']) {
      if (typeof e?.[field] !== 'string' || e[field].trim() === '') throw new DriftInputError(`lint baseline entry ${i}: "${field}" must be a non-empty string`);
    }
    if (!/^[a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*$/.test(e.function)) throw new DriftInputError(`lint baseline entry ${i}: function must be an exact schema.name, got ${e.function}`);
    if (!/^[0-9A-Z]{5}$/.test(e.sqlState)) throw new DriftInputError(`lint baseline entry ${i}: sqlState must be a five-character code, got ${e.sqlState}`);
    if (!/^[A-Z]+-\d+$/.test(e.ticket)) throw new DriftInputError(`lint baseline entry ${i}: ticket must be a ticket id such as UNI-1234, got ${e.ticket}`);
    if (/[*%?]/.test(e.message)) throw new DriftInputError(`lint baseline entry ${i}: message must be the exact text, not a pattern`);
    const entry = { function: e.function, sqlState: e.sqlState, message: e.message.trim(), reason: e.reason, ticket: e.ticket };
    const key = lintKey(entry);
    if (seen.has(key)) throw new DriftInputError(`lint baseline entry ${i} duplicates ${key}`);
    seen.add(key);
    return entry;
  });
}

/**
 * Reads the captured output of `supabase db lint` (stdout and stderr together) and returns its
 * error-level issues. Fails closed: output with neither a JSON result nor the CLI's own
 * no-errors line is an input error, never "no errors".
 */
export function parseDbLint(text) {
  const start = text.search(/^\[/m);
  if (start === -1) {
    if (/No schema errors found/i.test(text)) return [];
    throw new DriftInputError('db lint output holds no JSON result and no "No schema errors found" line');
  }
  const end = text.lastIndexOf(']');
  let data;
  try {
    data = JSON.parse(text.slice(start, end + 1));
  } catch {
    throw new DriftInputError('db lint JSON result cannot be parsed');
  }
  if (!Array.isArray(data)) throw new DriftInputError('db lint result is not an array');
  const found = [];
  for (const fn of data) {
    if (typeof fn?.function !== 'string' || !Array.isArray(fn.issues)) throw new DriftInputError('db lint result entry lacks function or issues');
    for (const issue of fn.issues) {
      if (issue?.level !== 'error') continue;
      found.push({ function: fn.function, sqlState: String(issue.sqlState ?? ''), message: String(issue.message ?? '').trim() });
    }
  }
  return found;
}

/** Problems from comparing found lint errors with the baseline. Empty means pass. */
export function compareDbLint(found, baseline) {
  const known = new Set(baseline.map(lintKey));
  const occurring = new Set(found.map(lintKey));
  const problems = [];
  for (const e of found) if (!known.has(lintKey(e))) problems.push(`new schema lint error (not in lint-baseline.json): ${e.function} ${e.sqlState} ${e.message}`);
  for (const e of baseline) if (!occurring.has(lintKey(e))) problems.push(`stale baseline entry, the error no longer occurs: ${e.function} ${e.sqlState} ${e.message} (${e.ticket}); remove it from lint-baseline.json`);
  return problems;
}

function parseArgs(argv) {
  const args = { mode: 'report', json: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) throw new DriftInputError(`${a} needs a value`);
      i += 1;
      // An empty value, such as an unset variable, must not read as "option not given".
      if (!argv[i].trim()) throw new DriftInputError(`${a} needs a value`);
      return argv[i];
    };
    if (a === '--ledger') args.ledger = next();
    else if (a === '--map') args.map = next();
    else if (a === '--db-lint') args.dbLint = next();
    else if (a === '--lint-baseline') args.lintBaseline = next();
    else if (a === '--dir') args.dir = next();
    else if (a === '--armed-file') args.armedFile = next();
    else if (a === '--mode') args.mode = next();
    else if (a === '--stage') args.stage = next();
    else if (a === '--since') args.since = next();
    else if (a === '--pushed') args.pushed = next();
    else if (a === '--push-result') args.pushResult = next();
    else if (a === '--dry-run') args.dryRun = next();
    else if (a === '--approval') args.approval = next();
    else if (a === '--identity') args.identity = next();
    else if (a === '--json') args.json = true;
    else if (a === '--lint') args.lint = true;
    else if (a === '--repair-plan') args.repairPlan = true;
    else if (a === '--require-armed') args.requireArmed = true;
    else throw new DriftInputError(`unknown argument ${a}`);
  }
  if (!['report', 'pre-push'].includes(args.mode)) throw new DriftInputError(`unknown mode ${args.mode}`);
  // One job per run. Two would mean one of them is skipped without a word.
  const jobs = { '--db-lint': args.dbLint, '--lint': args.lint, '--approval': args.approval, '--require-armed': args.requireArmed, '--identity': args.identity, '--repair-plan': args.repairPlan, '--stage': args.stage, '--dry-run': args.dryRun, '--since': args.since };
  const asked = Object.keys(jobs).filter((k) => jobs[k]);
  if (asked.length > 1) throw new DriftInputError(`${asked.join(' and ')} cannot be used together`);
  if (new Set([args.since, args.pushed, args.pushResult].map(Boolean)).size > 1) throw new DriftInputError('--since, --pushed and --push-result are needed together');
  for (const k of ['stage', 'dryRun']) if (args[k] && args.mode !== 'pre-push') throw new DriftInputError(`${k === 'stage' ? '--stage' : '--dry-run'} needs --mode pre-push`);
  if (args.since && args.mode !== 'report') throw new DriftInputError('--since needs --mode report');
  return args;
}

export function main(argv, out = console) {
  const args = parseArgs(argv);
  if (args.dbLint) {
    const baseline = parseLintBaseline(readFileSync(args.lintBaseline ?? join(HERE, 'lint-baseline.json'), 'utf8'));
    const found = parseDbLint(readFileSync(args.dbLint, 'utf8'));
    const why = compareDbLint(found, baseline);
    for (const w of why) out.error(`db-lint: ${w}`);
    out.log(why.length ? `db-lint: FAILED (${why.length} problem(s))` : `db-lint: OK (${found.length} error(s), all in the baseline; ${baseline.length} baseline entries, all still occurring)`);
    return why.length ? 1 : 0;
  }
  const map = loadMap(args.map ?? join(HERE, 'migration-ledger-map.json'));
  const files = listMigrationFiles(args.dir ?? join(ROOT, map.migrationsDir));
  if (files.length === 0) throw new DriftInputError('no migration files found: refusing to report a clean state from an empty directory');
  const problems = lintMigrations(files, map);
  if (args.lint) {
    for (const p of problems) out.error(`lint: ${p}`);
    out.log(problems.length ? `lint: ${problems.length} problem(s)` : `lint: ${files.length} migration file(s) clean`);
    return problems.length ? 1 : 0;
  }
  if (args.approval) {
    const file = files.find((f) => f.valid && f.file === args.approval.replace(/\.sql$/, ''));
    if (!file) throw new DriftInputError(`no migration file of that name: ${args.approval}`);
    out.log(JSON.stringify({ file: file.file, sha256: fingerprint(file.sql), check: '' }));
    return 0;
  }
  if (args.requireArmed) {
    const armed = readJson(args.armedFile ?? join(HERE, 'production-apply.json'), 'the arming file');
    const why = checkArmed({ armed, map });
    if (!why.length) parseApprovals(armed);
    for (const w of why) out.error(`armed: ${w}`);
    out.log(why.length ? 'armed: NO' : 'armed: yes');
    return why.length ? 1 : 0;
  }
  if (!args.ledger) throw new DriftInputError('--ledger <file> is required');
  const ledger = parseLedger(readFileSync(args.ledger, 'utf8'));
  if (args.identity) {
    const linkedRef = readFileSync(args.identity, 'utf8');
    const why = checkIdentity({ linkedRef, ledger, map });
    for (const w of why) out.error(`identity: ${w}`);
    out.log(why.length ? 'identity: FAILED' : `identity: OK (project ref ${map.prodProjectRef}, ${map.identitySentinels.length} sentinels present)`);
    return why.length ? 1 : 0;
  }
  if (problems.length) {
    for (const p of problems) out.error(`lint: ${p}`);
    return 1;
  }
  const drift = computeDrift({ files, ledger, map });
  if (args.repairPlan) {
    out.log(repairPlan(drift, map, files, ledger));
    return 0;
  }
  let approved = null;
  if (args.mode === 'pre-push' || args.since) {
    // Fail closed: an unreadable file, or a list with one bad entry, throws. Nothing is applied from part of a list.
    approved = parseApprovals(readJson(args.armedFile ?? join(HERE, 'production-apply.json'), 'the arming file'));
  }
  if (args.stage) {
    const plan = releasePlan({ files, ledger, map, approved });
    out.log(`history ${ledger.length} versions; ${plan.apply.length} file(s) to apply`);
    for (const f of plan.apply) out.log(`will apply: ${f}`);
    for (const f of plan.leftOut) out.log(`left out, not approved: ${f}`);
    for (const w of plan.why) out.error(`RELEASE: ${w}`);
    if (plan.why.length) return 1;
    mkdirSync(args.stage, { recursive: true });
    if (readdirSync(args.stage).length) throw new DriftInputError(`the release folder is not empty: ${args.stage}`);
    for (const f of plan.staged) writeFileSync(join(args.stage, f.name), f.sql);
    out.log('pre-push: OK');
    return 0;
  }
  if (args.dryRun) {
    const plan = releasePlan({ files, ledger, map, approved });
    const why = dryRunVerdict({ plan, output: readFileSync(args.dryRun, 'utf8') });
    for (const w of why) out.error(`RELEASE: ${w}`);
    out.log(why.length ? 'dry run: FAILED' : `dry run: OK (it would apply the ${plan.apply.length} approved file(s) and nothing else)`);
    return why.length ? 1 : 0;
  }
  if (args.since) {
    const lost = releaseVerdict({ files, before: parseLedger(readFileSync(args.since, 'utf8')), after: ledger, map, approved, output: readFileSync(args.pushed, 'utf8'), result: args.pushResult });
    for (const w of lost) out.error(`RELEASE: ${w}`);
    out.log(lost.length ? 'report: FAILED' : 'report: OK (the push succeeded, and the history gained the approved files and nothing else)');
    // Versions are all this step can see. What the files did is for somebody to look at.
    if (!lost.length) for (const { file, check } of approved) out.log(`recorded, result not checked here. Now check ${file}: ${check}`);
    return lost.length ? 1 : 0;
  }
  const why = verdict(drift, args.mode, approved && approved.map((a) => a.file));
  if (approved) why.push(...releasePlan({ files, ledger, map, approved }).why);
  if (args.json) out.log(JSON.stringify({ mode: args.mode, ok: why.length === 0, why, ...drift }, null, 2));
  else {
    out.log(`files ${files.length}: applied ${drift.applied.length}, applied under another version ${drift.mappedApplied.length}, held ${drift.held.length}, unapplied ${drift.unapplied.length}, ledger orphans ${drift.orphans.length}`);
    if (args.mode === 'pre-push') for (const f of drift.unapplied) out.log(`will apply: ${f}`);
    for (const w of why) out.error(`DRIFT: ${w}`);
    out.log(why.length ? `${args.mode}: FAILED` : `${args.mode}: OK`);
  }
  return why.length ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (e) {
    if (e instanceof DriftInputError || typeof e.code === 'string') {
      console.error(`migration-drift: ${e.message}`);
      process.exitCode = 2;
    } else throw e;
  }
}
