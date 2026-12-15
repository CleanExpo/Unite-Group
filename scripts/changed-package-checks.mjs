#!/usr/bin/env node
/**
 * Root `type-check` and `lint`: run the lint or type-check of every package this change
 * touches, and nothing else (UNI-4036).
 *
 * WHY. The PR release gate takes its pre-review static check from the ROOT package.json's
 * `type-check` / `lint` scripts. Unite-Group keeps those inside each package, so the root
 * declared neither, and the receipt runner refused every Dependabot and other-agent PR before
 * review ("declares no type-check, typecheck or lint script"). A person then had to hand it
 * per-package commands. These two scripts give the runner one command that is right for any
 * change: the package gates the change selects (scripts/lib/preflight-jobs.mjs JOBS, the
 * table that mirrors ci.yml), with the commands their CI jobs already run (STATIC_CHECKS).
 *
 * Tests are not run here: the per-package CI jobs run them on every push, and the gate reads
 * those jobs from .github/pr-release-gate-full-suite.
 *
 * Usage:
 *   node scripts/changed-package-checks.mjs type-check   # frozen install, then type-check
 *   node scripts/changed-package-checks.mjs lint         # install only if node_modules is absent
 *   ... [--base <ref> | --all] [--list]   (anything else is a usage error, exit 2)
 *
 * Changes are the committed diff from merge-base(<base>, HEAD) to HEAD plus uncommitted and
 * untracked files. The default base is exactly refs/remotes/origin/main, looked up without
 * Git's short-name guessing. When it is missing, unreadable or shares no history with HEAD,
 * every package is checked: an unknown diff never selects nothing. An explicit --base must be
 * a full commit id or a full ref name (refs/...), so a tag or branch with a colliding short
 * name cannot stand in for it; one that does not resolve is an error.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JOBS, STATIC_CHECKS, buildJobInvocation, jobMatches } from './lib/preflight-jobs.mjs';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const MODES = ['type-check', 'lint'];

export class UsageError extends Error {}

/**
 * The steps to run, in JOBS order: [{ id, cwd, install: [bin, args] | null, check: [bin, args] }].
 * `hasModules(cwd)` says whether that package already has node_modules (lint reuses them).
 */
export function planStaticChecks(mode, files, { all = false, hasModules = () => false } = {}) {
  if (!MODES.includes(mode)) throw new Error(`mode must be one of ${MODES.join(', ')}, not ${mode}`);
  const steps = [];
  for (const job of JOBS) {
    const entry = STATIC_CHECKS[job.id];
    if (!entry || !entry[mode] || job.always) continue;
    if (!jobMatches(job, files, all)) continue;
    const install = mode === 'type-check' || !hasModules(entry.cwd) ? entry.install : null;
    steps.push({ id: job.id, cwd: entry.cwd, install, check: entry[mode] });
  }
  return steps;
}

function git(args, cwd) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

const FULL_SHA = /^[0-9a-f]{40}([0-9a-f]{24})?$/;
export const DEFAULT_BASE = 'refs/remotes/origin/main';

/** The commit id `ref` names exactly (a full ref name or full commit id), or null. */
function exactCommit(ref, cwd) {
  if (FULL_SHA.test(ref)) return tryGit(['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], cwd);
  // show-ref --verify takes the name as written: no tag, branch or remote is tried in its place.
  const line = tryGit(['show-ref', '--verify', ref], cwd);
  if (!line) return null;
  return tryGit(['rev-parse', '--verify', '--quiet', `${line.split(' ')[0]}^{commit}`], cwd);
}

function tryGit(args, cwd) {
  try {
    return git(args, cwd).trim();
  } catch {
    return null;
  }
}

/**
 * { files, base } for the repository at `cwd`. base null means no default base resolved, so
 * every package is checked. Paths are read NUL-separated (-z), so a name Git would quote
 * (non-ASCII, quotes, newlines) arrives as itself, and with --no-renames, so a moved file
 * reports the package it left as well as the one it joined.
 */
export function changedFiles(baseRef, cwd = repoRoot) {
  // Every read runs at the worktree top, so all four sources report root-relative paths.
  const top = git(['rev-parse', '--show-toplevel'], cwd).trim();
  const ref = baseRef ?? DEFAULT_BASE;
  const commit = exactCommit(ref, top);
  if (!commit) {
    if (baseRef) throw new Error(`--base ${baseRef} is not a commit in this repository`);
    return { files: [], base: null };
  }
  const mergeBase = tryGit(['merge-base', commit, 'HEAD'], top);
  if (!mergeBase) {
    if (baseRef) throw new Error(`--base ${baseRef} shares no history with HEAD`);
    return { files: [], base: null };
  }
  const set = new Set();
  // A failing diff throws: a read that failed must never look like an empty change.
  for (const args of [
    ['diff', '--name-only', '--no-renames', '-z', `${mergeBase}...HEAD`],
    ['diff', '--name-only', '--no-renames', '-z'],
    ['diff', '--name-only', '--no-renames', '-z', '--cached'],
    ['ls-files', '-z', '--others', '--exclude-standard'],
  ]) {
    git(args, top).split('\0').filter(Boolean).forEach((f) => set.add(f));
  }
  return { files: [...set], base: `${ref} (merge-base ${mergeBase.slice(0, 12)})` };
}

/** { mode, base, all, list }, or a UsageError. Every argument is accounted for. */
export function parseArgs(argv) {
  const [mode, ...rest] = argv;
  if (!MODES.includes(mode)) throw new UsageError(`the first argument must be ${MODES.join(' or ')}`);
  const out = { mode, base: null, all: false, list: false };
  for (let i = 0; i < rest.length; i += 1) {
    const arg = rest[i];
    if (arg === '--all' || arg === '--list') {
      out[arg.slice(2)] = true;
    } else if (arg === '--base') {
      const value = rest[i + 1];
      if (out.base !== null) throw new UsageError('--base given twice');
      if (!value || value.startsWith('-')) throw new UsageError('--base needs a ref');
      if (!FULL_SHA.test(value) && !value.startsWith('refs/')) {
        throw new UsageError(`--base must be a full commit id or a full ref name such as ${DEFAULT_BASE}, not ${JSON.stringify(value)}`);
      }
      out.base = value;
      i += 1;
    } else {
      throw new UsageError(`unknown argument ${JSON.stringify(arg)}`);
    }
  }
  if (out.all && out.base !== null) throw new UsageError('--all and --base cannot be combined');
  return out;
}

function run([bin, args], cwd) {
  const invocation = buildJobInvocation(bin, args);
  console.log(`  $ ${[bin, ...args].join(' ')}   (in ${cwd})`);
  const proc = spawnSync(invocation.executable, invocation.args, {
    cwd: resolve(repoRoot, cwd), stdio: 'inherit', shell: false,
  });
  if (proc.error) throw new Error(`could not run ${bin} in ${cwd}: ${proc.error.message}`);
  return proc.status ?? 1;
}

function main(argv) {
  const { mode, base, list, all: allFlag } = parseArgs(argv);
  let all = allFlag;
  let files = [];
  if (!all) {
    const found = changedFiles(base);
    if (found.base === null) {
      console.log(`${mode}: no base ref could be resolved, so every package is checked`);
      all = true;
    } else {
      files = found.files;
      console.log(`${mode}: ${files.length} changed file(s) against ${found.base}`);
    }
  }
  const steps = planStaticChecks(mode, files, {
    all, hasModules: (cwd) => existsSync(resolve(repoRoot, cwd, 'node_modules')),
  });
  if (steps.length === 0) {
    console.log(`${mode}: the change touches no package with a ${mode} step in CI; nothing to run`);
    return 0;
  }
  console.log(`${mode}: ${steps.map((s) => s.id).join(', ')}`);
  if (list) return 0;
  const failed = [];
  for (const step of steps) {
    if (!existsSync(resolve(repoRoot, step.cwd))) {
      console.log(`\n▸ ${step.id}: FAIL — ${step.cwd} is missing`);
      failed.push(step.id);
      continue;
    }
    console.log(`\n▸ ${step.id} ${mode}`);
    const status = (step.install ? run(step.install, step.cwd) : 0) || run(step.check, step.cwd);
    console.log(`  ${status === 0 ? 'PASS' : `FAIL (exit ${status})`}`);
    if (status !== 0) failed.push(step.id);
  }
  if (failed.length) {
    console.log(`\n${mode}: FAILED in ${failed.join(', ')}`);
    return 1;
  }
  console.log(`\n${mode}: PASS (${steps.map((s) => s.id).join(', ')})`);
  return 0;
}

// import.meta.main (Node >= 24.2; package.json pins >= 24.14.1) is true only for the entry module,
// however it was invoked (a symlink included), and never for an import.
if (import.meta.main) {
  try {
    process.exit(main(process.argv.slice(2)));
  } catch (err) {
    const usage = err instanceof UsageError;
    console.error(`changed-package-checks: ${err instanceof Error ? err.message : err}`);
    if (usage) console.error(`usage: changed-package-checks.mjs <${MODES.join('|')}> [--base <ref> | --all] [--list]`);
    process.exit(usage ? 2 : 1);
  }
}
