// scripts/__tests__/claude-review-security.test.mjs
//
// Guards the Claude review job's security boundary. That job feeds
// attacker-controlled PR diff text to a model holding a repo-scoped GitHub App
// token, so two properties are the whole boundary:
//
//   1. track_progress must not be enabled. At the pinned action SHA
//      (459ad358ae43fea66bfefd0a1f8d840b4b9791fb) src/modes/detector.ts forces
//      TAG mode for pull_request events when trackProgress is true, and tag mode
//      runs with acceptEdits plus git add/commit and the action's push wrapper
//      against the branch under review — a reviewer able to write to the code it
//      is reviewing.
//
//   2. The allowed-tools set must be exactly the PR-bound inline-comment MCP
//      tool plus two read-only gh commands. `gh pr comment` takes an arbitrary
//      PR number, --repo, --edit-last and --delete-last --yes, so it is not
//      scoped to the PR under review.
//
// THIS FILE HAS BEEN DEFEATED REPEATEDLY. Every previous version was broken by
// independent review, each mutant leaving it green:
//   - text matching missed a quoted `"track_progress": true` key;
//   - it read only the FIRST --allowedTools occurrence, while the action
//     accumulates every one of them;
//   - it accepted only --allowedTools, while the action's parse-tools.ts
//     defines ALLOWED_TOOLS_FLAGS = {"allowedTools", "allowed-tools"};
//   - it checked for unexpected tools but never for MISSING required ones, so
//     deleting the inline-comment tool silently disarmed the reviewer;
//   - it counted one STATIC step, so a two-entry strategy.matrix executed the
//     Claude step twice unnoticed;
//   - its local-action walk was one level deep and checked only track_progress,
//     so a composite referencing a second composite escaped entirely;
//   - the file was unregistered in package.json, so CI never ran it at all;
//   - it matched only DOUBLE-quoted tool values, while the action tokenises with
//     shell-quote and accepts single-quoted, unquoted and multiple consecutive
//     values — so `--allowedTools 'Bash(gh pr comment:*)'` was granted and
//     ignored;
//   - its `seen` set treated the execution graph as a set, so one composite
//     referenced TWICE from the same workflow counted once;
//   - its matrix arithmetic subtracted every exclude entry whether or not it
//     matched a real combination, and added every include entry whether or not
//     it merely extended one;
//   - and its default-tools exemption was attached to a FILENAME, so a second,
//     ungated, contents:write job added to that same file inherited the
//     action's write-capable defaults unchallenged.
//
// It now builds the TRANSITIVE EXECUTION GRAPH — every workflow, matrix
// expansion, reusable workflow and nested composite — tokenises claude_args the
// way the action does, and decides the default-tools exemption from the
// containing job's actual trigger gate and permissions rather than its filename.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parseWorkflowYaml } from '../lib/workflow-yaml.mjs'

const ROOT = process.cwd()
const WORKFLOWS = join(ROOT, '.github', 'workflows')
const CLAUDE_ACTION = 'anthropics/claude-code-action'
const REVIEW_WORKFLOW = 'claude-code-review.yml'

const REQUIRED_TOOLS = [
  'mcp__github_inline_comment__create_inline_comment',
  'Bash(gh pr diff:*)',
  'Bash(gh pr view:*)',
]

/**
 * Map a GitHub Actions YAML document onto the subset `parseWorkflowYaml`
 * implements, without going through Python/PyYAML (UNI-2662).
 *
 * Two spellings the production runner accepts, and this guard must still see:
 *   - `"track_progress": true` — a quoted key. Independent review planted this
 *     and a text matcher missed it. Simple quoted keys with no backslash are
 *     unfolded to plain keys; a key that contains an escape is left for the
 *     reader to refuse, so the suite goes red rather than skipping the file.
 *   - `run: >-` — a folded block scalar (ci.yml). This walker does not read
 *     `run:` bodies, only `uses` / `with` / `if` / matrix. Rewriting `>` to `|`
 *     keeps the document structure and lets the existing reader grade it.
 *
 * Anything else the reader does not implement still throws. That is fail-closed:
 * an unreadable workflow cannot hide a Claude step.
 */
function toReadableWorkflowYaml(source) {
  return source
    .replace(/^([ \t]*(?:-[ \t]*)?)(["'])([^"'\\]+)\2(\s*:)/gm, '$1$3$4')
    .replace(/^(\s*(?:-\s+)?[^\s:#][^:]*:\s*)>([-+]?\d*)(\s*(?:#.*)?)?$/gm, '$1|$2$3')
}

function parseYaml(path) {
  const source = readFileSync(path, 'utf8')
  try {
    return parseWorkflowYaml(toReadableWorkflowYaml(source))
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    throw new Error(`cannot parse ${path}: ${message}`)
  }
}

/**
 * Expand a strategy.matrix the way GitHub does, and return the job count.
 *
 * The previous arithmetic was `combos - exclude.length + include.length`, which
 * is wrong in both directions and was broken with a mutant of each kind:
 *   - an exclude entry matching NO generated combination still subtracted one,
 *     so two real jobs were reported as one;
 *   - an include entry that merely EXTENDS an existing combination with a new
 *     key still added one, so one real job was reported as two.
 *
 * So combinations are materialised, exclusions applied only where they match,
 * and an include entry counted as a new job only when it does not extend an
 * existing combination.
 */
export function matrixJobCount(matrix) {
  if (!matrix) return 1

  // FAIL CLOSED on a matrix this parser cannot evaluate.
  //
  // Round 7, P0: `matrix: ${{ fromJSON('{"shard":[1,2]}') }}` expands to two
  // jobs at run time, but YAML parses it as a STRING, so the old
  // `typeof matrix !== 'object'` branch returned 1 and the exactly-once
  // assertion passed while the repo-scoped reviewer ran twice. The expression is
  // only resolvable by GitHub, so guessing is not available — and returning 1 is
  // the guess that happens to be safe-looking and wrong. Infinity makes any
  // reachable Claude step under it fail the count, which is the correct default
  // for a value that could be anything.
  if (typeof matrix === 'string') {
    return matrix.includes('${{') ? Number.POSITIVE_INFINITY : 1
  }
  if (typeof matrix !== 'object') return 1

  // The same hazard one level down: an axis whose VALUE is an expression.
  for (const [key, value] of Object.entries(matrix)) {
    if (typeof value === 'string' && value.includes('${{')) {
      void key
      return Number.POSITIVE_INFINITY
    }
  }

  const axes = Object.entries(matrix).filter(([k]) => k !== 'include' && k !== 'exclude')
  const include = Array.isArray(matrix.include) ? matrix.include : []
  const exclude = Array.isArray(matrix.exclude) ? matrix.exclude : []

  let combos = axes.length === 0 ? [] : [{}]
  for (const [k, v] of axes) {
    const values = Array.isArray(v) ? v : [v]
    const next = []
    for (const combo of combos) {
      for (const value of values) next.push({ ...combo, [k]: value })
    }
    combos = next
  }

  // GitHub matches exclude/include filters partially: every key the filter names
  // must equal the combination's value for that key.
  const matches = (combo, filter) =>
    Object.entries(filter).every(([k, v]) => String(combo[k]) === String(v))

  const kept = combos.filter((combo) => !exclude.some((e) => matches(combo, e)))

  const axisKeys = new Set(axes.map(([k]) => k))
  let added = 0
  for (const entry of include) {
    if (!entry || typeof entry !== 'object') { added += 1; continue }
    const overlap = Object.fromEntries(
      Object.entries(entry).filter(([k]) => axisKeys.has(k)),
    )
    // An entry that names no axis key, or names one that matches nothing,
    // creates a job. One that matches an existing combination only extends it.
    const extendsExisting =
      Object.keys(overlap).length > 0 && kept.some((combo) => matches(combo, overlap))
    if (!extendsExisting) added += 1
  }

  return Math.max(kept.length + added, 1)
}

function executionCount(job) {
  return matrixJobCount(job?.strategy?.matrix)
}

/**
 * Tokenise a claude_args string the way the pinned action does.
 *
 * The action parses with shell-quote, so single quotes, double quotes and bare
 * words are all valid value forms. The previous regex accepted only
 * double-quoted values, and independent review appended
 * `--allowedTools 'Bash(gh pr comment:*)'` — granted by the action, invisible
 * to the guard.
 */
export function tokenizeArgs(text) {
  const tokens = []
  let current = ''
  let started = false
  let quote = null

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]
    if (quote) {
      if (ch === quote) { quote = null; continue }
      current += ch
      continue
    }
    if (ch === '"' || ch === "'") { quote = ch; started = true; continue }
    if (/\s/.test(ch)) {
      if (started) { tokens.push(current); current = ''; started = false }
      continue
    }
    current += ch
    started = true
  }
  if (started) tokens.push(current)
  return tokens
}

const ALLOWED_TOOLS_FLAGS = new Set(['--allowedTools', '--allowed-tools'])

/**
 * Accumulate EVERY allowed-tools value, in every form the action accepts:
 * both flag spellings, `--flag=value`, and multiple consecutive values after
 * one flag.
 */
export function allowedToolsFrom(claudeArgs) {
  const text = Array.isArray(claudeArgs) ? claudeArgs.join(' ') : String(claudeArgs ?? '')
  const tokens = tokenizeArgs(text)
  const tools = []

  const push = (value) => {
    for (const part of String(value).split(',')) {
      const trimmed = part.trim()
      if (trimmed) tools.push(trimmed)
    }
  }

  // NO `--flag=value` HANDLING, deliberately.
  //
  // Round 7, P0, and this one is my error in the opposite direction: I taught
  // the parser a spelling the production action does not accept, and then wrote
  // a mutation case asserting the spelling works. At the pinned SHA,
  // src/modes/agent/parse-tools.ts strips the leading `--` and compares the
  // WHOLE remaining token against "allowedTools"/"allowed-tools", so
  // `--allowedTools=x` is not a flag at all — it is ignored, no tools are
  // granted, and the inline-comment MCP server never installs. Accepting it here
  // meant the guard would certify a workflow whose reviewer is silently
  // disarmed. A guard must model the parser that actually runs, not a more
  // generous one; being lenient about input is a virtue in a parser and a defect
  // in a checker.
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i]
    if (!ALLOWED_TOOLS_FLAGS.has(token)) continue
    // The action consumes every following value until the next flag.
    for (let j = i + 1; j < tokens.length && !tokens[j].startsWith('--'); j += 1) {
      push(tokens[j])
      i = j
    }
  }
  return tools
}

function isClaudeStep(step) {
  return String(step?.uses ?? '').trim().startsWith(CLAUDE_ACTION)
}

/** Resolve a `uses: ./path` step to its action file and recurse. */
function followLocal(step, multiplier, stack, trail, jobCtx) {
  const uses = String(step?.uses ?? '')
  if (!uses.startsWith('./')) return []
  const dir = join(ROOT, uses.replace(/^\.\//, ''))
  const out = []
  for (const name of ['action.yml', 'action.yaml']) {
    out.push(...collectClaudeSteps(join(dir, name), multiplier, stack, trail, jobCtx))
  }
  return out
}

/**
 * Walk the transitive execution graph and return every reachable Claude step,
 * with how many times it executes, the path that reached it, and the job whose
 * trigger gate and permissions govern it.
 *
 * Cycle prevention uses the CURRENT RECURSION STACK, not a global visited set.
 * Workflow execution is a multiset: independent review moved the reviewer into
 * one local composite and referenced that same composite twice, so GitHub ran
 * two invocations while a global `seen` discarded the second.
 */
function collectClaudeSteps(path, multiplier = 1, stack = [], trail = [], jobCtx = null) {
  const key = resolve(path)
  if (stack.includes(key) || !existsSync(key)) return []
  const nextStack = [...stack, key]

  const doc = parseYaml(key)

  const found = []
  const here = [...trail, key.replace(`${ROOT}/`, '')]

  // Composite action shape — the caller's job context still governs.
  for (const step of doc?.runs?.steps ?? []) {
    if (isClaudeStep(step)) found.push({ step, executions: multiplier, trail: here, jobCtx })
    found.push(...followLocal(step, multiplier, nextStack, here, jobCtx))
  }

  // Workflow shape.
  for (const [jobName, job] of Object.entries(doc?.jobs ?? {})) {
    const runs = multiplier * executionCount(job)
    const ctx = { jobName, job, workflow: doc, workflowPath: here[here.length - 1] }

    const jobUses = String(job?.uses ?? '')
    if (jobUses.startsWith('./')) {
      found.push(...collectClaudeSteps(
        join(ROOT, jobUses.replace(/^\.\//, '')), runs, nextStack, here, ctx))
    }

    for (const step of job?.steps ?? []) {
      if (isClaudeStep(step)) found.push({ step, executions: runs, trail: here, jobCtx: ctx })
      found.push(...followLocal(step, runs, nextStack, here, ctx))
    }
  }

  return found
}

/** Every Claude step reachable from any workflow in the repo. */
function allReachableClaudeSteps() {
  const found = []
  for (const file of readdirSync(WORKFLOWS).filter((f) => /\.ya?ml$/i.test(f))) {
    found.push(...collectClaudeSteps(join(WORKFLOWS, file), 1, [], [], null))
  }
  return found
}

/**
 * Does this `if:` condition actually make a human mention control execution?
 *
 * Round 5 broke the previous version, which asked only whether the condition
 * lexically contained `contains(` and `@claude`. That is satisfied by
 * `if: ${{ contains('@claude', '@claude') }}` — a tautology. A job carrying it
 * runs on every triggering event while reading as mention-gated, and an
 * undeclared-tools step inside it inherits the action's git add/commit/rm and
 * push wrapper. Planted, the readiness gate passed 439/439, exit 0.
 *
 * The property that actually matters is not "the text @claude appears" but
 * "execution depends on attacker-visible-but-human-authored event text". So the
 * FIRST argument of the contains() call must be a `github.event.*` reference —
 * the body or title a person typed — and the second must be the literal
 * '@claude'. Two literals is a tautology; a `github.event.*` needle with a
 * literal haystack is backwards and equally inert.
 */
export function mentionGate(condition) {
  const text = String(condition ?? '').replace(/\$\{\{|\}\}/g, ' ')
  if (!text.trim()) return { gated: false, reason: 'has no `if:` condition at all' }

  // EVERY disjunct must require a mention, not merely some of them.
  //
  // Round 6 broke the previous version, and worse, it broke an assertion I had
  // written on purpose: I claimed a tautology sitting ALONGSIDE a real gate was
  // still gated, "because the real one is what governs". That is backwards.
  // `contains('@claude','@claude') || contains(github.event.review.body,'@claude')`
  // is true unconditionally — the tautology DOMINATES, and the job runs on every
  // triggering event while the guard called it mention-gated. The bypass was
  // encoded as a positive test, which is the most durable way to hide one.
  //
  // So the condition is split at top-level `||` and each branch must
  // independently require the mention. An `&&` inside a branch is fine: every
  // conjunct has to hold, so a mention check anywhere in the branch is required.
  const branches = splitTopLevel(text, '||')

  const ungated = branches.filter((branch) => !requiresMention(branch))
  if (ungated.length > 0) {
    return {
      gated: false,
      reason:
        'has an `if:` branch that does not require a human-authored @claude ' +
        `mention (${ungated[0].trim().slice(0, 80)}) — with \`||\`, one branch that ` +
        'can be true without a mention makes the whole condition unconditional, ' +
        "so a tautology such as contains('@claude', '@claude') reads as a mention " +
        'gate while the job runs on every triggering event',
    }
  }

  return { gated: true, reason: 'every branch requires human-authored mention text' }
}

/** Split on an operator at paren depth 0, so nested calls stay intact. */
function splitTopLevel(text, operator) {
  const parts = []
  let depth = 0
  let current = ''
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]
    if (ch === '(') depth += 1
    if (ch === ')') depth -= 1
    if (depth === 0 && text.startsWith(operator, i)) {
      parts.push(current)
      current = ''
      i += operator.length - 1
      continue
    }
    current += ch
  }
  parts.push(current)
  return parts.filter((p) => p.trim())
}

// Fields a human writes. `github.event.repository.name` and friends are NOT here
// on purpose: they are attacker-influenceable or constant, not authored by the
// person requesting the run.
const HUMAN_TEXT =
  /^github\.event\.(comment\.body|review\.body|issue\.body|issue\.title|pull_request\.body|pull_request\.title)$/

/**
 * Constructs that turn a mention check into something other than "the mention
 * must be present". Round 7 planted every one of these and the guard passed 6/6:
 *
 *   !(contains(...))              — requires the mention to be ABSENT
 *   contains(...) == false        — same, spelled as a comparison
 *   case(contains(...), false, …) — GitHub's boolean-returning form, inverted
 *   ((tautology) || (real))       — redundant parentheses hid the tautology from
 *                                   a top-level `||` split
 *
 * Rather than enumerate inversions — the losing game this session keeps
 * relearning — the branch is rejected unless its mention check appears in a
 * plainly positive position: no negation, no comparison operator, no wrapping
 * function call. Anything cleverer than that is refused rather than analysed.
 */
/**
 * Is this contains() call in a plainly positive position?
 *
 * Only what is IMMEDIATELY adjacent counts. My first attempt scanned a 24-char
 * window, which swallowed the `==` in `github.event_name == 'issue_comment' &&
 * contains(...)` and rejected the real workflow — a guard that fails on correct
 * config gets deleted, so over-rejection is a defect too, not merely caution.
 */
function positivePosition(text, start, end) {
  const before = text.slice(0, start).replace(/\s+$/, '')
  const after = text.slice(end).replace(/^\s+/, '')

  // Checked BEFORE unwrapping, because the call name is what sits adjacent.
  if (/\b(case|fromJSON|not)\s*\($/.test(before)) return false

  // `!(contains(...))` puts the negation one grouping level out, so open parens
  // are stripped before looking for it. Without this the `!` hid behind the `(`
  // and the guard accepted an inverted gate — which is the same class of near
  // miss as the 24-char window that rejected the real workflow: adjacency has to
  // be judged through grouping, not around it.
  const unwrapped = before.replace(/[(\s]+$/, '')

  if (unwrapped.endsWith('!')) return false                 // !contains / !(contains
  if (/(==|!=|<>)$/.test(unwrapped)) return false           // false == contains(...)
  if (/^(==|!=|<>)/.test(after)) return false               // contains(...) == false
  return true
}

function requiresMention(branch, context = branch) {
  // Strip redundant grouping so `((A) || (B))` splits the same as `A || B`.
  let text = branch.trim()
  while (/^\((.*)\)$/s.test(text) && balanced(text.slice(1, -1))) {
    text = text.slice(1, -1).trim()
  }

  // A branch that still contains a top-level `||` after unwrapping is itself a
  // disjunction — recurse, requiring EVERY sub-branch. `context` carries the
  // ENCLOSING text so the event binding is still visible: the real workflow
  // writes `github.event_name == 'issues' && (contains(issue.body) ||
  // contains(issue.title))`, where the binding sits outside the inner `||`.
  const sub = splitTopLevel(text, '||')
  if (sub.length > 1) return sub.every((s) => requiresMention(s, context))

  for (const m of text.matchAll(/contains\s*\(\s*([^,]+?)\s*,\s*([^)]+?)\s*\)/g)) {
    const [whole, haystack, needle] = m
    const subject = haystack.trim()
    const literal = needle.trim().replace(/^['"]|['"]$/g, '')
    if (!HUMAN_TEXT.test(subject) || literal !== '@claude') continue
    if (!positivePosition(text, m.index, m.index + whole.length)) continue
    // The field must belong to the event that actually triggered the run.
    if (!eventBindingHolds(context, subject)) continue
    return true
  }
  return false
}

function balanced(s) {
  let depth = 0
  for (const ch of s) {
    if (ch === '(') depth += 1
    if (ch === ')') depth -= 1
    if (depth < 0) return false
  }
  return depth === 0
}

/**
 * Which event does each mention field belong to?
 *
 * Round 7, P0: HUMAN_TEXT was not tied to the event. claude.yml triggers on
 * `issues: [opened, assigned]`, and the condition accepts an @claude in
 * issue.title/body — text written by whoever OPENED the issue. Assigning that
 * issue later re-triggers the workflow and the stale mention still satisfies the
 * gate, so the run is caused by someone who never asked for it. Reducing the
 * real trigger to assigned-only still passed 6/6, and my own positive assertion
 * blessed issue.title in isolation.
 *
 * A branch is only bound when it pins github.event_name alongside the field, so
 * the text being read is the text the triggering event carried.
 */
const FIELD_EVENTS = {
  'github.event.comment.body': ['issue_comment', 'pull_request_review_comment'],
  'github.event.review.body': ['pull_request_review'],
  'github.event.issue.body': ['issues'],
  'github.event.issue.title': ['issues'],
  'github.event.pull_request.body': ['pull_request', 'pull_request_target'],
  'github.event.pull_request.title': ['pull_request', 'pull_request_target'],
}

function eventBindingHolds(branch, field) {
  const events = FIELD_EVENTS[field] ?? []
  return events.some((e) =>
    new RegExp(`github\\.event_name\\s*==\\s*['"]${e}['"]`).test(branch))
}

/**
 * May this step omit its tool declaration?
 *
 * Only when the job that runs it is genuinely gated on a human typing @claude
 * AND cannot write to the repository. The previous version exempted by
 * FILENAME, and independent review added a second job to that same file with no
 * `if:` condition and `contents: write` — reachable by opening any issue, and
 * inheriting the action's write-capable defaults, while the guard stayed green.
 */
export function defaultToolsExemption(jobCtx) {
  const job = jobCtx?.job
  if (!job) return { exempt: false, reason: 'no containing job could be resolved' }

  const condition = String(job.if ?? '')
  const gate = mentionGate(condition)
  if (!gate.gated) {
    return {
      exempt: false,
      reason: `job "${jobCtx.jobName}" ${gate.reason}, so it is reachable from ` +
        `unattended events`,
    }
  }

  // Unset permissions inherit the workflow default, then the repository default,
  // which may be write. Only an explicit read/none is evidence of anything.
  const permissions = job.permissions ?? jobCtx?.workflow?.permissions
  if (!permissions || typeof permissions !== 'object') {
    return {
      exempt: false,
      reason: `job "${jobCtx.jobName}" declares no explicit permissions, so it ` +
        `inherits the repository default, which may include contents: write`,
    }
  }
  const contents = String(permissions.contents ?? '').trim()
  if (contents !== 'read' && contents !== 'none') {
    return {
      exempt: false,
      reason: `job "${jobCtx.jobName}" grants contents: ${contents || '<unset>'}`,
    }
  }

  return { exempt: true, reason: 'mention-gated and read-only' }
}

test('mentionGate rejects a tautological gate and accepts a real one', () => {
  // Round 5's evasion: two literals. Reads as a mention gate, runs on every event.
  assert.equal(mentionGate("${{ contains('@claude', '@claude') }}").gated, false)
  // Backwards — literal haystack, event needle — is equally inert.
  assert.equal(mentionGate("${{ contains('@claude', github.event.comment.body) }}").gated, false)
  // A field a human does not author is not a mention.
  assert.equal(mentionGate("${{ contains(github.event.repository.name, '@claude') }}").gated, false)
  assert.equal(mentionGate('').gated, false)
  assert.equal(mentionGate("${{ github.actor == 'phill' }}").gated, false)

  // ROUND 7, P0 — these two used to assert `true`, and that was variant (a)
  // again: a bare field with no event binding, blessed as a gate. claude.yml
  // triggers on `issues: [opened, assigned]`, so an @claude written by whoever
  // OPENED an issue still satisfies a title/body check when someone ELSE later
  // assigns it. The run is then caused by a person who never asked for it, using
  // stale text as consent. The field must be pinned to the event that carried it.
  assert.equal(mentionGate("contains(github.event.comment.body, '@claude')").gated, false)
  assert.equal(mentionGate("contains(github.event.issue.title, '@claude')").gated, false)

  // Bound to the wrong event is equally no gate.
  assert.equal(
    mentionGate("github.event_name == 'issues' && contains(github.event.comment.body, '@claude')").gated,
    false,
  )

  // Positive control: bound correctly, it passes — otherwise this check is just
  // a way of failing everything.
  assert.equal(
    mentionGate("github.event_name == 'issue_comment' && contains(github.event.comment.body, '@claude')").gated,
    true,
  )

  // Round 7 inversions: grouping, negation, comparison and case() all defeated
  // the previous version while it passed 6/6.
  assert.equal(
    mentionGate("((contains('@claude','@claude')) || (github.event_name == 'issue_comment' && contains(github.event.comment.body, '@claude')))").gated,
    false,
  )
  assert.equal(
    mentionGate("github.event_name == 'issue_comment' && !(contains(github.event.comment.body, '@claude'))").gated,
    false,
  )
  assert.equal(
    mentionGate("github.event_name == 'issue_comment' && contains(github.event.comment.body, '@claude') == false").gated,
    false,
  )
  assert.equal(
    mentionGate("github.event_name == 'issue_comment' && case(contains(github.event.comment.body, '@claude'), false, true)").gated,
    false,
  )

  // ROUND 6, P0 — and this assertion used to say `true`, with a comment claiming
  // "the real one is what governs". It does not. `A || B` with an always-true A
  // is true unconditionally; the tautology DOMINATES and the job runs on every
  // triggering event. Encoding the bypass as a positive assertion is the most
  // durable way to hide one, because every later reader takes it as settled.
  assert.equal(
    mentionGate("contains('@claude','@claude') || contains(github.event.review.body, '@claude')").gated,
    false,
  )
  // Any ungated branch does it, not just a tautology.
  assert.equal(
    mentionGate("github.actor == 'dependabot[bot]' || contains(github.event.comment.body, '@claude')").gated,
    false,
  )
  // A negated mention check requires the mention to be ABSENT, so it gates nothing.
  assert.equal(mentionGate("!contains(github.event.comment.body, '@claude')").gated, false)

  // Positive control: the real workflow's shape is a chain of disjuncts where
  // EVERY branch carries its own mention check, and it must still pass.
  assert.equal(
    mentionGate(
      "(github.event_name == 'issue_comment' && contains(github.event.comment.body, '@claude')) ||\n" +
      "(github.event_name == 'pull_request_review' && contains(github.event.review.body, '@claude')) ||\n" +
      "(github.event_name == 'issues' && (contains(github.event.issue.body, '@claude') || contains(github.event.issue.title, '@claude')))",
    ).gated,
    true,
  )
})

test('every workflow file is readable by the Node YAML walker', () => {
  const files = readdirSync(WORKFLOWS).filter((f) => /\.ya?ml$/i.test(f))
  assert.ok(files.length > 0, 'no workflow files found')
  for (const file of files) {
    const doc = parseYaml(join(WORKFLOWS, file))
    assert.equal(
      doc !== null && typeof doc === 'object' && !Array.isArray(doc),
      true,
      `${file} did not parse as a mapping — the walker would miss any Claude step in it`,
    )
  }
})

test('the graph walker finds the review invocation (positive control)', () => {
  const steps = collectClaudeSteps(join(WORKFLOWS, REVIEW_WORKFLOW))
  assert.ok(
    steps.length > 0,
    'walker found no Claude step — every assertion below would pass vacuously',
  )
})

test('the review workflow executes the Claude action exactly once', () => {
  const steps = collectClaudeSteps(join(WORKFLOWS, REVIEW_WORKFLOW))
  const total = steps.reduce((n, s) => n + s.executions, 0)
  assert.equal(
    total, 1,
    `expected one effective Claude invocation, found ${total} — matrix expansion ` +
      `and composites are counted: ${steps.map((s) => s.trail.join(' -> ')).join(', ')}`,
  )
})

test('every reachable Claude step is pinned to a commit SHA', () => {
  const steps = allReachableClaudeSteps()
  assert.ok(steps.length > 0, 'no Claude steps found anywhere')
  for (const { step, trail } of steps) {
    assert.match(
      String(step.uses).trim(), /@[a-f0-9]{40}$/,
      `unpinned Claude action via ${trail.join(' -> ')}: ${step.uses}`,
    )
  }
})

test('no reachable Claude step enables track_progress', () => {
  for (const { step, trail } of allReachableClaudeSteps()) {
    const value = (step.with ?? {}).track_progress
    const enabled = value !== undefined && value !== null &&
      String(value).trim().toLowerCase() !== 'false'
    assert.equal(
      enabled, false,
      `track_progress forces tag mode at the pinned SHA, granting edit/commit/push ` +
        `against the reviewed branch. Reached via ${trail.join(' -> ')}, ` +
        `value ${JSON.stringify(value)}`,
    )
  }
})

test('every reachable Claude step grants exactly the permitted tools', () => {
  for (const { step, trail, jobCtx } of allReachableClaudeSteps()) {
    const granted = allowedToolsFrom((step.with ?? {}).claude_args)

    // A step declaring NO tools does not inherit something harmless. At the
    // pinned SHA, create-prompt/index.ts starts from
    // BASE_ALLOWED_TOOLS = ["Glob","Grep","LS","Read"] and then pushes
    // "Bash(git add:*)", "Bash(git commit:*)", "Bash(git rm:*)" and the push
    // wrapper. So an undeclared step inherits WRITE capability.
    if (granted.length === 0) {
      const { exempt, reason } = defaultToolsExemption(jobCtx)
      assert.ok(
        exempt,
        `reachable via ${trail.join(' -> ')}: this step declares no claude_args ` +
          `tools, so at the pinned SHA it inherits git add/commit/rm and the push ` +
          `wrapper. It is not exempt because ${reason}.`,
      )
      continue
    }

    const unexpected = granted.filter((t) => !REQUIRED_TOOLS.includes(t))
    const missing = REQUIRED_TOOLS.filter((t) => !granted.includes(t))

    assert.deepEqual(
      unexpected, [],
      `reachable via ${trail.join(' -> ')}: this job reads attacker-controlled diff ` +
        `text while holding a repo-scoped token, so any tool beyond the permitted set ` +
        `is a write primitive an injection can reach:\n${unexpected.join('\n')}`,
    )
    assert.deepEqual(
      missing, [],
      `reachable via ${trail.join(' -> ')}: the reviewer cannot fulfil its reporting ` +
        `contract without:\n${missing.join('\n')}`,
    )
  }
})

/**
 * Does every branch of the mention gate refuse a bot-sent event?
 *
 * UNI-4174: on 19/12/2026 CodeRabbit quoted "@claude" from the diff of PR 1518 in
 * its review and review comments. Each of those events satisfied the mention
 * gate, the job started, and claude-code-action refused the bot actor
 * ("Workflow initiated by non-human actor: coderabbitai (type: Bot)"), so three
 * red `claude` checks sat on the PR head. A bot quoting text is not a person
 * asking for Claude; the job must be skipped, not run and fail.
 *
 * The refusal has to sit in EVERY top-level branch, for the same reason the
 * mention must: with `||`, one branch without it lets a bot through.
 */
const BOT_REFUSAL = /^github\.event\.sender\.type\s*!=\s*'Bot'$/

export function botRefusedInEveryBranch(condition) {
  const branches = splitTopLevel(String(condition ?? ''), '||')
  if (branches.length === 0) return false
  return branches.every((branch) => {
    let text = branch.trim()
    while (/^\((.*)\)$/s.test(text) && balanced(text.slice(1, -1))) {
      text = text.slice(1, -1).trim()
    }
    return splitTopLevel(text, '&&').some((c) => BOT_REFUSAL.test(c.trim()))
  })
}

test('bot refusal: the claude.yml mention job skips events sent by a bot', () => {
  // Negative control: the condition as it stood when CodeRabbit turned PR 1518 red.
  assert.equal(
    botRefusedInEveryBranch(
      "(github.event_name == 'issue_comment' && contains(github.event.comment.body, '@claude')) ||\n" +
      "(github.event_name == 'pull_request_review' && contains(github.event.review.body, '@claude'))",
    ),
    false,
  )
  // One branch without the refusal is still a way in.
  assert.equal(
    botRefusedInEveryBranch(
      "(github.event_name == 'issue_comment' && github.event.sender.type != 'Bot' && contains(github.event.comment.body, '@claude')) ||\n" +
      "(github.event_name == 'pull_request_review' && contains(github.event.review.body, '@claude'))",
    ),
    false,
  )
  // A refusal hidden inside an inner `||` does not hold.
  assert.equal(
    botRefusedInEveryBranch(
      "(github.event_name == 'issue_comment' && (github.event.sender.type != 'Bot' || true) && contains(github.event.comment.body, '@claude'))",
    ),
    false,
  )
  // Positive control.
  assert.equal(
    botRefusedInEveryBranch(
      "(github.event_name == 'issue_comment' && github.event.sender.type != 'Bot' && contains(github.event.comment.body, '@claude'))",
    ),
    true,
  )

  const doc = parseYaml(join(WORKFLOWS, 'claude.yml'))
  const condition = doc?.jobs?.claude?.if
  assert.ok(condition, 'claude.yml has no jobs.claude.if condition')
  assert.equal(
    botRefusedInEveryBranch(condition),
    true,
    "every branch of jobs.claude.if in claude.yml must include github.event.sender.type != 'Bot'",
  )
  // The refusal must not cost the mention gate.
  assert.equal(mentionGate(condition).gated, true, mentionGate(condition).reason)
})
