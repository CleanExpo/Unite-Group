/**
 * The preflight job table — a one-to-one mirror of .github/workflows/ci.yml.
 *
 * Lives in its own module so scripts/__tests__/preflight.test.mjs can import
 * and check it against ci.yml WITHOUT executing the runner. That test is the
 * whole point of the split: a new CI job added to ci.yml and not represented
 * here would otherwise escape preflight silently, and the first anyone hears of
 * it is a red check on a pushed PR — exactly the round trip preflight exists to
 * prevent. The test fails instead.
 *
 * `always: true` → cheap gate (seconds in CI); runs regardless of the diff,
 *                  because path-scoping it saves nothing and risks a miss.
 * `paths`        → prefixes that select an expensive gate.
 * `matchSuffix`  → match on basename instead of prefix (lockfiles, anywhere).
 * `cmd`          → [binary, args, optionalCwdRelativeToRepoRoot]
 */
import { WEB_BUILD_INPUTS } from './web-build-inputs.mjs';
import { win32 } from 'node:path';

// The JS entrypoints, under Node's own node_modules, of the tools Windows installs as .cmd shims.
// npx and corepack are used by STATIC_CHECKS (UNI-4036).
const WINDOWS_NODE_SHIMS = {
  npm: ['npm', 'bin', 'npm-cli.js'],
  npx: ['npm', 'bin', 'npx-cli.js'],
  corepack: ['corepack', 'dist', 'corepack.js'],
};

export function buildJobInvocation(executable, args, {
  platform = process.platform,
  nodeExecutable = process.execPath,
} = {}) {
  // Windows npm, npx and corepack are .cmd shims; launch their JS entrypoints without a shell.
  if (platform === 'win32' && Object.hasOwn(WINDOWS_NODE_SHIMS, executable)) {
    return {
      executable: nodeExecutable,
      args: [win32.join(win32.dirname(nodeExecutable), 'node_modules', ...WINDOWS_NODE_SHIMS[executable]), ...args],
    };
  }
  return { executable, args };
}

export const JOBS = [
  {
    id: 'au-english',
    ciJob: 'au-english',
    label: 'Australian-English content guard',
    always: true,
    cmd: ['node', ['scripts/check-au-english.mjs']],
  },
  {
    id: 'nul-bytes',
    ciJob: 'nul-bytes',
    label: 'NUL-byte guard (binary-looking source files)',
    // Always: the file it would catch is one whose diff is INVISIBLE in review,
    // so path-scoping this would mean trusting the very diff that is hidden.
    always: true,
    cmd: ['npm', ['run', 'check:nul-bytes']],
  },
  {
    id: 'home-paths',
    ciJob: 'home-paths',
    label: 'Absolute home-path guard',
    // Always: a home path can land in any tracked file, and path-scoping this
    // would mean trusting the very diff that embeds the leak.
    always: true,
    cmd: ['npm', ['run', 'check:home-paths']],
  },
  {
    id: 'commit-messages',
    ciJob: 'commit-messages',
    label: 'Commit-message convention (Linear ref + Gate line)',
    // Always: the thing it catches is a commit subject/body, which is not a
    // path. Path-scoping it would skip the exact PR that forgot the Linear ref.
    always: true,
    cmd: ['npm', ['run', 'check:commit-messages']],
  },
  {
    id: 'swarm',
    ciJob: 'swarm',
    label: 'scripts/swarm — self-test',
    // Pure logic, ~1s, no network or key. Cheap enough that path-scoping it
    // would save nothing and risk missing a change to the shared lib/.
    always: true,
    cmd: ['npm', ['run', 'swarm:selftest']],
  },
  {
    id: 'readiness',
    ciJob: 'project-readiness',
    label: 'Nexus project-readiness P0 gate',
    always: true,
    cmd: ['npm', ['run', 'verify:readiness']],
  },
  {
    id: 'docs-watch',
    ciJob: 'docs-watch',
    label: 'Nexus official-docs watcher',
    always: true,
    cmd: ['npm', ['run', 'verify:docs-watch']],
  },
  {
    id: 'board-verifier',
    ciJob: 'board-release-verifier',
    label: 'tools/board-release-verifier — tests',
    paths: ['tools/board-release-verifier/'],
    cmd: ['python3', ['-m', 'unittest', 'discover', '-s', 'tests'], 'tools/board-release-verifier'],
  },
  {
    id: 'complete-requires-push',
    ciJob: 'complete-requires-push',
    label: 'tools/complete-requires-push — tests',
    paths: ['tools/complete-requires-push/'],
    cmd: ['python3', ['-m', 'unittest', 'discover', '-s', 'tests'], 'tools/complete-requires-push'],
  },
  {
    id: 'fleet-router',
    ciJob: 'fleet-router',
    label: 'tools/fleet-router — tests',
    paths: ['tools/fleet-router/'],
    cmd: ['node', ['--test'], 'tools/fleet-router'],
  },
  {
    id: 'dependency-audit',
    ciJob: 'dependency-audit',
    label: 'Active lockfiles — high-severity audit',
    // Network-bound; only worth running when a lockfile actually moved.
    paths: ['package-lock.json', 'pnpm-lock.yaml', 'package.json'],
    matchSuffix: true,
    cmd: ['node', ['scripts/audit-active-lockfiles.mjs']],
  },
  {
    id: 'web',
    ciJob: 'web',
    label: 'apps/web — lint, type-check, test, build',
    // The app-dependent producer controls run after frozen web installation.
    // Host tooling changes select this verification without forcing a Vercel build.
    paths: [
      ...WEB_BUILD_INPUTS,
      'scripts/idea-evidence-review-collector.mjs',
      'scripts/idea-evidence-journey-witness.mjs',
      'scripts/idea-evidence-admin.mjs',
      'scripts/idea-value-event.mjs',
      'scripts/__tests__/idea-evidence-review-collector.test.mjs',
      'scripts/__tests__/idea-evidence-journey-witness.test.mjs',
      'scripts/__tests__/idea-evidence-admin.test.mjs',
      'scripts/__tests__/idea-value-event.test.mjs',
      // Read by the web build from outside apps/web (UNI-4036): the `file:` dependency
      // @cleanexpo/premium-visuals, the media manifest apps/web/src imports, and the queue
      // apps/web/scripts/sync-founder-queue.mjs copies in at prebuild. Not yet in
      // WEB_BUILD_INPUTS, so they select the local check but not a Vercel build.
      'packages/premium-visuals/',
      'media.manifest.json',
      'docs/governance/FOUNDER-QUEUE.md',
    ],
    cmd: ['npm', ['run', 'verify:web']],
  },
  {
    id: 'workspace',
    ciJob: 'workspace',
    label: 'apps/workspace — type-check, test, build',
    // apps/workspace/src/server/lanes imports the root control-plane contract (UNI-4036).
    paths: ['apps/workspace/', 'contracts/control-plane/'],
    cmd: ['npm', ['run', 'verify:workspace']],
  },
  {
    id: 'autopilot',
    ciJob: 'autopilot',
    label: 'apps/autopilot-runner — test, type-check, build',
    paths: ['apps/autopilot-runner/'],
    cmd: ['npm', ['run', 'verify:autopilot']],
  },
  {
    id: 'mcp',
    ciJob: 'mcp',
    label: 'packages/pi-ceo-operator-mcp — contracts, build, licences',
    paths: ['packages/pi-ceo-operator-mcp/'],
    cmd: ['npm', ['run', 'verify:mcp']],
  },
  {
    id: 'spine',
    ciJob: 'spine',
    label: 'packages/spine — type-check and bounded tests',
    paths: ['packages/spine/'],
    cmd: ['npm', ['run', 'verify:spine']],
  },
  {
    id: 'spec-board',
    ciJob: 'spec-board',
    label: 'apps/spec-board — type-check, test, build',
    paths: ['apps/spec-board/'],
    cmd: ['npm', ['run', 'verify:spec-board']],
  },
  {
    id: 'mission-control-local',
    ciJob: 'mission-control-local',
    label: 'apps/mission-control-local — type-check, test, build',
    paths: ['apps/mission-control-local/'],
    cmd: ['npm', ['run', 'verify:mission-control-local']],
  },
  {
    id: 'empire',
    ciJob: 'empire',
    label: 'apps/empire — type-check, test',
    paths: ['apps/empire/'],
    cmd: ['npm', ['run', 'verify:empire']],
  },
];

/**
 * CI jobs deliberately NOT reproducible on a developer machine. Listed
 * explicitly, with the reason, so the coverage test treats them as accounted
 * for rather than missing — and so preflight can print an honest "CI will
 * still run these" line instead of implying a green preflight means green CI.
 */
export const UNREPRODUCIBLE = {
  'mcp-windows': 'needs a Windows runner',
  'mcp-musl': 'needs an Alpine/musl container',
  e2e: 'opt-in lane; needs E2E_SUPABASE_* secrets (run `pnpm test:e2e` in apps/web directly)',
  gitleaks: 'needs the gitleaks binary on PATH',
};

/**
 * True when a job should run for the given changed files.
 * @param {object} job    entry from JOBS
 * @param {string[]} files repo-relative changed paths
 * @param {boolean} runAll force every job
 */
export function jobMatches(job, files, runAll = false) {
  if (job.always || runAll) return true;
  if (!job.paths) return false;
  return files.some((f) =>
    job.paths.some((p) => (job.matchSuffix ? f === p || f.endsWith(`/${p}`) : f.startsWith(p))),
  );
}

/**
 * The lint and type-check half of each package gate, run by the root `type-check` and
 * `lint` scripts (scripts/changed-package-checks.mjs) for the packages a change touches.
 *
 * WHY (UNI-4036). The PR release gate's receipt runner derives its pre-review static check
 * from the ROOT package.json's `type-check` / `lint` scripts. The root declared neither, so
 * every Dependabot and other-agent PR was refused before review and needed a person to hand
 * it the per-package commands. Keyed by JOBS id, so the paths that select a package stay
 * owned by JOBS above; a test fails when a package gate (`npm run verify:*`) has no entry.
 *
 * Each command is the one that package's ci.yml job (and its verify:* script) already runs,
 * never a new one: apps/workspace and apps/empire declare `lint` scripts that CI does not
 * run, so they are not run here either. `install` is the job's frozen install. A package with
 * no type-check script uses its compile step (mcp: `npm run build`, as its CI job does).
 */
const PNPM_FROZEN = ['corepack', ['pnpm@9.15.0', 'install', '--frozen-lockfile']];
const NPM_CLEAN = ['npm', ['ci']];
export const STATIC_CHECKS = {
  web: {
    cwd: 'apps/web',
    install: PNPM_FROZEN,
    'type-check': ['corepack', ['pnpm@9.15.0', 'run', 'type-check']],
    lint: ['corepack', ['pnpm@9.15.0', 'run', 'lint']],
  },
  workspace: {
    cwd: 'apps/workspace',
    install: PNPM_FROZEN,
    'type-check': ['corepack', ['pnpm@9.15.0', 'exec', 'tsc', '--noEmit']],
  },
  autopilot: { cwd: 'apps/autopilot-runner', install: NPM_CLEAN, 'type-check': ['npm', ['run', 'type-check']] },
  mcp: { cwd: 'packages/pi-ceo-operator-mcp', install: NPM_CLEAN, 'type-check': ['npm', ['run', 'build']] },
  spine: { cwd: 'packages/spine/packages/spine', install: NPM_CLEAN, 'type-check': ['npm', ['run', 'typecheck']] },
  'spec-board': { cwd: 'apps/spec-board', install: NPM_CLEAN, 'type-check': ['npx', ['tsc', '--noEmit']] },
  'mission-control-local': {
    cwd: 'apps/mission-control-local',
    install: NPM_CLEAN,
    'type-check': ['npm', ['run', 'type-check']],
  },
  empire: { cwd: 'apps/empire', install: NPM_CLEAN, 'type-check': ['npm', ['run', 'type-check']] },
};
