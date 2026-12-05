#!/usr/bin/env node
/**
 * Install the commit-time commit-message check (UNI-3797): `npm run hooks:install`.
 *
 * WHERE. Into the repository's SHARED hooks folder, `<git rev-parse --git-common-dir>/hooks`,
 * not `--git-dir`: in a worktree `--git-dir` is `.git/worktrees/<name>`, which has no hooks
 * folder, so a hook put there would never run from the worktrees agents work in.
 *
 * WHAT. A copy of scripts/git-hooks/commit-msg. The copy is a thin shim: it runs the
 * committing checkout's own scripts/check-commit-messages.mjs, so it stays current as
 * the checker changes and needs re-installing only when the shim itself changes.
 *
 * A hook already there that is not ours is backed up to
 * `commit-msg.before-unite-group-<time>` and named on the output, never overwritten silently.
 * Running it again replaces our own earlier copy in place.
 */
import { execFileSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, renameSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HOOK_MARKER, commitMsgHookStatus, describeHookStatus } from './check-commit-messages.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const source = join(here, 'git-hooks', 'commit-msg');
const git = (args) => execFileSync('git', args, { encoding: 'utf8' }).trim();

let common = git(['rev-parse', '--git-common-dir']);
if (!isAbsolute(common)) common = resolve(process.cwd(), common);
const hooks = join(common, 'hooks');
const target = join(hooks, 'commit-msg');
mkdirSync(hooks, { recursive: true });

if (existsSync(target) && !readFileSync(target, 'utf8').includes(HOOK_MARKER)) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backup = `${target}.before-unite-group-${stamp}`;
  renameSync(target, backup);
  console.log(`hooks:install: a different commit-msg hook was there; backed up to ${backup}`);
}
copyFileSync(source, target);
chmodSync(target, 0o755);
console.log(`hooks:install: commit-msg hook installed at ${target}`);
console.log(describeHookStatus(commitMsgHookStatus({ git })));
