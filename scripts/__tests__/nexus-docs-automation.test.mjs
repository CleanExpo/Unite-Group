/**
 * The weekly docs automation keeps the proposal for every fetched page when some pages fail to fetch, and still
 * turns the run red at the end.
 *
 * WHY. The collection step used to stop the whole job on any watcher exit other than 0. One vendor page that did not
 * load (exit 1 or 2) skipped the review and the proposal for the other 35 pages.
 *
 * HOW. The whole workflow is compared byte for byte with the approved text below, so any edit is a visible, reviewed
 * change to this file. Then the real run blocks of the two steps this change owns are cut out of that text and run
 * in bash, with a stand-in watcher that writes a report and exits as told:
 * - the collection step keeps going on exit 0, 1 or 2 when this run wrote a report that gives the same exit code,
 *   and stops on anything else (no report, a stale report, an exit above 2, an exit the report does not explain);
 * - the last step turns the run red when any page failed, which also fires "Notify Telegram on failure".
 * The step order and the keys of the two owned steps are checked against an allow-list, because a step-level
 * `if:` or `continue-on-error:` would change what the run blocks mean.
 *
 * UNI-3517. Every weekly run on main was red because GitHub refuses to let Actions open a pull request while the
 * repository setting "Allow GitHub Actions to create and approve pull requests" is off, so `gh pr create` exited 1
 * after the proposal branch had already been pushed. The proposal step's real run block now runs here with
 * stand-in git and gh: on that exact refusal it keeps the branch, writes the compare link to the job summary with
 * a warning, and passes; on any other pull request error it stays red; an open pull request is still updated.
 *
 * UNI-3644. The refusal used to be found by searching all of gh's error output for the phrase, so an error that
 * printed a real failure (a 502) beside the phrase passed. Now only GitHub's exact refusal line, blank lines
 * ignored, passes; a mixed error is red.
 *
 * UNI-3657. Every run pushed to one fixed branch, automation/nexus-docs-intelligence. The release gate refuses a
 * receipt for a branch an earlier pull request used, and main requires that receipt, so no proposal from it could
 * merge. Now each run proposes from a branch named for that run; an open proposal pull request keeps its branch,
 * and later runs push to it and update it. A failed lookup of open pull requests is red before anything is pushed.
 * A proposal is identified by more than its branch name: it must be into main and from this repository, so a fork's
 * pull request or one into another base with a matching branch name is never taken over, and the run attempt is
 * part of the new branch name, so a rerun never reuses the branch of a proposal that already merged.
 *
 * PREREQUISITES. bash and jq on PATH. The stand-in gh applies the step's own --jq expression with the real jq, so
 * the selection is tested rather than assumed; without jq the proposal tests stop with a message saying so.
 */

import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

const WORKFLOW = new URL('../../.github/workflows/nexus-official-docs-automation.yml', import.meta.url)
const COLLECT = 'Read-only collection of official-source evidence and content'
const FINAL = 'Turn the run red when an official source could not be fetched'
const WATCH_DIR = '.artifacts/nexus-official-docs'

const APPROVED_AUTOMATION_WORKFLOW = [
  "name: Nexus official-docs automation",
  "",
  "# Weekly read-only collection of official vendor documentation, deterministic",
  "# review, and an automated pull request proposing vendor-intelligence updates.",
  "# It never mutates `main`: proposals land on an isolated branch as a PR that a",
  "# human reviews and merges. Telegram notification uses owner-set repository",
  "# secrets referenced by name only — no secret value ever appears in this file.",
  "",
  "on:",
  "  schedule:",
  "    # 03:17 Sunday Australia/Brisbane (AEST, UTC+10; no daylight saving).",
  "    # Offset one hour after the read-only weekly evidence workflow.",
  "    - cron: '17 17 * * 6'",
  "  workflow_dispatch:",
  "",
  "# Elevated only to push an isolated branch and open a PR; `main` is never a target.",
  "permissions:",
  "  contents: write",
  "  pull-requests: write",
  "",
  "concurrency:",
  "  group: nexus-official-docs-automation",
  "  cancel-in-progress: false",
  "",
  "env:",
  "  AUTOMATION_BRANCH_PREFIX: automation/nexus-docs-intelligence",
  "  REVIEW_DIR: .artifacts/nexus-docs-review",
  "  WATCH_DIR: .artifacts/nexus-official-docs",
  "  CONTENT_DIR: content",
  "  SNAPSHOT_DIR: docs/vendor-intelligence/.snapshots",
  "",
  "jobs:",
  "  propose:",
  "    name: Collect, review and propose vendor-intelligence updates",
  "    runs-on: ubuntu-latest",
  "    timeout-minutes: 15",
  "    steps:",
  "      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1",
  "",
  "      - uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0",
  "        with:",
  "          node-version: '24'",
  "",
  "      - name: Test the watcher and review layer without external requests",
  "        run: |",
  "          npm run verify:docs-watch",
  "          npm run verify:docs-review",
  "",
  "      - name: Read-only collection of official-source evidence and content",
  "        id: collect",
  "        run: |",
  "          # The watcher exits 0 when every source was fetched, 1 when a non-critical source failed and 2 when a",
  "          # critical source failed. Failed pages must not stop the proposal for the pages that were fetched, so this",
  "          # step keeps going on those, and the last step turns the run red. Anything else stops the run here: no",
  "          # report from this run, an exit above 2, or an exit the report does not give (a crash). The watcher writes",
  "          # report.json last, so a report on disk means it finished.",
  "          # scripts/__tests__/nexus-docs-automation.test.mjs runs this block.",
  "          rm -f \"${WATCH_DIR}/report.json\"",
  "          set +e",
  "          node scripts/nexus-docs-watch.mjs \\",
  "            --root . \\",
  "            --config config/nexus-official-sources.json \\",
  "            --baseline config/nexus-official-sources.baseline.json \\",
  "            --write \"${WATCH_DIR}\" \\",
  "            --write-content \"${CONTENT_DIR}\"",
  "          code=$?",
  "          set -e",
  "          if [ ! -f \"${WATCH_DIR}/report.json\" ]; then",
  "            echo \"::error::The watcher exited ${code} without writing this run's report.\"",
  "            exit 1",
  "          fi",
  "          reported=$(node -p \"require('./${WATCH_DIR}/report.json').gates.exitCode\")",
  "          if [ \"${code}\" != \"${reported}\" ] || [ \"${code}\" -gt 2 ]; then",
  "            echo \"::error::The watcher exited ${code}, but its report gives ${reported}.\"",
  "            exit 1",
  "          fi",
  "          failed_count=$(node -p \"require('./${WATCH_DIR}/report.json').gates.monitorFailures.length\")",
  "          failed_ids=$(node -p \"require('./${WATCH_DIR}/report.json').gates.monitorFailures.join(' ')\")",
  "          echo \"failed_count=${failed_count}\" >> \"$GITHUB_OUTPUT\"",
  "          echo \"failed_ids=${failed_ids}\" >> \"$GITHUB_OUTPUT\"",
  "",
  "      - name: Deterministic review (no network, no baseline overwrite)",
  "        id: review",
  "        run: |",
  "          set +e",
  "          node scripts/nexus-docs-review.mjs \\",
  "            --root . \\",
  "            --report \"${WATCH_DIR}/report.json\" \\",
  "            --classification config/nexus-docs-classification.json \\",
  "            --content \"${CONTENT_DIR}\" \\",
  "            --snapshots \"${SNAPSHOT_DIR}\" \\",
  "            --write \"${REVIEW_DIR}\"",
  "          echo \"exit_code=$?\" >> \"$GITHUB_OUTPUT\"",
  "          material=$(node -e \"process.stdout.write(String(require('./${REVIEW_DIR}/review.json').summary.materialChanges))\")",
  "          echo \"material=${material}\" >> \"$GITHUB_OUTPUT\"",
  "",
  "      - name: Upload deterministic evidence",
  "        if: always()",
  "        uses: actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9 # v7.0.2",
  "        with:",
  "          name: nexus-docs-automation-${{ github.run_id }}",
  "          path: |",
  "            .artifacts/nexus-official-docs/",
  "            .artifacts/nexus-docs-review/",
  "          if-no-files-found: warn",
  "          retention-days: 30",
  "",
  "      - name: Open or update the proposal pull request",
  "        id: pr",
  "        if: steps.review.outputs.material != '0'",
  "        env:",
  "          GH_TOKEN: ${{ github.token }}",
  "        run: |",
  "          set -euo pipefail",
  "          git config user.name 'nexus-docs-bot'",
  "          git config user.email 'nexus-docs-bot@users.noreply.github.com'",
  "",
  "          # Each run proposes from a branch named for that run and attempt, because the release gate refuses a",
  "          # receipt for a branch an earlier pull request used, and main requires that receipt (UNI-3657). An open",
  "          # proposal pull request keeps its branch, so later runs push to it and update that pull request instead",
  "          # of opening another. A proposal is into main and from this repository; a branch name alone does not",
  "          # make one, so a fork's pull request is never taken over. A failed lookup stops the step here, before",
  "          # anything is pushed. scripts/__tests__/nexus-docs-automation.test.mjs runs this block.",
  "          open_prs=$(gh pr list --state open --limit 1000 --json number,headRefName,baseRefName,isCrossRepository --jq '.[] | select(.baseRefName == \"main\" and .isCrossRepository == false) | \"\\(.number) \\(.headRefName)\"')",
  "          branch=\"${AUTOMATION_BRANCH_PREFIX}-${GITHUB_RUN_ID}-${GITHUB_RUN_ATTEMPT}\"",
  "          existing=\"\"",
  "          while read -r number head; do",
  "            case \"${head}\" in",
  "              \"${AUTOMATION_BRANCH_PREFIX}\"-*)",
  "                existing=\"${number}\"",
  "                branch=\"${head}\"",
  "                break",
  "                ;;",
  "            esac",
  "          done <<< \"${open_prs}\"",
  "",
  "          # Register + fetch any existing remote branch so --force-with-lease below",
  "          # has a real tracked remote-tracking ref to compare against. checkout only",
  "          # fetched main (single-branch); a plain `git fetch origin <branch>` alone",
  "          # writes FETCH_HEAD but does not register the ref as a tracked remote",
  "          # branch under this single-branch clone's restricted fetch refspec, and",
  "          # --force-with-lease silently ignores an untracked ref (verified empirically).",
  "          git remote set-branches --add origin \"${branch}\"",
  "          git fetch origin \"${branch}\" || true",
  "",
  "          # Refresh the proposed snapshot baseline and stage the review report.",
  "          mkdir -p \"${SNAPSHOT_DIR}\"",
  "          cp -f \"${CONTENT_DIR}\"/*.txt \"${SNAPSHOT_DIR}/\" 2>/dev/null || true",
  "          cp -f \"${REVIEW_DIR}/review.md\" docs/vendor-intelligence/REVIEW.md",
  "",
  "          git checkout -B \"${branch}\"",
  "          git add \"${SNAPSHOT_DIR}\" docs/vendor-intelligence/REVIEW.md",
  "          if git diff --cached --quiet; then",
  "            echo \"No snapshot changes to propose.\"",
  "            echo \"created=false\" >> \"$GITHUB_OUTPUT\"",
  "            exit 0",
  "          fi",
  "",
  "          material=\"${{ steps.review.outputs.material }}\"",
  "          # The repo's commit-messages CI job needs a Linear ref on the subject and a",
  "          # Gate: line in the body. UNI-3431 is the standing ticket for these proposals.",
  "          # The Gate: paragraph names only what ran here; no review is claimed.",
  "          # scripts/__tests__/nexus-docs-proposal-commit.test.mjs runs these exact lines.",
  "          git commit -F - <<COMMIT_MSG",
  "          chore(nexus-docs): propose vendor-intelligence updates (${material} material) (UNI-3431)",
  "",
  "          Refreshes docs/vendor-intelligence/.snapshots and",
  "          docs/vendor-intelligence/REVIEW.md from this week's official-docs run.",
  "",
  "          What cannot happen after this merge: the committed vendor-intelligence",
  "          snapshots lag the official documentation this run fetched and classified.",
  "",
  "          Gate: automated only. nexus-docs-watch fetched and fingerprinted the",
  "          official sources, and nexus-docs-review classified ${material} material",
  "          change(s) against the committed snapshots. No human or model review has",
  "          run on this commit; a human reviews this pull request before merge.",
  "          Run: ${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}",
  "          COMMIT_MSG",
  "          git push --force-with-lease origin \"${branch}\"",
  "",
  "          # Dedup: the open proposal pull request found above is updated instead of opening another.",
  "          body=\"Automated weekly vendor-intelligence review proposes ${material} material documentation change(s).\\n\\nReview the snapshot diffs under \\`${SNAPSHOT_DIR}\\` and \\`docs/vendor-intelligence/REVIEW.md\\`. This PR never mutates \\`main\\`; merge only after human review.\"",
  "          if [ -n \"${existing}\" ]; then",
  "            gh pr edit \"${existing}\" --body \"$(printf '%b' \"${body}\")\"",
  "            url=$(gh pr view \"${existing}\" --json url --jq '.url')",
  "          else",
  "            # GitHub refuses to let Actions open a pull request while the repository setting \"Allow GitHub",
  "            # Actions to create and approve pull requests\" is off (UNI-3517). That one refusal keeps the pushed",
  "            # branch, leaves the compare link in the job summary and a warning, and passes: once someone opens",
  "            # the pull request from that link, later runs update it above. Any other failure stays red.",
  "            # scripts/__tests__/nexus-docs-automation.test.mjs runs this block.",
  "            err=$(mktemp)",
  "            if ! url=$(gh pr create \\",
  "              --base main \\",
  "              --head \"${branch}\" \\",
  "              --title \"chore(nexus-docs): weekly vendor-intelligence proposals\" \\",
  "              --body \"$(printf '%b' \"${body}\")\" 2>\"${err}\"); then",
  "              cat \"${err}\" >&2",
  "              # Only GitHub's exact refusal line counts, blank lines ignored. Any other text, even printed beside",
  "              # the refusal, is a real failure and stays red (UNI-3644). An unreadable error file reads as empty.",
  "              refusal='pull request create failed: GraphQL: GitHub Actions is not permitted to create or approve pull requests (createPullRequest)'",
  "              printed=$(grep -v '^[[:space:]]*$' \"${err}\" || true)",
  "              if [ \"${printed}\" != \"${refusal}\" ]; then",
  "                exit 1",
  "              fi",
  "              compare=\"${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/compare/main...${branch}?expand=1\"",
  "              echo \"::warning::GitHub Actions may not open pull requests in this repository, so the ${material} proposed change(s) are on branch ${branch} with no pull request. Open one from ${compare}; later runs then update it.\"",
  "              {",
  "                echo \"### Vendor-intelligence proposal is waiting for a pull request\"",
  "                echo \"\"",
  "                echo \"${material} material change(s) were pushed to \\`${branch}\\`. GitHub Actions may not open pull requests in this repository, so open one from ${compare}. Later runs then update it.\"",
  "              } >> \"$GITHUB_STEP_SUMMARY\"",
  "              {",
  "                echo \"created=false\"",
  "                echo \"branch_only=true\"",
  "                echo \"url=${compare}\"",
  "              } >> \"$GITHUB_OUTPUT\"",
  "              exit 0",
  "            fi",
  "          fi",
  "          echo \"created=true\" >> \"$GITHUB_OUTPUT\"",
  "          echo \"url=${url}\" >> \"$GITHUB_OUTPUT\"",
  "",
  "      - name: Notify Telegram (summary and PR link only)",
  "        if: steps.pr.outputs.created == 'true' || steps.pr.outputs.branch_only == 'true'",
  "        env:",
  "          TELEGRAM_BOT_TOKEN: ${{ secrets.TELEGRAM_BOT_TOKEN }}",
  "          TELEGRAM_CHAT_ID: ${{ secrets.TELEGRAM_CHAT_ID }}",
  "          PR_URL: ${{ steps.pr.outputs.url }}",
  "          BRANCH_ONLY: ${{ steps.pr.outputs.branch_only }}",
  "          MATERIAL: ${{ steps.review.outputs.material }}",
  "        run: |",
  "          set -euo pipefail",
  "          if [ -z \"${TELEGRAM_BOT_TOKEN}\" ] || [ -z \"${TELEGRAM_CHAT_ID}\" ]; then",
  "            echo \"Telegram secrets unset; skipping notification.\"",
  "            exit 0",
  "          fi",
  "          text=\"Nexus docs automation: ${MATERIAL} material change(s) proposed. Review: ${PR_URL}\"",
  "          if [ \"${BRANCH_ONLY}\" = \"true\" ]; then",
  "            text=\"Nexus docs automation: ${MATERIAL} material change(s) proposed on a branch with no pull request yet. Open one: ${PR_URL}\"",
  "          fi",
  "          curl --silent --show-error --fail --retry 3 --retry-delay 5 --max-time 30 \\",
  "            -X POST \"https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage\" \\",
  "            --data-urlencode \"chat_id=${TELEGRAM_CHAT_ID}\" \\",
  "            --data-urlencode \"text=${text}\" \\",
  "            --data-urlencode \"disable_web_page_preview=true\" > /dev/null",
  "",
  "      - name: Turn the run red when an official source could not be fetched",
  "        env:",
  "          FAILED_COUNT: ${{ steps.collect.outputs.failed_count }}",
  "          FAILED_IDS: ${{ steps.collect.outputs.failed_ids }}",
  "        run: |",
  "          # Runs after the proposal for the fetched pages, so a failed page never blocks it. A red run here also",
  "          # sends the failure alert below. An empty count means the collection step did not report: stay red.",
  "          # scripts/__tests__/nexus-docs-automation.test.mjs runs this block.",
  "          if [ \"${FAILED_COUNT}\" = \"0\" ]; then",
  "            echo \"Every official source was fetched.\"",
  "            exit 0",
  "          fi",
  "          echo \"::error::${FAILED_COUNT:-An unknown number of} official source(s) could not be fetched: ${FAILED_IDS:-unknown}. They are listed in the review; their snapshots were left unchanged.\"",
  "          exit 1",
  "",
  "      - name: Notify Telegram on failure",
  "        if: failure()",
  "        env:",
  "          TELEGRAM_BOT_TOKEN: ${{ secrets.TELEGRAM_BOT_TOKEN }}",
  "          TELEGRAM_CHAT_ID: ${{ secrets.TELEGRAM_CHAT_ID }}",
  "          RUN_URL: ${{ github.server_url }}/${{ github.repository }}/actions/runs/${{ github.run_id }}",
  "        run: |",
  "          set -euo pipefail",
  "          if [ -z \"${TELEGRAM_BOT_TOKEN}\" ] || [ -z \"${TELEGRAM_CHAT_ID}\" ]; then",
  "            echo \"Telegram secrets unset; skipping failure notification.\"",
  "            exit 0",
  "          fi",
  "          text=\"Nexus docs automation FAILED. Logs: ${RUN_URL}\"",
  "          curl --silent --show-error --fail --retry 3 --retry-delay 5 --max-time 30 \\",
  "            -X POST \"https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage\" \\",
  "            --data-urlencode \"chat_id=${TELEGRAM_CHAT_ID}\" \\",
  "            --data-urlencode \"text=${text}\" > /dev/null",
  "",
].join('\n')

const indentOf = (line) => line.length - line.trimStart().length

/** Steps of the single job, in order: { name, keys, lines }. Keys are the step's top-level keys. */
function steps(text) {
  const lines = text.split('\n')
  const out = []
  for (const line of lines) {
    if (/^ {6}- /.test(line)) {
      const first = line.slice(8)
      out.push({ name: first.startsWith('name: ') ? first.slice(6) : first, keys: [first.split(':')[0]], lines: [line] })
    } else if (out.length && (line.trim() === '' || indentOf(line) > 6)) {
      const step = out[out.length - 1]
      step.lines.push(line)
      if (/^ {8}[A-Za-z_-]+:/.test(line)) step.keys.push(line.trim().split(':')[0])
    } else if (out.length && line.trim()) {
      break
    }
  }
  return out
}

/** The dedented `run: |` block of the named step. */
function runBlock(text, name) {
  const step = steps(text).find((s) => s.name === name)
  assert.ok(step, `workflow keeps a step named "${name}"`)
  const at = step.lines.findIndex((l) => /^ {8}run: \|\s*$/.test(l))
  assert.ok(at >= 0, `step "${name}" has a run: | block`)
  const body = []
  for (const line of step.lines.slice(at + 1)) {
    if (line.trim() && indentOf(line) <= 8) break
    body.push(line)
  }
  const min = Math.min(...body.filter((l) => l.trim()).map(indentOf))
  return body.map((l) => l.slice(min)).join('\n')
}

const BASH = process.platform === 'win32' ? 'C:/Program Files/Git/bin/bash.exe' : 'bash'

/** Runs a block the way GitHub runs a `run:` step: bash --noprofile --norc -eo pipefail. */
function runStep(root, script, env) {
  const file = path.join(root, 'step.sh')
  writeFileSync(file, `${script}\n`)
  const output = path.join(root, 'github-output.txt')
  rmSync(output, { force: true })
  const base = { ...process.env }
  const key = Object.keys(base).find((k) => k.toLowerCase() === 'path') ?? 'PATH'
  base[key] = `${path.dirname(process.execPath)}${path.delimiter}${base[key] ?? ''}`
  const result = spawnSync(BASH, ['--noprofile', '--norc', '-eo', 'pipefail', file], {
    cwd: root,
    encoding: 'utf8',
    env: { ...base, GITHUB_OUTPUT: output, ...env },
  })
  const outputs = Object.fromEntries((existsSync(output) ? readFileSync(output, 'utf8') : '')
    .split('\n').filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]))
  return { status: result.status, log: `${result.stdout}${result.stderr}`, outputs }
}

// A stand-in watcher: writes the planned report into its --write directory (if any), then exits as planned.
const FAKE_WATCHER = [
  "import { mkdirSync, writeFileSync } from 'node:fs'",
  'const plan = JSON.parse(process.env.FAKE_WATCHER_PLAN)',
  "const dir = process.argv[process.argv.indexOf('--write') + 1]",
  'if (plan.report) {',
  '  mkdirSync(dir, { recursive: true })',
  "  writeFileSync(`${dir}/report.json`, JSON.stringify(plan.report))",
  '}',
  'process.exit(plan.exit)',
  '',
].join('\n')

const report = (exitCode, monitorFailures) => ({ gates: { exitCode, monitorFailures, criticalFailures: [] } })

function collect(plan, { staleReport } = {}) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'nexus-docs-automation-'))
  try {
    mkdirSync(path.join(root, 'scripts'), { recursive: true })
    writeFileSync(path.join(root, 'scripts', 'nexus-docs-watch.mjs'), FAKE_WATCHER)
    if (staleReport) {
      mkdirSync(path.join(root, WATCH_DIR), { recursive: true })
      writeFileSync(path.join(root, WATCH_DIR, 'report.json'), JSON.stringify(staleReport))
    }
    return runStep(root, runBlock(APPROVED_AUTOMATION_WORKFLOW, COLLECT), {
      WATCH_DIR,
      CONTENT_DIR: 'content',
      FAKE_WATCHER_PLAN: JSON.stringify(plan),
    })
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

function finalStep(env) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'nexus-docs-automation-final-'))
  try {
    return runStep(root, runBlock(APPROVED_AUTOMATION_WORKFLOW, FINAL), env)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

const PROPOSE = 'Open or update the proposal pull request'
const MATERIAL_EXPR = '${{ steps.review.outputs.material }}'
// The exact line `gh pr create` printed on run 46169684738 (29 Nov 2026) while the repository setting
// "Allow GitHub Actions to create and approve pull requests" is off.
const REFUSED = 'pull request create failed: GraphQL: GitHub Actions is not permitted to create or approve pull requests (createPullRequest)'
// UNI-3657: each run proposes from a branch named for that run (GITHUB_RUN_ID below), never the bare prefix,
// because the release gate refuses a receipt for a branch an earlier pull request used.
const PREFIX = 'automation/nexus-docs-intelligence'
// The branch carries the run id and the run attempt (GITHUB_RUN_ATTEMPT below), so a rerun gets a fresh branch.
const RUN_BRANCH = `${PREFIX}-1234567890-1`
const COMPARE = `https://github.com/CleanExpo/Unite-Group/compare/main...${RUN_BRANCH}?expand=1`
/** An open pull request as `gh pr list --json` returns it: into main and from this repository unless told. */
const openPr = (number, headRefName, extra = {}) => ({ number, headRefName, baseRefName: 'main', isCrossRepository: false, ...extra })
// None of these is a proposal: another branch, the old fixed branch, a lookalike prefix, a fork's pull request and
// a pull request into another base. The last two have a matching branch name, which alone is not enough.
const FORK_PR = openPr(8, `${PREFIX}-555`, { isCrossRepository: true })
const OTHER_BASE_PR = openPr(9, `${PREFIX}-666`, { baseRefName: 'develop' })
const OTHER_OPEN_PRS = [
  openPr(7, 'feature/unrelated'),
  openPr(5, PREFIX),
  openPr(6, `${PREFIX}x-lookalike`),
  FORK_PR,
  OTHER_BASE_PR,
]
const JQ = spawnSync('jq', ['--version'], { encoding: 'utf8' })

// Stand-ins on PATH. git records its calls and reports staged changes; gh answers as FAKE_GH tells it.
// `gh pr list` runs the step's own --jq expression through the real jq over FAKE_GH_OPEN_PRS (JSON), so the
// selection of the open proposal pull request is tested, not assumed.
const FAKE_GIT = [
  '#!/usr/bin/env bash',
  'echo "git $*" >> "$CALLS"',
  'if [ "$1" = commit ]; then cat > /dev/null; fi',
  'if [ "$1" = diff ]; then exit 1; fi',
  'exit 0',
  '',
].join('\n')
const FAKE_GH = [
  '#!/usr/bin/env bash',
  'echo "gh $*" >> "$CALLS"',
  'case "$1 $2" in',
  '  "pr list")',
  '    if [ -n "${FAKE_GH_LIST_ERROR:-}" ]; then echo "${FAKE_GH_LIST_ERROR}" >&2; exit 1; fi',
  '    expr=""; prev=""',
  '    for arg in "$@"; do if [ "${prev}" = "--jq" ]; then expr="${arg}"; fi; prev="${arg}"; done',
  // gh prints nothing for a null result (run 46317269782 had no open pull request and took the create path);
  // plain `jq -r` prints "null", so null results are dropped here to match gh.
  '    printf "%s" "${FAKE_GH_OPEN_PRS:-[]}" | jq -r "${expr:-.} | select(. != null)" ;;',
  '  "pr edit") exit 0 ;;',
  '  "pr view") echo "https://github.com/CleanExpo/Unite-Group/pull/$3" ;;',
  '  "pr create")',
  '    if [ -n "${FAKE_GH_CREATE_ERROR:-}" ]; then echo "${FAKE_GH_CREATE_ERROR}" >&2; exit 1; fi',
  '    echo "https://github.com/CleanExpo/Unite-Group/pull/77" ;;',
  '  *) echo "unexpected gh call: $*" >&2; exit 64 ;;',
  'esac',
  '',
].join('\n')

/** Runs the proposal step's real run block with stand-in git and gh. */
function propose(env, text = APPROVED_AUTOMATION_WORKFLOW) {
  assert.equal(JQ.status, 0, `these tests need jq on PATH: the stand-in gh applies the step's --jq expression with it (${JQ.error?.message ?? JQ.stderr})`)
  const root = mkdtempSync(path.join(os.tmpdir(), 'nexus-docs-automation-propose-'))
  try {
    const bin = path.join(root, 'bin')
    mkdirSync(bin)
    writeFileSync(path.join(bin, 'git'), FAKE_GIT, { mode: 0o755 })
    writeFileSync(path.join(bin, 'gh'), FAKE_GH, { mode: 0o755 })
    mkdirSync(path.join(root, '.artifacts/nexus-docs-review'), { recursive: true })
    writeFileSync(path.join(root, '.artifacts/nexus-docs-review/review.md'), '# review\n')
    mkdirSync(path.join(root, 'docs/vendor-intelligence'), { recursive: true })
    const block = runBlock(text, PROPOSE)
    assert.ok(block.includes(MATERIAL_EXPR), 'the proposal step reads the review material count')
    const script = block.split(MATERIAL_EXPR).join('36')
    assert.doesNotMatch(script, /\$\{\{/, 'the proposal step uses a GitHub expression this test does not model')
    const calls = path.join(root, 'calls.txt')
    const summary = path.join(root, 'summary.md')
    writeFileSync(calls, '')
    const result = runStep(root, script, {
      PATH: `${bin}${path.delimiter}${process.env.PATH}`,
      CALLS: calls,
      GITHUB_STEP_SUMMARY: summary,
      GITHUB_SERVER_URL: 'https://github.com',
      GITHUB_REPOSITORY: 'CleanExpo/Unite-Group',
      GITHUB_RUN_ID: '1234567890',
      GITHUB_RUN_ATTEMPT: '1',
      AUTOMATION_BRANCH_PREFIX: PREFIX,
      REVIEW_DIR: '.artifacts/nexus-docs-review',
      CONTENT_DIR: 'content',
      SNAPSHOT_DIR: 'docs/vendor-intelligence/.snapshots',
      ...env,
    })
    return {
      ...result,
      calls: readFileSync(calls, 'utf8'),
      summary: existsSync(summary) ? readFileSync(summary, 'utf8') : '',
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

test('the automation workflow matches the approved text byte for byte', () => {
  assert.equal(readFileSync(WORKFLOW, 'utf8'), APPROVED_AUTOMATION_WORKFLOW)
})

test('the failed-page step runs last before the failure alert, and the owned steps carry only allowed keys', () => {
  const list = steps(APPROVED_AUTOMATION_WORKFLOW)
  const names = list.map((s) => s.name)
  const at = (name) => {
    const index = names.indexOf(name)
    assert.ok(index >= 0, `step "${name}" exists`)
    return index
  }
  assert.ok(at(COLLECT) < at('Deterministic review (no network, no baseline overwrite)'))
  assert.ok(at('Open or update the proposal pull request') < at(FINAL))
  assert.ok(at('Notify Telegram (summary and PR link only)') < at(FINAL))
  assert.equal(at(FINAL) + 1, at('Notify Telegram on failure'))
  assert.equal(at('Notify Telegram on failure'), names.length - 1)

  assert.deepEqual(list[at(COLLECT)].keys, ['name', 'id', 'run'])
  // A `continue-on-error:` here would turn every pull request failure green, not only GitHub's refusal.
  assert.deepEqual(list[at(PROPOSE)].keys, ['name', 'id', 'if', 'env', 'run'])
  assert.deepEqual(list[at(FINAL)].keys, ['name', 'env', 'run'])
  assert.deepEqual(list[at(FINAL)].lines.filter((l) => /^ {10}[A-Z_]+:/.test(l)).map((l) => l.trim()), [
    'FAILED_COUNT: ${{ steps.collect.outputs.failed_count }}',
    'FAILED_IDS: ${{ steps.collect.outputs.failed_ids }}',
  ])
})

test('the collection step keeps going on failed pages and stops on a crash', () => {
  const allFetched = collect({ exit: 0, report: report(0, []) })
  assert.equal(allFetched.status, 0, allFetched.log)
  assert.deepEqual(allFetched.outputs, { failed_count: '0', failed_ids: '' })

  const normalFailed = collect({ exit: 1, report: report(1, ['openai.api.models']) })
  assert.equal(normalFailed.status, 0, normalFailed.log)
  assert.deepEqual(normalFailed.outputs, { failed_count: '1', failed_ids: 'openai.api.models' })

  const criticalFailed = collect({ exit: 2, report: report(2, ['a.one', 'b.two']) })
  assert.equal(criticalFailed.status, 0, criticalFailed.log)
  assert.deepEqual(criticalFailed.outputs, { failed_count: '2', failed_ids: 'a.one b.two' })

  const stops = [
    ['a crash before any report', { exit: 1 }, undefined],
    ['a crash with a stale report from an earlier run', { exit: 1 }, report(1, ['old.page'])],
    ['an exit above 2', { exit: 3, report: report(3, []) }, undefined],
    ['exit 1 with a report that gives 0', { exit: 1, report: report(0, []) }, undefined],
    ['exit 0 with a report that gives 1', { exit: 0, report: report(1, ['a.one']) }, undefined],
  ]
  for (const [label, plan, staleReport] of stops) {
    const result = collect(plan, { staleReport })
    assert.notEqual(result.status, 0, `${label} must stop the run\n${result.log}`)
    assert.equal(result.outputs.failed_count, undefined, `${label} must not report a failed-page count`)
  }
})

test('the last step turns the run red when any page failed, and when the count is missing', () => {
  const clean = finalStep({ FAILED_COUNT: '0', FAILED_IDS: '' })
  assert.equal(clean.status, 0, clean.log)

  const failed = finalStep({ FAILED_COUNT: '2', FAILED_IDS: 'a.one b.two' })
  assert.notEqual(failed.status, 0)
  assert.match(failed.log, /a\.one b\.two/)

  const missing = finalStep({ FAILED_COUNT: '', FAILED_IDS: '' })
  assert.notEqual(missing.status, 0, 'an empty count is not a clean run')
})

test('when GitHub refuses to let Actions open the pull request, the step keeps the branch, leaves the compare link and passes', () => {
  const refused = propose({ FAKE_GH_CREATE_ERROR: REFUSED })
  assert.equal(refused.status, 0, refused.log)
  assert.ok(refused.calls.split('\n').includes(`git push --force-with-lease origin ${RUN_BRANCH}`), `the run's own branch is pushed first\n${refused.calls}`)
  assert.match(refused.calls, /^gh pr create /m)
  assert.equal(refused.outputs.created, 'false', 'no pull request exists, so none is claimed')
  assert.equal(refused.outputs.branch_only, 'true')
  assert.equal(refused.outputs.url, COMPARE)
  assert.ok(refused.summary.includes(COMPARE), `the job summary carries the compare link\n${refused.summary}`)
  assert.match(refused.log, /::warning::/, 'the run carries a visible warning')
  assert.ok(refused.log.includes(REFUSED), 'the refusal itself stays in the log')

  const padded = propose({ FAKE_GH_CREATE_ERROR: `\n${REFUSED}\n\n` })
  assert.equal(padded.status, 0, `blank lines around the refusal are ignored\n${padded.log}`)
  assert.equal(padded.outputs.branch_only, 'true')
})

test('a real error printed together with the refusal phrase still turns the step red (UNI-3644)', () => {
  const mixed = [
    ['a 502 printed before the refusal line', `HTTP 502: Bad Gateway (https://api.github.com/graphql)\n${REFUSED}`],
    ['a 502 printed after the refusal line', `${REFUSED}\nHTTP 502: Bad Gateway (https://api.github.com/graphql)`],
    ['the refusal phrase inside a longer line', `${REFUSED}; HTTP 502: Bad Gateway`],
    ['an error that prints only blank lines', ' \n\n'],
  ]
  for (const [label, error] of mixed) {
    const failed = propose({ FAKE_GH_CREATE_ERROR: error })
    assert.notEqual(failed.status, 0, `${label} must stop the run\n${failed.log}`)
    assert.equal(failed.outputs.created, undefined, label)
    assert.equal(failed.outputs.branch_only, undefined, label)
  }
})

test('any other pull request failure still turns the step red', () => {
  for (const error of ['HTTP 502: Bad Gateway (https://api.github.com/graphql)', 'GraphQL: Resource not accessible by integration (createPullRequest)']) {
    const failed = propose({ FAKE_GH_CREATE_ERROR: error })
    assert.notEqual(failed.status, 0, `${error} must stop the run\n${failed.log}`)
    assert.equal(failed.outputs.created, undefined)
    assert.equal(failed.outputs.branch_only, undefined)
    assert.ok(failed.log.includes(error), 'the error stays in the log')
  }
})

test('an open proposal pull request is updated on its own branch, and a new one is opened when GitHub allows it', () => {
  const openBranch = `${PREFIX}-999`
  const updated = propose({ FAKE_GH_OPEN_PRS: JSON.stringify([...OTHER_OPEN_PRS, openPr(42, openBranch)]) })
  assert.equal(updated.status, 0, updated.log)
  const calls = updated.calls.split('\n')
  assert.ok(calls.includes(`git checkout -B ${openBranch}`), `the open pull request's branch is checked out\n${updated.calls}`)
  assert.ok(calls.includes(`git push --force-with-lease origin ${openBranch}`), `the open pull request's branch is pushed\n${updated.calls}`)
  assert.match(updated.calls, /^gh pr edit 42 /m)
  assert.doesNotMatch(updated.calls, /^gh pr create /m)
  assert.equal(updated.outputs.created, 'true')
  assert.equal(updated.outputs.url, 'https://github.com/CleanExpo/Unite-Group/pull/42')
  assert.equal(updated.outputs.branch_only, undefined)

  const opened = propose({})
  assert.equal(opened.status, 0, opened.log)
  assert.match(opened.calls, new RegExp(`^gh pr create .*--head ${RUN_BRANCH} `, 'm'), opened.calls)
  assert.equal(opened.outputs.created, 'true')
  assert.equal(opened.outputs.url, 'https://github.com/CleanExpo/Unite-Group/pull/77')
  assert.equal(opened.outputs.branch_only, undefined)
})

test('each run proposes from a branch no merged pull request used, never the old fixed branch (UNI-3657)', () => {
  // Open pull requests on other branches, on the old fixed branch and on a lookalike prefix are not proposals.
  const fresh = propose({ FAKE_GH_OPEN_PRS: JSON.stringify(OTHER_OPEN_PRS) })
  assert.equal(fresh.status, 0, fresh.log)
  const calls = fresh.calls.split('\n')
  assert.ok(calls.includes(`git remote set-branches --add origin ${RUN_BRANCH}`), fresh.calls)
  assert.ok(calls.includes(`git checkout -B ${RUN_BRANCH}`), fresh.calls)
  assert.ok(calls.includes(`git push --force-with-lease origin ${RUN_BRANCH}`), fresh.calls)
  assert.doesNotMatch(fresh.calls, /^gh pr edit /m, 'no open proposal pull request, so none is edited')
  for (const line of calls) {
    assert.ok(!/ (origin )?automation\/nexus-docs-intelligence$/.test(line), `the old fixed branch is never used: ${line}`)
  }
  // The lookup asks for open pull requests only, and enough of them that a busy repository does not hide one.
  assert.match(fresh.calls, /^gh pr list .*--state open .*--limit 1000 /m, fresh.calls)
})

test("a fork's pull request or one into another base is never taken over, even with a matching branch name (UNI-3657)", () => {
  for (const [label, other] of [['a fork', FORK_PR], ['another base', OTHER_BASE_PR]]) {
    const run = propose({ FAKE_GH_OPEN_PRS: JSON.stringify([other]) })
    assert.equal(run.status, 0, `${label}\n${run.log}`)
    assert.doesNotMatch(run.calls, /^gh pr edit /m, `${label}: its pull request is not edited\n${run.calls}`)
    assert.ok(!run.calls.split('\n').includes(`git push --force-with-lease origin ${other.headRefName}`), `${label}: its branch is not pushed\n${run.calls}`)
    assert.match(run.calls, new RegExp(`^gh pr create .*--head ${RUN_BRANCH} `, 'm'), `${label}: the run opens its own proposal\n${run.calls}`)
  }
  // The lookup asks GitHub for the base and the head repository; a branch name alone does not identify a proposal.
  const run = propose({})
  assert.match(run.calls, /^gh pr list .*--json \S*baseRefName\S* /m, run.calls)
  assert.match(run.calls, /^gh pr list .*--json \S*isCrossRepository\S* /m, run.calls)
})

test('a rerun of the same run proposes from a fresh branch, never the branch of an earlier attempt (UNI-3657)', () => {
  const rerun = propose({ GITHUB_RUN_ATTEMPT: '2' })
  assert.equal(rerun.status, 0, rerun.log)
  const calls = rerun.calls.split('\n')
  assert.ok(calls.includes(`git push --force-with-lease origin ${PREFIX}-1234567890-2`), rerun.calls)
  assert.ok(!calls.includes(`git push --force-with-lease origin ${RUN_BRANCH}`), `the first attempt's branch is not reused\n${rerun.calls}`)
})

test('a failed lookup of open pull requests turns the step red before anything is pushed (UNI-3657)', () => {
  const failed = propose({ FAKE_GH_LIST_ERROR: 'HTTP 502: Bad Gateway (https://api.github.com/graphql)' })
  assert.notEqual(failed.status, 0, failed.log)
  assert.doesNotMatch(failed.calls, /^git push /m, `nothing is pushed when the lookup failed\n${failed.calls}`)
  assert.doesNotMatch(failed.calls, /^gh pr create /m)
  assert.equal(failed.outputs.created, undefined)
  assert.equal(failed.outputs.branch_only, undefined)
})
