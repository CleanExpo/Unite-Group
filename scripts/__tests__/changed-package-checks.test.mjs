/**
 * Root `type-check` / `lint` selection (UNI-4036).
 *
 * The PR release gate's receipt runner calls these two root scripts on every PR it
 * receipts. The failure that matters is a touched package being skipped: the runner would
 * then record a passing static check for a package nobody checked. So the tests pin that a
 * change selects its package, that an unrelated change selects nothing, and that a new
 * package gate added to JOBS without a STATIC_CHECKS entry fails here, not on a PR.
 */
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { JOBS, STATIC_CHECKS } from '../lib/preflight-jobs.mjs';
import { planStaticChecks } from '../changed-package-checks.mjs';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const ids = (steps) => steps.map((s) => s.id);

test('every path-scoped package gate in JOBS (npm run verify:*) has a static-check entry', () => {
  const packageGates = JOBS.filter((j) => !j.always && j.cmd[0] === 'npm' && /^verify:/.test(j.cmd[1][1] ?? ''));
  assert.ok(packageGates.length >= 8, `expected the package gates, found ${packageGates.length}`);
  for (const job of packageGates) {
    assert.ok(STATIC_CHECKS[job.id], `JOBS '${job.id}' runs ${job.cmd[1].join(' ')} but has no STATIC_CHECKS entry`);
    assert.ok(STATIC_CHECKS[job.id]['type-check'], `STATIC_CHECKS '${job.id}' has no type-check step`);
  }
  for (const id of Object.keys(STATIC_CHECKS)) {
    assert.ok(JOBS.some((j) => j.id === id), `STATIC_CHECKS '${id}' names no JOBS entry`);
  }
});

test('each static-check command is one the package CI chain already runs', () => {
  const scripts = JSON.parse(readFileSync(resolve(repoRoot, 'package.json'), 'utf8')).scripts;
  for (const job of JOBS) {
    const entry = STATIC_CHECKS[job.id];
    if (!entry) continue;
    const chain = scripts[job.cmd[1][1]];
    for (const mode of ['type-check', 'lint']) {
      if (!entry[mode]) continue;
      const [bin, args] = entry[mode];
      const words = args.filter((a) => !a.startsWith('pnpm@')).join(' ');
      assert.ok(chain.includes(words), `${job.id} ${mode} '${bin} ${args.join(' ')}' is not in ${job.cmd[1][1]}: ${chain}`);
    }
  }
});

test('a dependency bump in one package selects that package only', () => {
  const steps = planStaticChecks('type-check', ['packages/pi-ceo-operator-mcp/package-lock.json']);
  assert.deepEqual(ids(steps), ['mcp']);
  assert.deepEqual(steps[0].install, ['npm', ['ci']], 'type-check must install from the lockfile the PR changed');
});

test('apps/web changes select web for both type-check and lint', () => {
  assert.deepEqual(ids(planStaticChecks('type-check', ['apps/web/src/app/page.tsx'])), ['web']);
  assert.deepEqual(ids(planStaticChecks('lint', ['apps/web/pnpm-lock.yaml'])), ['web']);
});

test('repo-root inputs to the web build select web (shared table with preflight)', () => {
  assert.deepEqual(ids(planStaticChecks('type-check', ['.claude/skills/x/SKILL.md'])), ['web']);
});

test('lint runs only where CI lints: workspace and empire lint scripts are not run', () => {
  assert.deepEqual(ids(planStaticChecks('lint', ['apps/workspace/src/a.ts', 'apps/empire/src/b.ts'])), []);
  assert.deepEqual(ids(planStaticChecks('type-check', ['apps/workspace/src/a.ts', 'apps/empire/src/b.ts'])), ['workspace', 'empire']);
});

test('a change outside every package selects nothing', () => {
  assert.deepEqual(ids(planStaticChecks('type-check', ['docs/x.md', 'scripts/foo.mjs'])), []);
});

test('--all selects every package with a step for the mode', () => {
  assert.equal(planStaticChecks('type-check', [], { all: true }).length, Object.keys(STATIC_CHECKS).length);
  assert.deepEqual(ids(planStaticChecks('lint', [], { all: true })), ['web']);
});

test('lint installs only when node_modules is absent; type-check always installs', () => {
  const files = ['apps/web/src/a.ts'];
  assert.ok(planStaticChecks('lint', files, { hasModules: () => false })[0].install);
  assert.equal(planStaticChecks('lint', files, { hasModules: () => true })[0].install, null);
  assert.ok(planStaticChecks('type-check', files, { hasModules: () => true })[0].install);
});

test('an unknown mode is refused', () => {
  assert.throws(() => planStaticChecks('test', []), /mode must be one of/);
});

test('root package.json routes type-check and lint to this script', () => {
  const scripts = JSON.parse(readFileSync(resolve(repoRoot, 'package.json'), 'utf8')).scripts;
  assert.equal(scripts['type-check'], 'node scripts/changed-package-checks.mjs type-check');
  assert.equal(scripts.lint, 'node scripts/changed-package-checks.mjs lint');
});
