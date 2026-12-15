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
 *   ... [--base <ref>] [--all] [--list]
 *
 * Changes are the committed diff from merge-base(<base>, HEAD) to HEAD (default base
 * origin/main) plus uncommitted and untracked files. When no base can be resolved, every
 * package is checked: an unknown diff never selects nothing.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { JOBS, STATIC_CHECKS, buildJobInvocation, jobMatches } from './lib/preflight-jobs.mjs';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const MODES = ['type-check', 'lint'];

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

function git(args) {
  return execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function tryGit(args) {
  try {
    return git(args);
  } catch {
    return null;
  }
}

/** { files, base } — base null means it could not be resolved, so every package is checked. */
export function changedFiles(baseRef) {
  const candidates = baseRef ? [baseRef] : ['origin/main', 'main'];
  const ref = candidates.find((r) => tryGit(['rev-parse', '--verify', '--quiet', `${r}^{commit}`]));
  if (!ref) return { files: [], base: null };
  const mergeBase = tryGit(['merge-base', ref, 'HEAD']);
  if (!mergeBase) return { files: [], base: null };
  const set = new Set();
  // A failing diff throws: a read that failed must never look like an empty change.
  for (const args of [
    ['diff', '--name-only', `${mergeBase}...HEAD`],
    ['diff', '--name-only'],
    ['diff', '--name-only', '--cached'],
    ['ls-files', '--others', '--exclude-standard'],
  ]) {
    git(args).split('\n').filter(Boolean).forEach((f) => set.add(f));
  }
  return { files: [...set], base: `${ref} (merge-base ${mergeBase.slice(0, 12)})` };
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
  const mode = argv[0];
  const valueOf = (flag) => {
    const i = argv.indexOf(flag);
    return i !== -1 ? argv[i + 1] : null;
  };
  if (!MODES.includes(mode)) {
    console.error(`usage: changed-package-checks.mjs <${MODES.join('|')}> [--base <ref>] [--all] [--list]`);
    return 2;
  }
  let all = argv.includes('--all');
  let files = [];
  if (!all) {
    const found = changedFiles(valueOf('--base'));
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
  if (argv.includes('--list')) return 0;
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

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exit(main(process.argv.slice(2)));
  } catch (err) {
    console.error(`changed-package-checks: ${err instanceof Error ? err.message : err}`);
    process.exit(1);
  }
}
