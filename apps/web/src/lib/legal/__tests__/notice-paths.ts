// Test support for the collection notice checks (UNI-3179). Not a test file itself: no *.test.* suffix.
//
// A notice key names a send path, not a page. These tables say which path each key stands for, which provider that
// path emails through (null: no email), and which key each renderer file must show. collection-notice.test.ts checks
// the tables against the code that sends; collection-notice-submit.test.tsx submits every renderer and checks where
// its details actually go.

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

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

/** Every source file under src (tests excluded) that imports the CollectionNotice component, by any import path. */
export function noticeImporters(dir = SRC): string[] {
  const found: string[] = []
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) {
      if (name !== '__tests__' && name !== 'node_modules') found.push(...noticeImporters(full))
    } else if (/\.(t|j)sx?$/.test(name) && !/\.test\.|\.spec\./.test(name)) {
      const rel = full.slice(SRC.length + 1)
      if (rel === 'components/public/collection-notice.tsx') continue
      if (/from\s*['"][^'"]*public\/collection-notice['"]|import\(\s*['"][^'"]*public\/collection-notice['"]/.test(code(rel)))
        found.push(rel)
    }
  }
  return found.sort()
}

/** The integration module a file takes its sendEmail from, or null when it imports none. Refuses an ambiguous file. */
export function sendEmailProvider(path: string): string | null {
  const imports = [...code(path).matchAll(/import\s*\{([^}]*)\}\s*from\s*['"]@\/lib\/integrations\/(\w+)['"]/g)]
    .filter((m) => /(^|[\s,])sendEmail(\s*(,|$)|\s+as\s)/.test(m[1]))
    .map((m) => m[2])
  if (imports.length > 1) throw new Error(`${path} imports sendEmail from ${imports.join(' and ')}`)
  return imports[0] ?? null
}
