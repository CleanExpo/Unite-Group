// Test support for the collection notice checks (UNI-3179). Not a test file itself: no *.test.* suffix.
//
// A notice key names a send path, not a page. These tables say which path each key stands for, which provider that
// path emails through (null: no email), and which key each renderer file must show. collection-notice.test.ts checks
// the tables against the code that sends; collection-notice-submit.test.tsx submits every renderer and checks where
// its details actually go.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, posix } from 'node:path'

import ts from 'typescript'

import type { CollectionNoticeForm } from '../collection-notice'

export const SRC = join(__dirname, '..', '..', '..')

export type SendPath = 'leads' | 'leads-website-intake' | 'card-page-action' | 'cards-intake'

export const KEY_PATH: Record<CollectionNoticeForm, SendPath> = {
  grow: 'leads',
  home: 'leads',
  'website-intake': 'leads-website-intake',
  'card-enquiry': 'leads',
  'card-profile-enquiry': 'card-page-action',
  'card-intake': 'cards-intake',
}

export const PATH_PROVIDER: Record<SendPath, 'SendGrid' | 'Mailtrap' | null> = {
  leads: 'SendGrid',
  // app/api/leads/route.ts: the website intake branch only calls saveNotification (UNI-3172).
  'leads-website-intake': null,
  'card-page-action': 'Mailtrap',
  'cards-intake': 'Mailtrap',
}

/**
 * Every file that renders a collection notice, and the key it must show. The key carries the purpose too, so two forms
 * on the same send path still need the right key (the audit purpose belongs to /grow only).
 */
export const EXPECTED_KEY: Record<string, CollectionNoticeForm> = {
  'app/grow/lead-form.tsx': 'grow',
  'components/public/contact-form.tsx': 'home',
  'app/bots/lead-demo.tsx': 'home',
  'app/video/ten-clips/ten-clips-form.tsx': 'home',
  'app/get-a-website/intake-form.tsx': 'website-intake',
  'app/cards/order/enquiry-form.tsx': 'card-enquiry',
  'app/cards/thanks/intake-form.tsx': 'card-intake',
  'app/c/[slug]/enquiry-form.tsx': 'card-profile-enquiry',
}

/** Source text with block and line comments removed, so a commented-out import or call never counts. */
export function code(path: string): string {
  return readFileSync(join(SRC, path), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1')
}

export const NOTICE_COMPONENT = 'components/public/collection-notice.tsx'

/**
 * The path aliases this app resolves (tsconfig.json compilerOptions.paths), read from the file rather than copied,
 * most specific first. Each entry maps an alias prefix such as '@/public/' to a src-relative folder.
 */
function aliases(): Array<[string, string]> {
  // TypeScript's own reader: tsconfig.json allows comments and trailing commas, and "@/*" is not a comment.
  const { config, error } = ts.readConfigFile(join(SRC, '..', 'tsconfig.json'), ts.sys.readFile)
  if (error) throw new Error(`tsconfig.json: ${ts.flattenDiagnosticMessageText(error.messageText, ' ')}`)
  const paths = (config as { compilerOptions: { paths: Record<string, string[]> } }).compilerOptions.paths
  return Object.entries(paths)
    .flatMap(([alias, targets]) =>
      targets.map((t): [string, string] => [alias.replace(/\*$/, ''), posix.normalize(t.replace(/\*$/, '')).replace(/^src\/?/, '')]),
    )
    .sort((a, b) => b[0].length - a[0].length)
}

const EXTENSIONS = ['.tsx', '.ts', '.jsx', '.js', '.mjs', '.cjs']

/** The src-relative file a module specifier in `fromRel` resolves to, or null for a package or an unresolvable path. */
export function resolveSpecifier(fromRel: string, spec: string): string | null {
  const bases: string[] = []
  if (spec.startsWith('.')) bases.push(posix.join(posix.dirname(fromRel), spec))
  else for (const [alias, folder] of aliases()) if (spec.startsWith(alias)) bases.push(posix.join(folder, spec.slice(alias.length)))
  for (const base of bases)
    for (const candidate of [base, ...EXTENSIONS.map((e) => base + e), ...EXTENSIONS.map((e) => posix.join(base, 'index' + e))]) {
      const full = join(SRC, candidate)
      if (existsSync(full) && statSync(full).isFile()) return posix.normalize(candidate)
    }
  return null
}

/** Every module specifier a file names: static imports and re-exports, side-effect imports, import() and require(). */
export function specifiers(rel: string): string[] {
  return [...code(rel).matchAll(/(?:\bfrom|\bimport|\brequire)\s*\(?\s*(['"`])([^'"`]+)\1/g)].map((m) => m[2])
}

/**
 * Every source file under src (tests excluded) that names the CollectionNotice module, however the specifier is
 * written: relative, through any tsconfig alias, or re-exported. A re-exporting file is found too, and since it is not
 * a form it fails the expected-key table, so a form cannot reach the notice through a barrel unseen.
 */
export function noticeImporters(dir = SRC): string[] {
  const found: string[] = []
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) {
      if (name !== '__tests__' && name !== 'node_modules') found.push(...noticeImporters(full))
    } else if (/\.(m|c)?(t|j)sx?$/.test(name) && !/\.test\.|\.spec\./.test(name)) {
      const rel = full.slice(SRC.length + 1).split('\\').join('/')
      if (rel === NOTICE_COMPONENT) continue
      if (specifiers(rel).some((spec) => resolveSpecifier(rel, spec) === NOTICE_COMPONENT)) found.push(rel)
    }
  }
  return found.sort()
}
