/**
 * The commit-time commit-message check (UNI-3797).
 *
 * WHY. The convention (Linear ref on the subject, Gate: line in the body) was only
 * checked by CI and by the release gate's CI mirror. On 06/12/2026 a commit with no
 * Gate: line was found 12 minutes into a mirror run (UNI-3790). This hook refuses that
 * commit when it is made, and it must accept exactly what CI accepts: every case below
 * also commits the same message with hooks off and runs the CI range check on it, and
 * the two verdicts must match.
 *
 * Every repo here is a throwaway under the OS temp folder, with the machine's global
 * and system git config switched off (GIT_CONFIG_GLOBAL / GIT_CONFIG_NOSYSTEM), so a
 * developer's own hooks never take part. Commits are made from a git WORKTREE, because
 * that is where agents work and where the old hand-back scripts never found repo hooks.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync,
  rmSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { devNull, tmpdir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CHECKER = join(repoRoot, 'scripts/check-commit-messages.mjs');
const HOOK = join(repoRoot, 'scripts/git-hooks/commit-msg');
const INSTALLER = join(repoRoot, 'scripts/install-git-hooks.mjs');

const ENV = {
  ...process.env,
  PATH: dirname(process.execPath) + delimiter + (process.env.PATH ?? ''),
  GIT_CONFIG_GLOBAL: devNull,
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 'test@example.invalid',
  GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 'test@example.invalid',
};

const GOOD = 'feat(ci): add a thing (UNI-3797)\n\nWhy it matters.\n\nGate: node --test passed.\n';
const NO_GATE = 'ci(audit): run the audit daily (UNI-3797)\n\nWhy it matters.\n';
const NO_REF = 'feat(ci): add a thing\n\nGate: node --test passed.\n';
const BOT = 'build(deps): bump left-pad from 1.0.0 to 1.0.1\n\n---\nupdated-dependencies:\n- dependency-name: left-pad\n...\n\nSigned-off-by: dependabot[bot] <support@github.com>\n';

function git(cwd, args, extra = {}) {
  return spawnSync('git', args, { cwd, env: { ...ENV, ...extra }, encoding: 'utf8' });
}
function mustGit(cwd, args) {
  const r = git(cwd, args);
  assert.equal(r.status, 0, `git ${args.join(' ')}\n${r.stdout}${r.stderr}`);
  return r.stdout.trim();
}

/** A temp repo carrying this checkout's checker, hook and installer, plus a worktree. */
function makeRepo(t, { install = true } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'commit-msg hook '));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const repo = join(root, 'repo');
  mkdirSync(join(repo, 'scripts/git-hooks'), { recursive: true });
  copyFileSync(CHECKER, join(repo, 'scripts/check-commit-messages.mjs'));
  copyFileSync(HOOK, join(repo, 'scripts/git-hooks/commit-msg'));
  copyFileSync(INSTALLER, join(repo, 'scripts/install-git-hooks.mjs'));
  mustGit(root, ['init', '-q', '-b', 'main', repo]);
  mustGit(repo, ['config', 'commit.gpgsign', 'false']);
  mustGit(repo, ['add', '-A']);
  mustGit(repo, ['commit', '-q', '--no-verify', '-m', 'chore: seed (UNI-3797)\n\nGate: seed.']);
  if (install) {
    const r = spawnSync(process.execPath, ['scripts/install-git-hooks.mjs'], { cwd: repo, env: ENV, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr);
  }
  const wt = join(root, 'wt');
  mustGit(repo, ['worktree', 'add', '-q', '-b', 'feature', wt]);
  return { root, repo, wt };
}

let n = 0;
/** Commit `message` in `cwd` with hooks on; returns the spawn result. `how` picks -m or a file plus clean-up flags. */
function commitWithHook(cwd, message, how = ['-m', message]) {
  writeFileSync(join(cwd, `f${++n}.txt`), String(n));
  mustGit(cwd, ['add', '-A']);
  return git(cwd, ['commit', '-q', ...how]);
}

/** The CI verdict on `message`: commit it the same way with hooks off on a scratch branch, run the range check. */
function ciVerdict(cwd, message, how = ['-m', message]) {
  const base = mustGit(cwd, ['rev-parse', 'HEAD']);
  writeFileSync(join(cwd, `ci${++n}.txt`), String(n));
  mustGit(cwd, ['add', '-A']);
  mustGit(cwd, ['-c', `core.hooksPath=${devNull}`, 'commit', '-q', '--no-verify', ...how]);
  const head = mustGit(cwd, ['rev-parse', 'HEAD']);
  const r = spawnSync(process.execPath, ['scripts/check-commit-messages.mjs', base, head], { cwd, env: ENV, encoding: 'utf8' });
  mustGit(cwd, ['reset', '-q', '--hard', base]);
  return r.status === 0;
}

for (const [name, message, accepted] of [
  ['a conforming message', GOOD, true],
  ['a message with no Gate: line', NO_GATE, false],
  ['a message with no Linear ref', NO_REF, false],
  ['a dependabot-shaped message', BOT, true],
]) {
  test(`from a worktree, ${name} is ${accepted ? 'accepted' : 'refused'}, the same as CI`, (t) => {
    const { wt } = makeRepo(t);
    assert.equal(ciVerdict(wt, message), accepted, 'CI verdict');
    const r = commitWithHook(wt, message);
    assert.equal(r.status === 0, accepted, r.stdout + r.stderr);
    if (!accepted) assert.match(r.stderr, /COMMIT MESSAGE CONVENTION FAILED/);
  });
}

test('a -F message with a scissors line is judged as git stores it (git cuts only for the editor), the same as CI', (t) => {
  const { root, wt } = makeRepo(t);
  const msg = join(root, 'scissors.txt');
  writeFileSync(msg, 'feat(x): thing (UNI-3797)\n\nWhy.\n\n# ------------------------ >8 ------------------------\n'
    + '# Do not modify or remove the line above.\n# Everything below it will be ignored.\nGate: below the scissors\n');
  const how = ['--cleanup=scissors', '-F', msg];
  const ci = ciVerdict(wt, null, how);
  const r = commitWithHook(wt, null, how);
  assert.equal(r.status === 0, ci, `hook and CI disagree (CI accepts: ${ci})\n${r.stdout}${r.stderr}`);
});

test('a subject that starts with # survives -m in git, so the hook accepts it as CI does', (t) => {
  const { wt } = makeRepo(t);
  const message = '#42 fix the thing (UNI-3797)\n\nGate: node --test passed.\n';
  assert.equal(ciVerdict(wt, message), true, 'CI verdict');
  const r = commitWithHook(wt, message);
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test('comment lines git strips are not part of the message: a Gate: only in a comment is refused, as CI', (t) => {
  const { root, wt } = makeRepo(t);
  const msg = join(root, 'comment.txt');
  writeFileSync(msg, 'feat(x): thing (UNI-3797)\n\nWhy.\n# Gate: only in a comment\n');
  const how = ['--cleanup=strip', '-F', msg];
  assert.equal(ciVerdict(wt, null, how), false, 'CI verdict');
  assert.notEqual(commitWithHook(wt, null, how).status, 0);
});

test('an amend of a conforming commit is accepted', (t) => {
  const { wt } = makeRepo(t);
  assert.equal(commitWithHook(wt, GOOD).status, 0);
  writeFileSync(join(wt, 'amend.txt'), 'a');
  mustGit(wt, ['add', '-A']);
  const r = git(wt, ['commit', '-q', '--amend', '--no-edit']);
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test('a merge in progress is accepted even with a free-form message, as CI skips merges', (t) => {
  const { repo, wt } = makeRepo(t);
  writeFileSync(join(repo, 'main-only.txt'), 'm');
  mustGit(repo, ['add', '-A']);
  mustGit(repo, ['commit', '-q', '--no-verify', '-m', 'chore: main moves (UNI-3797)\n\nGate: x.']);
  assert.equal(commitWithHook(wt, GOOD).status, 0);
  const r = git(wt, ['merge', '--no-ff', '-m', 'take main into the feature', 'main']);
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test('without node on PATH the hook refuses the commit and says why', (t) => {
  const { root, wt } = makeRepo(t);
  const bin = join(root, 'bin-without-node');
  mkdirSync(bin);
  for (const tool of ['git', 'grep']) {
    const found = execFileSync('/usr/bin/which', [tool], { encoding: 'utf8' }).trim();
    symlinkSync(found, join(bin, tool));
  }
  const msg = join(root, 'msg.txt');
  writeFileSync(msg, GOOD);
  const r = spawnSync('/bin/sh', [HOOK, msg], { cwd: wt, env: { ...ENV, PATH: bin }, encoding: 'utf8' });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stderr, /node is not on PATH/);
});

test('a checkout whose checker predates --message-file is skipped with a visible line, not blocked', (t) => {
  const { root, wt } = makeRepo(t);
  writeFileSync(join(wt, 'scripts/check-commit-messages.mjs'), 'process.exit(1);\n');
  const msg = join(root, 'msg.txt');
  writeFileSync(msg, NO_GATE);
  const r = spawnSync('/bin/sh', [HOOK, msg], { cwd: wt, env: ENV, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stderr, /predates commit-time checks/);
});

test('the installer writes into the shared hooks folder and backs up a foreign hook', (t) => {
  const { repo } = makeRepo(t, { install: false });
  const hooks = join(repo, '.git', 'hooks');
  mkdirSync(hooks, { recursive: true });
  writeFileSync(join(hooks, 'commit-msg'), '#!/bin/sh\necho foreign\n');
  chmodSync(join(hooks, 'commit-msg'), 0o755);
  const r = spawnSync(process.execPath, ['scripts/install-git-hooks.mjs'], { cwd: repo, env: ENV, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(readFileSync(join(hooks, 'commit-msg'), 'utf8'), /unite-group-commit-msg-hook/);
  const backups = readdirSync(hooks).filter((f) => f.startsWith('commit-msg.before-unite-group-'));
  assert.equal(backups.length, 1, `backups: ${backups}`);
  assert.equal(readFileSync(join(hooks, backups[0]), 'utf8'), '#!/bin/sh\necho foreign\n');
  assert.match(r.stdout + r.stderr, /backed up/);
});

test('a foreign hook that merely mentions the marker is backed up, not overwritten', (t) => {
  const { repo } = makeRepo(t, { install: false });
  const hooks = join(repo, '.git', 'hooks');
  mkdirSync(hooks, { recursive: true });
  const foreign = '#!/bin/sh\n# runs before unite-group-commit-msg-hook\necho FOREIGN_VALIDATION_RAN\n';
  writeFileSync(join(hooks, 'commit-msg'), foreign);
  chmodSync(join(hooks, 'commit-msg'), 0o755);
  const r = spawnSync(process.execPath, ['scripts/install-git-hooks.mjs'], { cwd: repo, env: ENV, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(readFileSync(join(hooks, 'commit-msg'), 'utf8'), readFileSync(HOOK, 'utf8'));
  const backups = readdirSync(hooks).filter((f) => f.startsWith('commit-msg.before-unite-group-'));
  assert.equal(backups.length, 1, `backups: ${backups}`);
  assert.equal(readFileSync(join(hooks, backups[0]), 'utf8'), foreign);
  assert.match(r.stdout + r.stderr, /backed up/);
});

test('re-running the installer over its own exact copy makes no backup', (t) => {
  const { repo } = makeRepo(t);
  const hooks = join(repo, '.git', 'hooks');
  const r = spawnSync(process.execPath, ['scripts/install-git-hooks.mjs'], { cwd: repo, env: ENV, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const backups = readdirSync(hooks).filter((f) => f.startsWith('commit-msg.before-unite-group-'));
  assert.equal(backups.length, 0, `backups: ${backups}`);
});

test('hook status reads not-installed, active, and installed-not-reached', async (t) => {
  const { commitMsgHookStatus } = await import(pathToFileURL(CHECKER).href);
  const { root, wt } = makeRepo(t, { install: false });
  const run = (args) => mustGit(wt, args);
  assert.equal(commitMsgHookStatus({ git: run }).state, 'not-installed');
  const r = spawnSync(process.execPath, ['scripts/install-git-hooks.mjs'], { cwd: wt, env: ENV, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(commitMsgHookStatus({ git: run }).state, 'active');
  const elsewhere = join(root, 'other-hooks');
  mkdirSync(elsewhere);
  mustGit(wt, ['config', 'core.hooksPath', elsewhere]);
  assert.equal(commitMsgHookStatus({ git: run }).state, 'installed-not-reached');
  writeFileSync(join(elsewhere, 'commit-msg'), '#!/bin/sh\n# commit-msg-delegator\n');
  assert.equal(commitMsgHookStatus({ git: run }).state, 'active');
  assert.ok(existsSync(join(root, 'repo', '.git', 'hooks', 'commit-msg')));
});
