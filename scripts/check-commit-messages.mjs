#!/usr/bin/env node
/**
 * Fail a commit whose subject omits a Linear ref, or whose body omits Gate:.
 *
 * WHY THIS GUARD EXISTS. nexus-conventions require "conventional commit +
 * Linear ref" on the subject and a `Gate:` line in the body. Nothing enforced
 * either rule, so they failed silently. The instance that made this ticket
 * (UNI-2658) was `14bb3b60` on PR #1066:
 *
 *   subject: fix(deps): bump fast-uri override to 4.1.4 across four lockfiles
 *   body:    (no Gate: line)
 *
 * The PR title later gained `(UNI-2640)`; the commit subject did not. A
 * squash-merge would have papered over that one SHA. The durable fix is a
 * check, not a reminder. #1066 is already merged; this guard is the work.
 *
 * RANGE, NOT HISTORY. Only commits in <base>..<head> (reachable from HEAD,
 * not from the base) are judged. Triple-dot A...B is wrong: after main
 * moves ahead of an update-branch merge it also lists those new main
 * commits. Re-scanning main would fail every historical squash that never
 * carried a ref. The enforcement point is the PR.
 *
 * FAIL CLOSED ON A MISSING BASE. A shallow checkout that cannot see
 * origin/main must not report "0 commits, clean". That is the same class of
 * defect as a NUL-byte guard that skipped every extensionless file and
 * printed clean.
 *
 * Runs in milliseconds. No dependencies.
 */

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/**
 * Linear team prefixes that count as a ticket ref in this workspace.
 *
 * Allowlisted, not `[A-Z]{2,4}`: the generic shape matches UTF-8, SHA-256
 * and ISO-8601, which would let a subject pass with no ticket at all. UNI
 * and RA are the prefixes UNI-2658 names; SYN / CCW / DR already appear as
 * Linear keys in this repo's own resolvers and tests.
 */
export const LINEAR_TEAM_PREFIXES = Object.freeze(['UNI', 'RA', 'SYN', 'CCW', 'DR']);

export const LINEAR_REF_RE = new RegExp(
  String.raw`\b(?:${LINEAR_TEAM_PREFIXES.join('|')})-\d{1,5}\b`,
  'i',
);

/**
 * The example printed when the check fails. AGENTS.md quotes it, and a test
 * compares the two byte for byte, so the instructions agents read cannot drift
 * from what this check prints. Change it here only.
 */
export const COMMIT_EXAMPLE_LINES = Object.freeze([
  'feat(ci): describe the change (UNI-2658)',
  '',
  'What cannot happen after this merge: ...',
  '',
  'Gate: <the gauntlet that actually ran>.',
]);

/** A body line that is the nexus-conventions gate line, with content after it. */
export const GATE_LINE_RE = /^\s*(?:\*\*)?Gate:(?:\*\*)?\s+\S/m;

/** Mechanical merge subjects git / GitHub mint; not author-written work. */
export const MECHANICAL_MERGE_RE =
  /^Merge (?:(?:remote-tracking )?branch|pull request #\d+)\b/;

/**
 * Dependabot's sign-off trailer, and the structured block it writes into every
 * version-update body. BOTH are required to skip — see isBotAuthored.
 */
export const BOT_SIGNOFF_RE = /^Signed-off-by:\s*\S*\[bot\]\s*</m;
export const UPDATED_DEPENDENCIES_RE = /^updated-dependencies:\s*$/m;

/**
 * True for a commit no human wrote and no human can fix.
 *
 * WHY THIS SKIP EXISTS. Dependabot cannot satisfy this convention. It has no
 * way to put a Linear ref on a subject, and its `commit-message` config sets
 * only the PREFIX — there is no setting that emits a body, so the Gate: line is
 * unreachable for it by construction. The guard could therefore only ever FAIL
 * there: on 2026-09-16, eight open dependency PRs on this repo each carried the
 * same red X, none of which said anything about the change. A permanently-red
 * check is worse than no check, because it teaches the reader that red is
 * normal and a real failure gets scrolled past with the rest.
 *
 * SKIPPED, NOT GATED. The CI job still runs on every PR and can still fail —
 * `if:` on that job remains forbidden by its own wiring test. This is a peer of
 * the mechanical-merge skip: counted and named in the output, never silent.
 *
 * TWO MARKERS, because a commit body is author-controlled. A sign-off line
 * alone would let any human opt out of the convention by typing one, which is
 * the bypass class this whole suite exists to catch. Forging both the `[bot]`
 * trailer AND dependabot's generated `updated-dependencies:` block is no longer
 * a slip — it is a deliberate false attribution, and a different problem.
 */
export function isBotAuthored({ body = '' } = {}) {
  const text = String(body ?? '');
  return BOT_SIGNOFF_RE.test(text) && UPDATED_DEPENDENCIES_RE.test(text);
}

export function extractLinearRef(subject) {
  const match = String(subject ?? '').match(LINEAR_REF_RE);
  return match ? match[0].toUpperCase() : null;
}

export function hasLinearRef(subject) {
  return extractLinearRef(subject) !== null;
}

export function hasGateLine(body) {
  return GATE_LINE_RE.test(String(body ?? ''));
}

export function isMechanicalMerge({ subject = '', parents = [] } = {}) {
  if (Array.isArray(parents) && parents.filter(Boolean).length >= 2) return true;
  return MECHANICAL_MERGE_RE.test(String(subject));
}

/**
 * Inspect one commit. `parents` is the list of parent SHAs (empty / one for
 * a regular commit, two-plus for a merge).
 */
export function inspectCommit({ subject = '', body = '', parents = [] } = {}) {
  if (isMechanicalMerge({ subject, parents })) {
    return { ok: true, skipped: true, reason: 'mechanical-merge' };
  }

  if (isBotAuthored({ body })) {
    return { ok: true, skipped: true, reason: 'bot-author' };
  }

  const reasons = [];
  if (!hasLinearRef(subject)) reasons.push('missing-linear-ref');
  if (!hasGateLine(body)) reasons.push('missing-gate-line');

  if (reasons.length === 0) return { ok: true, skipped: false };
  return { ok: false, skipped: false, reasons, subject };
}

/**
 * COMMIT-TIME MODE (UNI-3797). `--message-file <path>` judges the message git is about to
 * commit, so the convention is enforced when the commit is made instead of in CI or 12
 * minutes into a release gate's CI mirror. It goes through inspectCommit, never a copy of
 * its rules, so it accepts exactly what the range check above accepts.
 *
 * The file is what git hands a commit-msg hook, BEFORE git's own clean-up. Whether git
 * then drops comment lines depends on the clean-up mode (`-m` keeps them, the editor drops
 * them), which a hook cannot see. So the message is judged both ways and refused only when
 * BOTH readings fail: the hook never refuses a message CI would accept. The price is that a
 * message valid only with its comment lines kept can pass here and still fail in CI, which
 * remains the backstop. Nothing is cut at git's scissors line either: git cuts there only
 * when the message went through the editor (`--cleanup=scissors` is ignored with -m/-F), and
 * a hook cannot tell, so cutting could refuse a message CI accepts. The subject is the first
 * paragraph joined with spaces, as `git log %s` gives the range check.
 */
export function parseMessageText(text, { commentChar = '#', stripComments = true } = {}) {
  const kept = [];
  for (const raw of String(text ?? '').replace(/\r\n/g, '\n').split('\n')) {
    if (stripComments && raw.startsWith(commentChar)) continue;
    kept.push(raw.replace(/\s+$/, ''));
  }
  while (kept.length && kept[0] === '') kept.shift();
  while (kept.length && kept[kept.length - 1] === '') kept.pop();
  const blank = kept.indexOf('');
  const subject = (blank === -1 ? kept : kept.slice(0, blank)).join(' ');
  const body = blank === -1 ? '' : kept.slice(blank + 1).join('\n');
  return { subject, body };
}

/**
 * Judge one message. A merge in progress (MERGE_HEAD present) has no parents yet at hook
 * time, so it is passed in; the range check skips merges by their two parents.
 */
export function inspectMessage({ text, mergeInProgress = false, commentChar = '#' }) {
  const parents = mergeInProgress ? ['MERGE_HEAD', 'HEAD'] : [];
  const stripped = inspectCommit({ ...parseMessageText(text, { commentChar, stripComments: true }), parents });
  if (stripped.ok) return stripped;
  const kept = inspectCommit({ ...parseMessageText(text, { commentChar, stripComments: false }), parents });
  return kept.ok ? kept : stripped;
}

/** The first line of scripts/git-hooks/commit-msg's header; the installer and status look for it. */
export const HOOK_MARKER = 'unite-group-commit-msg-hook';
/** A hand-back hook in a global core.hooksPath that runs <git-common-dir>/hooks/commit-msg carries this. */
export const DELEGATOR_MARKER = 'commit-msg-delegator';

/**
 * Is the commit-time check installed, and will git reach it? Three states:
 *   active                 our hook is in the shared hooks folder and git runs it (directly,
 *                          or through a commit-msg hand-back in core.hooksPath);
 *   installed-not-reached  our hook is there, but core.hooksPath points at a folder with no
 *                          hand-back, so git never runs it;
 *   not-installed          our hook is not in the shared hooks folder.
 * `git` runs git with the given args in the checkout and returns trimmed stdout, throwing on failure.
 */
export function commitMsgHookStatus({ git, readText = defaultReadText }) {
  const common = git(['rev-parse', '--path-format=absolute', '--git-common-dir']);
  const repoHook = `${common}/hooks/commit-msg`;
  if (!(readText(repoHook) ?? '').includes(HOOK_MARKER)) {
    return { state: 'not-installed', repoHook };
  }
  const effective = git(['rev-parse', '--path-format=absolute', '--git-path', 'hooks/commit-msg']);
  if (effective === repoHook || (readText(effective) ?? '').includes(DELEGATOR_MARKER)) {
    return { state: 'active', repoHook, effective };
  }
  return { state: 'installed-not-reached', repoHook, effective };
}

function defaultReadText(path) {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return null;
  }
}

export function describeHookStatus(status) {
  if (status.state === 'active') return 'Commit-msg hook: active (a message CI would refuse is refused at commit time).';
  if (status.state === 'installed-not-reached') {
    return `Commit-msg hook: INSTALLED BUT NOT REACHED. git runs ${status.effective}, which does not hand back to ` +
      `${status.repoHook}. Re-run the pr-release-gate installer to add the commit-msg hand-back.`;
  }
  return 'Commit-msg hook: NOT INSTALLED. Run `npm run hooks:install` so a bad commit message is caught when you commit.';
}

function messageFileMain({ argv, git }) {
  const path = argv[1];
  if (!path) {
    console.error('COMMIT MESSAGE GUARD: --message-file needs a path');
    return 1;
  }
  let text;
  try {
    text = readFileSync(path, 'utf8');
  } catch (err) {
    console.error(`COMMIT MESSAGE GUARD: cannot read ${path}: ${err instanceof Error ? err.message : err}`);
    return 1;
  }
  const quiet = (args) => {
    try {
      return git(args).trim();
    } catch {
      return '';
    }
  };
  const mergeInProgress = quiet(['rev-parse', '--verify', '--quiet', 'MERGE_HEAD']) !== '';
  const configured = quiet(['config', '--get', 'core.commentChar']);
  const commentChar = configured && configured !== 'auto' ? configured : '#';
  const result = inspectMessage({ text, mergeInProgress, commentChar });
  if (result.ok) return 0;
  console.error('COMMIT MESSAGE CONVENTION FAILED — nexus-conventions require');
  console.error('a Linear ref on the subject and a Gate: line in the body:\n');
  console.error(formatViolation({ sha: null, subject: result.subject, reasons: result.reasons }).replace('(unknown)', '(this commit)'));
  console.error('\nExample:');
  for (const line of COMMIT_EXAMPLE_LINES) console.error(line ? `  ${line}` : '');
  return 1;
}

export function inspectCommits(commits) {
  const violations = [];
  let checked = 0;
  let skipped = 0;

  for (const commit of commits) {
    const result = inspectCommit(commit);
    if (result.skipped) {
      skipped += 1;
      continue;
    }
    checked += 1;
    if (!result.ok) {
      violations.push({
        sha: commit.sha ?? null,
        subject: commit.subject,
        reasons: result.reasons,
      });
    }
  }

  return { violations, checked, skipped };
}

/**
 * Resolve <base> <head>. Missing base is a hard failure, never an empty range.
 *
 * @param {{ argv?: string[], env?: NodeJS.ProcessEnv, refExists?: (ref: string) => boolean }} opts
 */
export function resolveRange({ argv = [], env = process.env, refExists } = {}) {
  const exists = refExists ?? (() => true);

  if (argv.length >= 2) {
    const [base, head] = argv;
    if (!exists(base)) {
      return { ok: false, error: `base ref not found: ${base}` };
    }
    return { ok: true, base, head };
  }

  const githubBase = String(env.GITHUB_BASE_REF ?? '').trim();
  if (githubBase) {
    const base = githubBase.includes('/') ? githubBase : `origin/${githubBase}`;
    if (!exists(base)) {
      return { ok: false, error: `base ref not found: ${base}` };
    }
    return { ok: true, base, head: 'HEAD' };
  }

  for (const candidate of ['origin/main', 'main']) {
    if (exists(candidate)) return { ok: true, base: candidate, head: 'HEAD' };
  }

  return {
    ok: false,
    error: 'cannot resolve a base ref (pass <base> <head>, or fetch origin/main)',
  };
}

/** Parse `git log --format=%H%x1f%P%x1f%s%x1f%b%x1e` output. */
export function parseGitLog(stdout) {
  const records = String(stdout ?? '').split('\x1e').filter((r) => r.trim() !== '');
  return records.map((record) => {
    const trimmed = record.replace(/^\n/, '');
    const [sha = '', parentLine = '', subject = '', ...bodyParts] = trimmed.split('\x1f');
    return {
      sha: sha.trim(),
      parents: parentLine.trim() ? parentLine.trim().split(/\s+/) : [],
      subject,
      body: bodyParts.join('\x1f'),
    };
  });
}

function defaultGit(args, cwd) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  });
}

function refExistsWithGit(git, cwd, ref) {
  try {
    git(['rev-parse', '--verify', '--quiet', ref], cwd);
    return true;
  } catch {
    return false;
  }
}

function formatViolation(v) {
  const sha = v.sha ? v.sha.slice(0, 12) : '(unknown)';
  const reasons = v.reasons
    .map((r) => (r === 'missing-linear-ref'
      ? 'subject has no Linear ref (UNI-#### / RA-####)'
      : 'body has no Gate: line'))
    .join('; ');
  return `  ${sha}  ${v.subject}\n    ${reasons}`;
}

/**
 * @param {{ cwd?: string, argv?: string[], env?: NodeJS.ProcessEnv, git?: Function }} opts
 * @returns {number} process exit code
 */
export function main({
  cwd = process.cwd(),
  argv = process.argv.slice(2),
  env = process.env,
  git = (args) => defaultGit(args, cwd),
} = {}) {
  if (argv[0] === '--message-file') return messageFileMain({ argv, git });

  const range = resolveRange({
    argv,
    env,
    refExists: (ref) => refExistsWithGit(git, cwd, ref),
  });

  if (!range.ok) {
    console.error(`COMMIT MESSAGE GUARD: ${range.error}`);
    console.error('A missing base must not be treated as an empty (clean) range.');
    return 1;
  }

  // merge-base is load-bearing. `git fetch origin main --depth=1` after a
  // full checkout severs the base from the PR graph; the range then has no
  // common ancestor and dumps main's history as if those squash-merges were
  // on the PR. That is what redded this job on #1104 after an update-branch
  // merge. Fail closed on a missing merge-base — do not log the universe.
  let mergeBase;
  try {
    mergeBase = git(['merge-base', range.base, range.head], cwd).trim();
  } catch {
    mergeBase = '';
  }
  if (!mergeBase) {
    console.error(
      `COMMIT MESSAGE GUARD: cannot compute merge-base of ${range.base} and ${range.head}`,
    );
    console.error(
      'The base was probably fetched shallow (--depth=1). Fetch the full base branch; ' +
        'a severed merge-base must not be treated as "all of history".',
    );
    return 1;
  }

  let raw;
  try {
    raw = git(
      ['log', '--format=%H%x1f%P%x1f%s%x1f%b%x1e', `${range.base}..${range.head}`],
      cwd,
    );
  } catch (err) {
    console.error(`COMMIT MESSAGE GUARD: git log failed for ${range.base}...${range.head}`);
    console.error(err instanceof Error ? err.message : String(err));
    return 1;
  }

  const commits = parseGitLog(raw);
  const { violations, checked, skipped } = inspectCommits(commits);

  if (violations.length === 0) {
    console.log(
      `Commit-message guard: clean (${checked} checked, ${skipped} skipped, ` +
        `range ${range.base}..${range.head})`,
    );
    return 0;
  }

  console.error('COMMIT MESSAGE CONVENTION FAILED — nexus-conventions require');
  console.error('a Linear ref on the subject and a Gate: line in the body:\n');
  for (const v of violations) console.error(formatViolation(v));
  console.error('\nExample:');
  for (const line of COMMIT_EXAMPLE_LINES) console.error(line ? `  ${line}` : '');
  return 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(main());
}
