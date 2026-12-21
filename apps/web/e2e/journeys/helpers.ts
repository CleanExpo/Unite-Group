import { randomUUID } from 'node:crypto'
import path from 'node:path'

import { expect, test as base, type APIRequestContext, type Page, type Response } from '@playwright/test'

export const STORE = 'http://127.0.0.1:54397'
export const FOUNDER_ID = '00000000-0000-0000-0000-000000000000'

/** Words a customer must never be shown: server field names, codes and log lines. */
export const SERVER_WORDS = /[a-z]_[a-z]|failed to|internal server|undefined|null|exception|\b[45]\d\d\b/i

export type Row = Record<string, unknown>

export class Store {
  constructor(private readonly request: APIRequestContext) {}
  async rows(table: string, match: (row: Row) => boolean): Promise<Row[]> {
    const res = await this.request.get(`${STORE}/__rows?table=${table}`)
    expect(res.ok()).toBeTruthy()
    return ((await res.json()) as Row[]).filter(match)
  }
  private async post(path: string, data: unknown) {
    expect((await this.request.post(`${STORE}${path}`, { data })).ok()).toBeTruthy()
  }
  seed(table: string, row: Row) { return this.post('/__seed', { table, row }) }
  /** Every request carrying this marker fails with 503 until heal() is called with the same marker. */
  fail(marker: string) { return this.post('/__fail', { match: marker }) }
  heal(marker: string) { return this.post('/__heal', { match: marker }) }
}

/** A documentation-range address for each test, so the per-address rate limits never decide a result. */
function testAddress(): string {
  const n = () => 1 + Math.floor(Math.random() * 254)
  return `2001:db8:${n().toString(16)}:${n().toString(16)}:${n().toString(16)}::${n().toString(16)}`
}

export const test = base.extend<{ store: Store; unique: string }>({
  unique: async ({}, use) => { await use(randomUUID().slice(0, 8)) },
  store: async ({ request }, use) => { await use(new Store(request)) },
  context: async ({ context }, use) => {
    await context.setExtraHTTPHeaders({ 'x-forwarded-for': testAddress() })
    // Only this machine may be reached from the browser: no Stripe, analytics, email or real Supabase.
    await context.route(/^https?:\/\/(?!localhost:|127\.0\.0\.1:)/, (route) => route.abort())
    await use(context)
  },
})

export { expect }

/** React has attached to the form; before that a click is a plain browser submit. */
export async function formReady(page: Page, selector = 'main form') {
  await page.waitForFunction((sel) => {
    const form = document.querySelector(sel)
    return Boolean(form && Object.keys(form).some((k) => k.startsWith('__reactProps')))
  }, selector)
}

/** The API reply to the next submit. */
export function replyFrom(page: Page, apiPath: string): Promise<Response> {
  return page.waitForResponse((r) => new URL(r.url()).pathname === apiPath && r.request().method() === 'POST')
}

/** Counts posts to an API, to prove a refused form sent nothing and one click sent one. */
export function countPosts(page: Page, apiPath: string): () => number {
  let n = 0
  page.on('request', (r) => { if (new URL(r.url()).pathname === apiPath && r.method() === 'POST') n += 1 })
  return () => n
}

export async function noSidewaysScroll(page: Page) {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(extra, 'page scrolls sideways').toBeLessThanOrEqual(0)
}

/** Saves the matrix cell's screenshot when AUDIT_EVIDENCE_DIR is set. */
export async function evidence(page: Page, cell: string) {
  const dir = process.env.AUDIT_EVIDENCE_DIR
  if (dir) await page.screenshot({ path: path.join(dir, `${cell}.jpg`), type: 'jpeg', quality: 60 })
}
