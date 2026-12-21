// UNI-4176. A success status is not a receipt: a signed-out redirect, a proxy page or a cut-off reply is also "ok".
// So a public page may not decide from `.ok` that something was sent. Each public API has one receipt check instead.
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const SRC = path.resolve(__dirname, '..')
const PUBLIC_ROOTS = ['app', 'components/public']
/** Behind a sign-in. The portal's own forms are UNI-4191's follow-up. */
const SIGNED_IN = /^app\/\((founder|portal)\)\//

/** Uses of `.ok` that do not claim anything was saved. Add one only with the reason. */
const ALLOWED = new Map([
  ['app/bots/lead-demo.tsx', 'also needs the reply text it is about to show'],
  ['app/c/[slug]/enquiry-form.tsx', 'a typed server action result, whose ok branch carries the stored reference'],
  ['app/cards/manage/manage-view.tsx', 'only decides whether to offer Try again'],
  ['app/cards/thanks/intake-form.tsx', 'only picks the wording of an error; intake-retry.test.tsx covers the receipt'],
])

const files = PUBLIC_ROOTS.flatMap((root) =>
  readdirSync(path.join(SRC, root), { recursive: true, encoding: 'utf8' }).map((f) => `${root}/${f}`),
).filter((f) => f.endsWith('.tsx') && !/__tests__|\.test\./.test(f) && !SIGNED_IN.test(f))
const read = (f: string) => readFileSync(path.join(SRC, f), 'utf8')
const readsOk = files.filter((f) => /\b(res|response|r|reply)\.ok\b/.test(read(f)))

describe('public pages do not read a success status as a receipt', () => {
  it('looks at the public pages', () => {
    expect(files).toContain('app/cards/thanks/intake-form.tsx')
    expect(files).toContain('components/public/contact-form.tsx')
  })
  it('has no use of .ok beyond the named ones, and no stale name', () => {
    expect(readsOk.sort()).toEqual([...ALLOWED.keys()].sort())
  })
})

describe('a sent or refused form shows its answer on screen', () => {
  // The manage page scrolls its own message, with its own tests.
  const forms = files.filter((f) => /<form\b/.test(read(f)) && /role="(status|alert)"/.test(read(f)) && !f.startsWith('app/cards/manage/'))
  it('looks at the public forms', () => expect(forms.length).toBeGreaterThanOrEqual(8))
  it.each(forms)('%s', (f) => {
    const messages = read(f).match(/<\w+[^<>]*role="(?:status|alert)"[^<>]*>(?!Sending)/g) ?? []
    expect(messages.filter((tag) => !tag.includes('ref={reveal}'))).toEqual([])
  })
})
