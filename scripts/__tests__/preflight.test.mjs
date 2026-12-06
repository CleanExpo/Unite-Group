/**
 * Preflight coverage and correctness gates.
 *
 * The load-bearing test here is "every ci.yml job is accounted for". Preflight's
 * value is entirely a claim about CI — "green here means green there" — and that
 * claim decays the moment someone adds a CI job and forgets this table. A stale
 * preflight is worse than none: it green-lights a push, CI goes red, and the
 * Vercel preview build that failure rides along with has already been paid for.
 * So the drift fails a test rather than a pull request.
 *
 * The Vercel ignore-step tests guard the opposite asymmetry: skipping a build
 * that was needed leaves production serving stale code. Those tests pin the
 * fail-open behaviour so an "optimisation" cannot quietly invert it.
 */
import { strict as assert } from 'node:assert';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { JOBS, UNREPRODUCIBLE, jobMatches } from '../lib/preflight-jobs.mjs';
import * as preflightJobs from '../lib/preflight-jobs.mjs';
import { WEB_BUILD_INPUTS, affectsWebBuild } from '../lib/web-build-inputs.mjs';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CI_PATH = resolve(repoRoot, '.github/workflows/ci.yml');

test('Windows preflight launches npm through Node without flattening argv', () => {
  assert.equal(typeof preflightJobs.buildJobInvocation, 'function');
  const nodeExecutable = 'C:\\Program Files & Tools\\node.exe';
  const args = ['run', 'probe', '--', 'literal & echo unexpected', 'space value'];
  assert.deepEqual(preflightJobs.buildJobInvocation('npm', args, {
    platform: 'win32', nodeExecutable,
  }), {
    executable: nodeExecutable,
    args: ['C:\\Program Files & Tools\\node_modules\\npm\\bin\\npm-cli.js', ...args],
  });
  assert.deepEqual(args, ['run', 'probe', '--', 'literal & echo unexpected', 'space value']);
});

test('preflight preserves non-Windows npm and other command invocations', () => {
  assert.equal(typeof preflightJobs.buildJobInvocation, 'function');
  for (const [platform, executable] of [['linux', 'npm'], ['darwin', 'npm'], ['win32', 'node'], ['win32', 'python3']]) {
    const args = ['a file', '& literal'];
    assert.deepEqual(preflightJobs.buildJobInvocation(executable, args, { platform }), {
      executable, args,
    });
  }
});

test('preflight invocation passes literal metacharacters to a real child without a shell', () => {
  const values = ['space value', '& echo unexpected', '$(not-a-command)', 'semi;colon', '"quoted"'];
  const invocation = preflightJobs.buildJobInvocation(process.execPath, [
    '-e', 'process.stdout.write(JSON.stringify(process.argv.slice(1)))', '--', ...values,
  ]);
  const result = spawnSync(invocation.executable, invocation.args, { encoding: 'utf8', shell: false });
  assert.equal(result.error, undefined);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), values);
});

for (const exitCode of [0, 7]) {
  test(`preflight executes an installed npm child and preserves exit ${exitCode}`, (t) => {
    const fixture = mkdtempSync(resolve(tmpdir(), 'preflight runner & argv '));
    t.after(() => rmSync(fixture, { recursive: true, force: true }));
    const runner = resolve(fixture, 'scripts/preflight.mjs');
    mkdirSync(dirname(runner), { recursive: true });
    mkdirSync(resolve(fixture, 'scripts/lib'), { recursive: true });
    copyFileSync(resolve(repoRoot, 'scripts/preflight.mjs'), runner);
    copyFileSync(resolve(repoRoot, 'scripts/check-commit-messages.mjs'), resolve(fixture, 'scripts/check-commit-messages.mjs'));
    const jobsUrl = pathToFileURL(resolve(repoRoot, 'scripts/lib/preflight-jobs.mjs')).href;
    writeFileSync(resolve(fixture, 'scripts/lib/preflight-jobs.mjs'), `
      import * as actual from ${JSON.stringify(jobsUrl)};
      export const buildJobInvocation = actual.buildJobInvocation;
      export const JOBS = [{ label: 'npm child probe', cmd: ['npm', ['run', 'probe', '--', '${exitCode}']] }];
      export const UNREPRODUCIBLE = {};
      export const jobMatches = () => true;
    `);
    writeFileSync(resolve(fixture, 'package.json'), JSON.stringify({
      private: true, scripts: { probe: 'node probe.cjs' },
    }));
    writeFileSync(resolve(fixture, 'probe.cjs'), `
      console.log('PREFLIGHT_CHILD_CWD=' + process.cwd());
      process.exitCode = Number(process.argv[2]);
    `);
    const result = spawnSync(process.execPath, [runner, '--all', '--base', 'HEAD'], {
      cwd: fixture, encoding: 'utf8', shell: false,
      env: { ...process.env, npm_config_update_notifier: 'false' },
    });
    assert.equal(result.error, undefined);
    assert.equal(result.status, exitCode === 0 ? 0 : 1, result.stdout + result.stderr);
    assert.ok(result.stdout.includes(`PREFLIGHT_CHILD_CWD=${realpathSync(fixture)}`), result.stdout + result.stderr);
    assert.match(result.stdout, exitCode === 0 ? /PASS\s+npm child probe/ : /FAIL \([^\n]+\) — exit 7/);
    assert.doesNotMatch(result.stdout, /could not run npm/);
    // UNI-3797: preflight always states the commit-time hook state (here UNKNOWN: the fixture is no git repo).
    assert.match(result.stdout, /^Commit-msg hook: (active|INSTALLED BUT NOT REACHED|NOT INSTALLED|UNKNOWN)/m);
  });
}

/**
 * Parse the top-level job ids out of ci.yml without a YAML dependency: they are
 * the two-space-indented `key:` lines inside the `jobs:` block. Deliberately
 * literal — a real YAML parser would be more code and another dependency in the
 * readiness kernel's stdlib-only lane.
 */
function ciJobIds() {
  const lines = readFileSync(CI_PATH, 'utf8').split('\n');
  const start = lines.findIndex((l) => /^jobs:\s*$/.test(l));
  assert.notEqual(start, -1, 'ci.yml must declare a top-level `jobs:` block');
  const ids = [];
  for (const line of lines.slice(start + 1)) {
    if (/^\S/.test(line)) break; // dedented out of `jobs:`
    const m = /^ {2}([A-Za-z0-9_-]+):\s*$/.exec(line);
    if (m) ids.push(m[1]);
  }
  return ids;
}

test('ci.yml parses to a plausible job list', () => {
  const ids = ciJobIds();
  assert.ok(ids.length >= 10, `expected >=10 ci.yml jobs, parsed ${ids.length}: ${ids.join(', ')}`);
  // Positive control: a job known to exist must be found. Without this the
  // parser could return garbage and the coverage test below would still pass
  // by comparing two empty-ish sets.
  assert.ok(ids.includes('web'), 'parser failed to find the `web` job');
});

test('every ci.yml job is either mirrored in preflight or explicitly unreproducible', () => {
  const covered = new Set([...JOBS.map((j) => j.ciJob), ...Object.keys(UNREPRODUCIBLE)]);
  const missing = ciJobIds().filter((id) => !covered.has(id));
  assert.deepEqual(
    missing,
    [],
    `ci.yml job(s) not represented in scripts/lib/preflight-jobs.mjs: ${missing.join(', ')}. ` +
      'Add a JOBS entry (with the command that reproduces it locally) or an UNREPRODUCIBLE entry ' +
      'explaining why it cannot run on a developer machine.',
  );
});

test('preflight declares no job that ci.yml does not have', () => {
  const ids = new Set(ciJobIds());
  const orphans = [...JOBS.map((j) => j.ciJob), ...Object.keys(UNREPRODUCIBLE)].filter((j) => !ids.has(j));
  assert.deepEqual(orphans, [], `preflight references non-existent ci.yml job(s): ${orphans.join(', ')}`);
});

test('cheap gates run unconditionally; expensive gates are path-scoped', () => {
  for (const job of JOBS) {
    const scoped = Boolean(job.paths?.length);
    assert.ok(
      job.always ? !scoped : scoped,
      `${job.id}: a job must be either always-run or path-scoped, never both or neither`,
    );
  }
});

test('an empty diff selects only the always-run gates', () => {
  const selected = JOBS.filter((j) => jobMatches(j, []));
  assert.ok(selected.length > 0, 'always-run gates must exist so a docs-only change still gets checked');
  assert.ok(selected.every((j) => j.always), 'no path-scoped gate may fire on an empty diff');
});

test('--all selects every gate', () => {
  assert.equal(JOBS.filter((j) => jobMatches(j, [], true)).length, JOBS.length);
});

test('changed paths select the expected gate', () => {
  const pick = (files) => JOBS.filter((j) => jobMatches(j, files)).map((j) => j.id);
  assert.ok(pick(['apps/web/src/app/page.tsx']).includes('web'));
  assert.ok(pick(['apps/workspace/src/main.tsx']).includes('workspace'));
  assert.ok(pick(['packages/spine/packages/spine/src/x.ts']).includes('spine'));
  assert.ok(!pick(['docs/brain/NEXUS.md']).includes('web'), 'a docs change must not trigger verify:web');
  assert.ok(pick(['apps/web/pnpm-lock.yaml']).includes('dependency-audit'), 'lockfiles match by basename');
  assert.ok(
    pick(['tools/complete-requires-push/complete_requires_push.py']).includes('complete-requires-push'),
    'the UNI-2643 gate must run when its own tree changes',
  );
  assert.ok(
    !pick(['docs/brain/NEXUS.md']).includes('complete-requires-push'),
    'a docs change must not trigger complete-requires-push',
  );
});

// ── apps/web build-input surface ─────────────────────────────────────────────

test('repo-root prebuild inputs are treated as apps/web build inputs', () => {
  // These four are the reason the trigger set is wider than apps/web/. If a
  // refactor narrows it back to the directory, production starts serving a
  // stale portfolio/capability registry after an edit that Vercel skipped.
  for (const f of [
    '.portfolio/PORTFOLIO.yaml',
    '.claude/agents/reviewer.md',
    '.claude/skills/live-verify/SKILL.md',
    '.mcp.json',
  ]) {
    assert.ok(affectsWebBuild([f]), `${f} must count as an apps/web build input`);
  }
});

test('the portfolio sync reads both declared root inputs and writes byte-identical outputs', (t) => {
  // Execute the real sync script in an isolated repository-shaped fixture.
  // The previous source-text assertion depended on Prettier's quote style, so
  // a semantically correct double-quoted path failed only after remote CI.
  const fixture = mkdtempSync(resolve(tmpdir(), 'unite-prebuild-'));
  t.after(() => rmSync(fixture, { recursive: true, force: true }));

  const fixtureScript = resolve(fixture, 'apps/web/scripts/sync-portfolio-registry.mjs');
  mkdirSync(dirname(fixtureScript), { recursive: true });
  mkdirSync(resolve(fixture, '.portfolio'), { recursive: true });
  copyFileSync(resolve(repoRoot, 'apps/web/scripts/sync-portfolio-registry.mjs'), fixtureScript);

  const portfolio = 'portfolio-registry-fixture\n';
  const controlPlane = '{"schema":"control-plane-fixture"}\n';
  writeFileSync(resolve(fixture, '.portfolio/PORTFOLIO.yaml'), portfolio);
  writeFileSync(resolve(fixture, '.portfolio/CONTROL-PLANE.v1.json'), controlPlane);

  execFileSync(process.execPath, [fixtureScript], {
    cwd: fixture,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  assert.equal(
    readFileSync(resolve(fixture, 'apps/web/data/command-centre/portfolio.yaml'), 'utf8'),
    portfolio,
  );
  assert.equal(
    readFileSync(resolve(fixture, 'apps/web/data/command-centre/control-plane.v1.json'), 'utf8'),
    controlPlane,
  );
  assert.ok(WEB_BUILD_INPUTS.includes('.portfolio/'), '.portfolio/ must be a declared web build input');
});

test('the declared capability prebuild inputs match what the sync script actually reads', () => {
  // Guards the header claim rather than trusting it: if a sync script starts
  // reading a new repo-root path, this fails instead of silently widening the
  // set of edits Vercel would wrongly skip.
  const source = readFileSync(resolve(repoRoot, 'apps/web/scripts/sync-capability-registry.mjs'), 'utf8');
  for (const [needle, declared] of [
    ["'.claude', 'agents'", '.claude/agents/'],
    ["'.claude', 'skills'", '.claude/skills/'],
    ["'.mcp.json'", '.mcp.json'],
  ]) {
    assert.ok(source.includes(needle), `expected the capability sync to read ${needle} — has the prebuild changed?`);
    assert.ok(WEB_BUILD_INPUTS.includes(declared), `${declared} must be declared in WEB_BUILD_INPUTS`);
  }
});

test('the mission-authority policy apps/web imports is an apps/web build input (UNI-2779)', () => {
  // may.ts imports scripts/nexus-runner/mission-authority.json; a policy-only
  // merge that skipped the build would leave production on the old policy.
  assert.ok(affectsWebBuild(['scripts/nexus-runner/mission-authority.json']));
});

test('unrelated changes do not affect the apps/web build', () => {
  assert.equal(affectsWebBuild(['docs/convergence/runbook.md', 'apps/workspace/src/a.ts']), false);
});

// ── Vercel ignore step — fail-open contract ──────────────────────────────────
// Vercel's contract is inverted: exit 0 SKIPS the build, exit 1 BUILDS.

const IGNORE = resolve(repoRoot, 'scripts/vercel-ignore-build.mjs');
const SKIP = 0;
const BUILD = 1;

function runIgnore(env) {
  const r = execFileSync('node', [IGNORE], {
    cwd: repoRoot,
    encoding: 'utf8',
    env: { ...process.env, ...env },
    // Non-zero exit is the BUILD signal, not a failure — capture it.
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return { code: 0, out: r };
}

function ignoreExitCode(env) {
  try {
    runIgnore(env);
    return SKIP;
  } catch (err) {
    return err.status;
  }
}

/**
 * git that returns null instead of throwing.
 *
 * Needed because CI checks out at depth 1 (actions/checkout default), so any
 * commit's parent is simply absent — `rev-parse HEAD^` exits 128 rather than
 * returning a SHA. The history-dependent test below detects that and skips,
 * instead of failing for a reason that has nothing to do with the code.
 */
function tryGit(args) {
  try {
    return execFileSync('git', args, {
      cwd: repoRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return null;
  }
}

test('missing baseline SHA builds rather than skips', () => {
  assert.equal(
    ignoreExitCode({ VERCEL_GIT_PREVIOUS_SHA: '', VERCEL_GIT_COMMIT_SHA: 'HEAD' }),
    BUILD,
    'with no baseline the script cannot prove irrelevance, so it must build',
  );
});

test('a baseline SHA absent from the clone builds rather than skips', () => {
  assert.equal(
    ignoreExitCode({
      // Well-formed but non-existent object — the shallow-clone case.
      VERCEL_GIT_PREVIOUS_SHA: '0000000000000000000000000000000000000000',
      VERCEL_GIT_COMMIT_SHA: 'HEAD',
    }),
    BUILD,
    'an unresolvable baseline must build, never skip',
  );
});

test('a real range touching apps/web builds', (t) => {
  // Needs two connected commits. CI checks out at depth 1, so this is a skip
  // there and real coverage on any full clone (developer machines, and the
  // Vercel build environment this actually runs in). Skipping loudly beats
  // failing for an absent parent, and beats a silent `return` that reads as a
  // pass — the positive path would then be uncovered everywhere without saying so.
  const sha = tryGit(['log', '--format=%H', '-1', '--', 'apps/web']);
  if (!sha) return t.skip('no apps/web history in this checkout (shallow clone)');
  const parent = tryGit(['rev-parse', `${sha}^`]);
  if (!parent) return t.skip('parent commit absent — shallow clone, cannot form a range');
  assert.equal(
    ignoreExitCode({ VERCEL_GIT_PREVIOUS_SHA: parent, VERCEL_GIT_COMMIT_SHA: sha }),
    BUILD,
    'a commit that changed apps/web must build',
  );
});

test('a real range touching nothing apps/web depends on skips', (t) => {
  // The other half of the positive path, and the one that actually saves money:
  // prove a real docs-only commit SKIPS. Same shallow-clone caveat.
  const shas = tryGit(['log', '--format=%H', '-40', 'HEAD']);
  if (!shas) return t.skip('no history in this checkout');
  for (const sha of shas.split('\n').filter(Boolean)) {
    const parent = tryGit(['rev-parse', `${sha}^`]);
    if (!parent) continue;
    const files = tryGit(['diff', '--name-only', `${parent}..${sha}`]);
    if (!files) continue;
    const list = files.split('\n').filter(Boolean);
    if (list.length === 0 || affectsWebBuild(list)) continue;
    assert.equal(
      ignoreExitCode({ VERCEL_GIT_PREVIOUS_SHA: parent, VERCEL_GIT_COMMIT_SHA: sha }),
      SKIP,
      `commit ${sha.slice(0, 8)} touches nothing apps/web depends on and must skip`,
    );
    return;
  }
  t.skip('no non-apps/web commit available in this checkout');
});

test('a redeploy of the same commit builds', () => {
  // Env-var-only changes are applied by redeploying the SAME commit. The diff
  // between a commit and itself is always empty, so without this guard such a
  // redeploy is always skipped and the new env never reaches production.
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repoRoot, encoding: 'utf8' }).trim();
  assert.equal(
    ignoreExitCode({ VERCEL_GIT_PREVIOUS_SHA: head, VERCEL_GIT_COMMIT_SHA: head }),
    BUILD,
    'previous SHA equal to current SHA is a deliberate redeploy and must build',
  );
});

test('THE LOCAL READINESS GATE RUNS EVERY TEST CI RUNS', () => {
  /*
   * CI used to hand-copy the readiness test list. The comparison below then
   * allowed the local list to be a superset, leaving locally enforced guards
   * absent remotely. Delegating to one package script makes parity structural:
   * changing that script changes both boundaries in the same commit.
   */
  const packageJson = JSON.parse(readFileSync(resolve(repoRoot, 'package.json'), 'utf8'));
  assert.match(
    packageJson.scripts['verify:readiness'],
    /node --test scripts\/__tests__\//u,
    'verify:readiness must still execute the readiness kernel',
  );

  const ci = readFileSync(CI_PATH, 'utf8');
  const kernel = /Test readiness kernel\n\s+run: ([^\n]+)/u.exec(ci);
  assert.notEqual(kernel, null, 'ci.yml must still declare a "Test readiness kernel" step');
  assert.equal(
    kernel[1].trim(),
    'npm run verify:readiness',
    'CI must call the local readiness SSOT instead of maintaining a partial copied command',
  );
});

const ideaEvidenceProducerNames = ['review-collector', 'journey-witness', 'admin'];
const ideaEvidenceProducerScripts = [
  ...ideaEvidenceProducerNames.map(name => `scripts/idea-evidence-${name}.mjs`),
  'scripts/idea-value-event.mjs',
];
const ideaEvidenceProducerTests = [
  ...ideaEvidenceProducerNames.map(name => `scripts/__tests__/idea-evidence-${name}.test.mjs`),
  'scripts/__tests__/idea-value-event.test.mjs',
];

test('idea evidence producers share the same post-install CI and local verification command', () => {
  const { scripts } = JSON.parse(readFileSync(resolve(repoRoot, 'package.json'), 'utf8'));
  assert.equal(scripts['verify:idea-evidence'], `node --test ${ideaEvidenceProducerTests.join(' ')}`);
  const localCommands = scripts['verify:web'].split(' && ');
  const localInstall = localCommands.indexOf('corepack pnpm@9.15.0 install --frozen-lockfile');
  const localControls = localCommands.indexOf('npm --prefix ../.. run verify:idea-evidence');
  assert.ok(localInstall >= 0 && localControls > localInstall, 'local producer controls require the frozen app dependency installation first');
  assert.deepEqual(JOBS.find(job => job.id === 'web').cmd, ['npm', ['run', 'verify:web']]);
  const lines = readFileSync(CI_PATH, 'utf8').split('\n');
  const start = lines.indexOf('  web:');
  const next = lines.findIndex((line, index) => index > start && /^ {2}[A-Za-z0-9_-]+:\s*$/.test(line));
  const web = lines.slice(start, next === -1 ? undefined : next).join('\n');
  assert.match(web, /name: Test idea evidence producers\n\s+run: npm --prefix \.\.\/\.\. run verify:idea-evidence/u);
  assert.ok(web.indexOf('run: pnpm install --frozen-lockfile') >= 0 && web.indexOf('run: npm --prefix ../.. run verify:idea-evidence') > web.indexOf('run: pnpm install --frozen-lockfile'), 'CI producer controls require the frozen app dependency installation first');
});

test('stdlib-only readiness does not import the app-dependent evidence producer suite', () => {
  const { scripts } = JSON.parse(readFileSync(resolve(repoRoot, 'package.json'), 'utf8'));
  assert.equal(ideaEvidenceProducerTests.some(path => scripts['verify:readiness'].includes(path)) || scripts['verify:readiness'].includes('verify:idea-evidence'), false);
});

for (const path of [...ideaEvidenceProducerScripts, ...ideaEvidenceProducerTests]) {
  test(`preflight selects post-install web verification for ${path}`, () => {
    assert.equal(jobMatches(JOBS.find(job => job.id === 'web'), [path]), true);
  });
}

test('the release contract cannot omit local preflight or authoritative remote readback', () => {
  const packageJson = JSON.parse(readFileSync(resolve(repoRoot, 'package.json'), 'utf8'));
  assert.equal(
    packageJson.scripts['verify:pr-candidate'],
    'node scripts/preflight.mjs --keep-going',
    'every release candidate must run the complete locally reproducible CI mirror',
  );
  const keeper = readFileSync(resolve(repoRoot, '.claude/skills/keeper-gate/SKILL.md'), 'utf8');
  assert.match(keeper, /npm run verify:pr-candidate/u);
  assert.match(keeper, /repository-required check runs from\n  GitHub for the exact pushed SHA/u);
  assert.match(keeper, /caller-supplied check\n  list, resettable attempt counter/u);
  assert.match(keeper, /Pending, absent, skipped, unknown, or\n  mismatched required evidence is not green/u);
  assert.match(keeper, /approval_pending/u);
});
