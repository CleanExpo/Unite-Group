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
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { JOBS, STATIC_CHECKS, buildJobInvocation } from '../lib/preflight-jobs.mjs';
import { UsageError, changedFiles, parseArgs, planStaticChecks } from '../changed-package-checks.mjs';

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

test('each static-check cwd, install and command is a whole step of the package verify chain', () => {
  const scripts = JSON.parse(readFileSync(resolve(repoRoot, 'package.json'), 'utf8')).scripts;
  for (const job of JOBS) {
    const entry = STATIC_CHECKS[job.id];
    if (!entry) continue;
    const name = job.cmd[1][1];
    // Whole `&&` segments, compared exactly: a binary, version, argument or folder that
    // differs from the chain CI runs is a different command, not a near match.
    const segments = scripts[name].split('&&').map((s) => s.trim());
    assert.equal(segments[0], `cd ${entry.cwd}`, `${job.id}: ${name} does not start in ${entry.cwd}`);
    // The frozen install is required and is the chain's own first step after `cd`.
    assert.ok(entry.install, `${job.id}: no install step`);
    assert.equal([entry.install[0], ...entry.install[1]].join(' '), segments[1], `${job.id}: install is not ${name}'s install`);
    // Each mode runs a command of its own kind, never the install or the other mode's command.
    const typeCheck = [entry['type-check'][0], ...entry['type-check'][1]].join(' ');
    assert.match(typeCheck, /\b(type-?check|tsc --noEmit|run build)\b/, `${job.id}: type-check runs '${typeCheck}'`);
    if (entry.lint) {
      const lint = [entry.lint[0], ...entry.lint[1]].join(' ');
      assert.match(lint, /\brun lint\b/, `${job.id}: lint runs '${lint}'`);
    }
    for (const [what, step] of [['install', entry.install], ['type-check', entry['type-check']], ['lint', entry.lint]]) {
      if (!step) continue;
      const command = [step[0], ...step[1]].join(' ');
      assert.ok(segments.includes(command), `${job.id} ${what} '${command}' is not a step of ${name}: ${scripts[name]}`);
    }
  }
});

test('a dependency bump in one package selects that package only', () => {
  const steps = planStaticChecks('type-check', ['packages/pi-ceo-operator-mcp/package-lock.json']);
  assert.deepEqual(ids(steps), ['mcp']);
  assert.deepEqual(steps[0].install, ['npm', ['ci']], 'type-check must install from the lockfile the PR changed');
});

test("every package's committed manifest and lockfile select that package", () => {
  for (const [id, entry] of Object.entries(STATIC_CHECKS)) {
    const files = ['package.json', 'package-lock.json', 'pnpm-lock.yaml']
      .map((name) => `${entry.cwd}/${name}`)
      .filter((path) => existsSync(resolve(repoRoot, path)));
    assert.ok(files.length >= 2, `${id}: expected a manifest and a lockfile in ${entry.cwd}, found ${files}`);
    for (const path of files) {
      assert.ok(ids(planStaticChecks('type-check', [path])).includes(id), `${path} does not select ${id}`);
    }
  }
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

test('every static-check binary launches on Windows without a shell', () => {
  const nodeExecutable = 'C:\\Program Files\\nodejs\\node.exe';
  const expected = {
    npm: 'C:\\Program Files\\nodejs\\node_modules\\npm\\bin\\npm-cli.js',
    npx: 'C:\\Program Files\\nodejs\\node_modules\\npm\\bin\\npx-cli.js',
    corepack: 'C:\\Program Files\\nodejs\\node_modules\\corepack\\dist\\corepack.js',
  };
  for (const entry of Object.values(STATIC_CHECKS)) {
    for (const [bin, args] of [entry.install, entry['type-check'], entry.lint].filter(Boolean)) {
      assert.ok(expected[bin], `no Windows entrypoint is known for '${bin}'`);
      assert.deepEqual(buildJobInvocation(bin, args, { platform: 'win32', nodeExecutable }), {
        executable: nodeExecutable, args: [expected[bin], ...args],
      });
    }
  }
});

test('an unknown mode is refused', () => {
  assert.throws(() => planStaticChecks('test', []), /mode must be one of/);
});

test('build inputs outside a package folder select it (premium-visuals, manifest, founder queue, contract)', () => {
  for (const path of ['packages/premium-visuals/src/index.ts', 'media.manifest.json', 'docs/governance/FOUNDER-QUEUE.md']) {
    assert.deepEqual(ids(planStaticChecks('type-check', [path])), ['web'], path);
  }
  assert.deepEqual(ids(planStaticChecks('type-check', ['contracts/control-plane/v1.ts'])), ['workspace']);
});

// A throwaway repository: main holds the base, HEAD the change. Never the real checkout.
function fixtureRepo(t) {
  const dir = mkdtempSync(join(realpathSync(tmpdir()), 'changed-package-checks-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const run = (...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  run('init', '-q', '-b', 'main');
  run('config', 'user.email', 'fixture@example.invalid');
  run('config', 'user.name', 'fixture');
  run('config', 'core.quotepath', 'true');
  run('config', 'core.excludesFile', '/dev/null');
  const write = (path, text = 'x\n') => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  };
  write('apps/web/src/a.ts');
  write('README.md');
  run('add', '-A');
  run('commit', '-q', '-m', 'base');
  run('checkout', '-q', '-b', 'topic');
  return { dir, run, write };
}

test('a non-ASCII filename selects its package when committed, staged or untracked', (t) => {
  const { dir, run, write } = fixtureRepo(t);
  write('apps/web/src/café.ts');
  assert.deepEqual(changedFiles('refs/heads/main', dir).files, ['apps/web/src/café.ts'], 'untracked');
  run('add', '-A');
  assert.deepEqual(changedFiles('refs/heads/main', dir).files, ['apps/web/src/café.ts'], 'staged');
  run('commit', '-q', '-m', 'add');
  const { files } = changedFiles('refs/heads/main', dir);
  assert.deepEqual(files, ['apps/web/src/café.ts'], 'committed');
  assert.deepEqual(ids(planStaticChecks('type-check', files)), ['web']);
});

test('a file moved out of a package still selects the package it left', (t) => {
  const { dir, run } = fixtureRepo(t);
  run('mv', 'apps/web/src/a.ts', 'docs-a.ts');
  run('commit', '-q', '-m', 'move');
  const { files } = changedFiles('refs/heads/main', dir);
  assert.ok(files.includes('apps/web/src/a.ts'), `the old path is reported: ${files}`);
  assert.deepEqual(ids(planStaticChecks('type-check', files)), ['web']);
});

test('a tag named origin/main cannot stand in for the remote-tracking ref', (t) => {
  const { dir, run } = fixtureRepo(t);
  run('update-ref', 'refs/remotes/origin/main', 'main');
  run('commit', '-q', '--allow-empty', '-m', 'empty');
  run('mv', 'apps/web/src/a.ts', 'apps/web/src/b.ts');
  run('commit', '-q', '-m', 'move');
  run('tag', 'origin/main', 'HEAD');
  const { files, base } = changedFiles(null, dir);
  assert.match(base, /^refs\/remotes\/origin\/main /);
  assert.deepEqual(ids(planStaticChecks('type-check', files)), ['web']);
});

test('an explicit --base that is not a commit is an error, never "nothing to run"', (t) => {
  const { dir } = fixtureRepo(t);
  assert.throws(() => changedFiles('no-such-ref', dir), /is not a commit/);
});

test('arguments are parsed strictly', () => {
  assert.deepEqual(parseArgs(['lint', '--base', 'refs/heads/main', '--list']), { mode: 'lint', base: 'refs/heads/main', all: false, list: true });
  const sha = 'a'.repeat(40);
  assert.equal(parseArgs(['lint', '--base', sha]).base, sha);
  for (const bad of [
    ['test'], [], ['type-check', '--base'], ['type-check', '--base', ''], ['type-check', '--base', '--list'],
    ['type-check', '--base', 'a', '--base', 'b'], ['type-check', '--unknown'], ['type-check', '--al'],
    ['type-check', '--all', '--base', 'refs/heads/main'],
    // Short names are refused: a tag or branch with the same short name could stand in for them.
    ['type-check', '--base', 'main'], ['type-check', '--base', 'origin/main'], ['type-check', '--base', 'abc1234'],
  ]) {
    assert.throws(() => parseArgs(bad), UsageError, JSON.stringify(bad));
  }
});

test('the CLI runs when invoked through a symlink, and a bad argument exits 2', (t) => {
  const dir = mkdtempSync(join(realpathSync(tmpdir()), 'changed-package-checks-link-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const link = join(dir, 'link.mjs');
  try {
    symlinkSync(resolve(repoRoot, 'scripts/changed-package-checks.mjs'), link);
  } catch (err) {
    if (err.code === 'EPERM' && process.platform === 'win32') return t.skip('symlinks need a privilege on Windows');
    throw err;
  }
  const listed = spawnSync(process.execPath, [link, 'type-check', '--all', '--list'], { encoding: 'utf8' });
  assert.equal(listed.status, 0, listed.stderr);
  assert.match(listed.stdout, /type-check: web, workspace/);
  const bad = spawnSync(process.execPath, [link, 'type-check', '--bogus'], { encoding: 'utf8' });
  assert.equal(bad.status, 2, bad.stdout + bad.stderr);
});

// The CLI copied into a fixture repository, so its repo root is the fixture, never this checkout.
function cliFixture(t) {
  const fx = fixtureRepo(t);
  for (const path of ['scripts/changed-package-checks.mjs', 'scripts/lib/preflight-jobs.mjs', 'scripts/lib/web-build-inputs.mjs']) {
    fx.write(path, readFileSync(resolve(repoRoot, path), 'utf8'));
  }
  fx.run('add', '-A');
  fx.run('commit', '-q', '-m', 'scripts');
  fx.run('branch', '-f', 'main', 'HEAD');
  const cli = (...args) => spawnSync(process.execPath, [join(fx.dir, 'scripts/changed-package-checks.mjs'), ...args], {
    cwd: fx.dir, encoding: 'utf8', env: { ...process.env, npm_config_offline: 'true' },
  });
  return { ...fx, cli };
}

test('with no default base the CLI checks every package, never nothing', (t) => {
  const { run, cli } = cliFixture(t);
  run('branch', '-m', 'main', 'trunk');
  const out = cli('type-check', '--list');
  assert.equal(out.status, 0, out.stdout + out.stderr);
  assert.match(out.stdout, /no base ref could be resolved, so every package is checked/);
  assert.match(out.stdout, /type-check: web, workspace, autopilot, mcp, spine, spec-board, mission-control-local, empire/);
});

test('a failing install exits 1 and its check does not run', (t) => {
  const { run, write, cli } = cliFixture(t);
  write('packages/pi-ceo-operator-mcp/package.json', '{"name":"fixture","version":"0.0.0","scripts":{"build":"exit 0"}}\n');
  run('add', '-A');
  run('commit', '-q', '-m', 'mcp without a lockfile');
  const out = cli('type-check', '--base', 'refs/heads/main');
  assert.equal(out.status, 1, out.stdout + out.stderr);
  assert.match(out.stdout, /type-check: FAILED in mcp/);
  assert.doesNotMatch(out.stdout, /\$ npm run build/);
});

test('a selected package whose folder is missing fails, it is not skipped', (t) => {
  const { run, write, cli } = cliFixture(t);
  write('packages/spine/README.md');
  run('add', '-A');
  run('commit', '-q', '-m', 'spine outer folder only');
  const out = cli('type-check', '--base', 'refs/heads/main');
  assert.equal(out.status, 1, out.stdout + out.stderr);
  assert.match(out.stdout, /spine: FAIL — packages\/spine\/packages\/spine is missing/);
});

test('a git read that fails throws, it never reads as an empty change', (t) => {
  const { dir } = fixtureRepo(t);
  writeFileSync(join(dir, '.git/index'), 'not an index');
  assert.throws(() => changedFiles('refs/heads/main', dir));
});

test('a tag or broken ref cannot stand in for a missing origin/main: every package is checked', (t) => {
  const { dir, run } = fixtureRepo(t);
  run('commit', '-q', '--allow-empty', '-m', 'topic');
  run('tag', 'refs/remotes/origin/main', 'HEAD');
  assert.equal(changedFiles(null, dir).base, null, 'tag named like the remote ref');
  mkdirSync(join(dir, '.git/refs/remotes/origin'), { recursive: true });
  writeFileSync(join(dir, '.git/refs/remotes/origin/main'), `${'0'.repeat(39)}1\n`);
  assert.equal(changedFiles(null, dir).base, null, 'remote ref pointing at a missing object');
});

test('an origin/main with no shared history checks every package', (t) => {
  const { dir, run, write } = fixtureRepo(t);
  run('checkout', '-q', '--orphan', 'unrelated');
  run('rm', '-q', '-r', '--cached', '.');
  write('other.txt');
  run('add', 'other.txt');
  run('commit', '-q', '-m', 'unrelated root');
  run('update-ref', 'refs/remotes/origin/main', 'unrelated');
  run('checkout', '-q', '-f', 'topic');
  assert.equal(changedFiles(null, dir).base, null);
});

test('paths are repository-relative whatever directory the reader starts in', (t) => {
  const { dir, write } = fixtureRepo(t);
  write('apps/web/src/new.ts');
  assert.deepEqual(changedFiles('refs/heads/main', join(dir, 'apps/web')).files, ['apps/web/src/new.ts']);
});

test('an unstaged edit and an uncommitted move each select their package', (t) => {
  const { dir, run, write } = fixtureRepo(t);
  write('apps/web/src/a.ts', 'changed\n');
  assert.deepEqual(changedFiles('refs/heads/main', dir).files, ['apps/web/src/a.ts'], 'unstaged edit');
  run('checkout', '-q', '--', 'apps/web/src/a.ts');
  run('mv', 'apps/web/src/a.ts', 'moved.ts');
  const { files } = changedFiles('refs/heads/main', dir);
  assert.ok(files.includes('apps/web/src/a.ts'), `staged move reports the old path: ${files}`);
});

test('every declared full-suite check is a ci.yml job name, spelled exactly', () => {
  const ci = readFileSync(resolve(repoRoot, '.github/workflows/ci.yml'), 'utf8');
  const jobNames = new Set([...ci.matchAll(/^ {4}name: (.+)$/gm)].map((m) => m[1].trim()));
  const declared = readFileSync(resolve(repoRoot, '.github/pr-release-gate-full-suite'), 'utf8')
    .split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  assert.ok(declared.length >= 13, `declared ${declared.length}`);
  assert.equal(new Set(declared).size, declared.length, 'a check is declared twice');
  for (const name of declared) assert.ok(jobNames.has(name), `${name} is not a ci.yml job name`);
});

test("a tracked source file of every package selects that package", () => {
  for (const [id, entry] of Object.entries(STATIC_CHECKS)) {
    const tracked = execFileSync('git', ['ls-files', '-z', '--', entry.cwd], { cwd: repoRoot, encoding: 'utf8' }).split('\0');
    const source = tracked.find((f) => /\.(ts|tsx|js|mjs)$/.test(f) && !/(__tests__|\.test\.|\.spec\.|node_modules)/.test(f));
    assert.ok(source, `${id}: no tracked source file under ${entry.cwd}`);
    assert.ok(ids(planStaticChecks('type-check', [source])).includes(id), `${source} does not select ${id}`);
  }
});

// A package with no dependencies installs offline, so the CLI's real run loop is exercised.
function mcpFixture(t, build) {
  const fx = cliFixture(t);
  const pkg = { name: 'fixture', version: '0.0.0', scripts: { build } };
  fx.write('packages/pi-ceo-operator-mcp/package.json', `${JSON.stringify(pkg)}\n`);
  fx.write('packages/pi-ceo-operator-mcp/package-lock.json', `${JSON.stringify({
    name: 'fixture', version: '0.0.0', lockfileVersion: 3, requires: true,
    packages: { '': { name: 'fixture', version: '0.0.0' } },
  })}\n`);
  fx.run('add', '-A');
  fx.run('commit', '-q', '-m', 'mcp');
  return fx;
}

test('a selected check that passes runs and exits 0', (t) => {
  const { dir, cli } = mcpFixture(t, 'node -e "require(\'fs\').writeFileSync(\'ran\', \'\')"');
  const out = cli('type-check', '--base', 'refs/heads/main');
  assert.equal(out.status, 0, out.stdout + out.stderr);
  assert.match(out.stdout, /type-check: PASS \(mcp\)/);
  assert.ok(existsSync(join(dir, 'packages/pi-ceo-operator-mcp/ran')), 'the check did not run');
});

test('a check that fails, or is killed by a signal, exits 1', (t) => {
  for (const build of ['exit 7', 'node -e "process.kill(process.pid, \'SIGKILL\')"']) {
    const { cli } = mcpFixture(t, build);
    const out = cli('type-check', '--base', 'refs/heads/main');
    assert.equal(out.status, 1, `${build}: ${out.stdout}${out.stderr}`);
    assert.match(out.stdout, /type-check: FAILED in mcp/, build);
  }
});

test('root package.json routes type-check and lint to this script', () => {
  const scripts = JSON.parse(readFileSync(resolve(repoRoot, 'package.json'), 'utf8')).scripts;
  assert.equal(scripts['type-check'], 'node scripts/changed-package-checks.mjs type-check');
  assert.equal(scripts.lint, 'node scripts/changed-package-checks.mjs lint');
});
