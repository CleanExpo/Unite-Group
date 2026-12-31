// Walks the whole buyer journey in a real browser against scripts/card-journey/stack.sh, touching nothing by hand between steps:
//   buy a card -> pay -> send the details -> the founder signs in, finds the client in the CRM and opens the draft card.
//   node scripts/card-journey/journey.mjs            signs its own payment event (proves our side only, NOT a payment)
//   node scripts/card-journey/journey.mjs --stripe   pays on Stripe's own checkout page with its test card
// Pictures and result.json land in $OUT (default: the stack's run directory).
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { chromium, expect } from '@playwright/test'
import Stripe from 'stripe'

const RUN = process.env.CARD_JOURNEY_DIR ?? join(process.env.TMPDIR ?? tmpdir(), 'card-journey')
const env = Object.fromEntries(readFileSync(join(RUN, 'journey.env'), 'utf8').trim().split('\n').map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]))
const OUT = process.env.OUT ?? join(RUN, 'proof')
const REAL = process.argv.includes('--stripe')
const PUBLIC = 'https://unite-group.in' // where Stripe sends the buyer back; answered by the local copy instead
const stack = (what) => execFileSync('bash', [fileURLToPath(new URL('stack.sh', import.meta.url)), what], { stdio: 'pipe' })
mkdirSync(OUT, { recursive: true })

const tag = randomBytes(3).toString('hex')
const buyer = { name: `Tessa Buyer ${tag}`, business: `Sample Joinery ${tag}`, email: `tessa.${tag}@example.com`, phone: '0491 570 006' }
const steps = []
const step = (what) => { steps.push(what); console.log(`ok  ${what}`) }

const db = async (path, init = {}) => {
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, { ...init, headers: { apikey: env.SERVICE_KEY, Authorization: `Bearer ${env.SERVICE_KEY}`, 'Content-Type': 'application/json' } })
  if (!r.ok) throw new Error(`${path}: ${r.status} ${await r.text()}`)
  return r.status === 204 ? null : r.json()
}
const signedPayment = async (id, email) => {
  const now = Math.floor(Date.now() / 1000)
  const payload = JSON.stringify({
    id: `evt_${id}`, object: 'event', type: 'checkout.session.completed', api_version: '2025-01-01', created: now, livemode: false,
    data: { object: { id, object: 'checkout.session', payment_status: 'paid', amount_total: 24900, currency: 'aud', livemode: false, metadata: { card_tier: 'ready' }, customer_details: { email, name: 'CARD HOLDER' } } },
  })
  const signature = Stripe.webhooks.generateTestHeaderString({ payload, secret: env.WEBHOOK_SECRET })
  return fetch(`${env.APP}/api/webhooks/stripe-cards`, { method: 'POST', headers: { 'stripe-signature': signature, 'content-type': 'application/json' }, body: payload })
}
const counts = async () => { const n = async (t, c) => (await db(`${t}?select=${c}`)).length; return [await n('contacts', 'id'), await n('card_profiles', 'card_slug'), await n('card_owners', 'card_slug')] }
const sendDetails = async (page, who) => {
  await page.waitForFunction(() => { const f = document.querySelector('form'); return !!f && Object.keys(f).some((k) => k.startsWith('__reactProps')) })
  await page.getByLabel('Your name').fill(who.name)
  await page.getByLabel('Business name').fill(who.business)
  await page.getByLabel('Email (the one you paid with)').fill(who.email)
  await page.getByLabel('Which film did you choose?').selectOption({ index: 1 })
  await page.getByLabel('Contact details to show at the end of the film').fill(`${who.name}, Director, ${who.email}`)
  await page.getByLabel('Phone number for your card (optional)').fill(who.phone)
  const answer = page.waitForResponse((r) => r.url().endsWith('/api/cards/intake'))
  await page.locator('form button[type=submit]').click()
  const res = await answer
  return { status: res.status(), received: (await res.json()).received === true }
}

const problems = []
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined })
const shot = (page, name) => page.screenshot({ path: join(OUT, `${name}.png`), fullPage: true })
try {
  // the buyer, on a phone
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-AU' })
  await phone.route(`${PUBLIC}/**`, (r) => r.fulfill({ status: 302, headers: { location: r.request().url().replace(PUBLIC, env.APP) } }))
  const page = await phone.newPage()
  await page.goto(`${env.APP}/cards/order`)
  const buy = page.locator('a[href*="/api/cards/checkout?tier=ready"]').first()
  await expect(buy).toBeVisible()
  await shot(page, '1-order-page')
  step('the order page offers the ready-made card')

  if (REAL) {
    await buy.click()
    await page.waitForURL(/checkout\.stripe\.com/, { timeout: 45_000 })
    await expect(page.getByText('A$249.00').or(page.getByText('$249.00')).first()).toBeVisible({ timeout: 45_000 })
    // Stripe draws the whole form inside one frame of its own
    await expect.poll(async () => { for (const x of page.frames()) if (await x.locator('#payment-numberInput').count().catch(() => 0)) return true; return false }, { timeout: 45_000 }).toBe(true)
    let form; for (const x of page.frames()) if (await x.locator('#payment-numberInput').count().catch(() => 0)) form = x
    await form.locator('#linkAuthentication-emailInput').fill(buyer.email)
    await form.locator('#payment-numberInput').fill('4242424242424242')
    await form.locator('#payment-expiryInput').fill('12 / 34')
    await form.locator('#payment-cvcInput').fill('123')
    await form.locator('#payment-nameInput').fill('CARD HOLDER')
    await form.locator('#payment-countryInput').selectOption('AU')
    const save = form.locator('#payment-linkOptInInput'); if (await save.isChecked().catch(() => false)) await save.press('Space')
    await shot(page, '2-stripe-checkout')
    await form.locator('[data-testid="payment-form-submit-button"]').click()
    await page.waitForURL(/\/cards\/thanks\?session_id=/, { timeout: 90_000 })
    step('Stripe took the test card and sent the buyer back')
  } else {
    const id = `cs_test_${randomBytes(12).toString('hex')}`
    expect((await signedPayment(id, buyer.email)).status).toBe(200)
    await page.goto(`${env.APP}/cards/thanks?session_id=${id}`)
    step('a self-signed payment event was accepted (not a real payment)')
  }
  const session = new URL(page.url()).searchParams.get('session_id')
  await expect.poll(async () => (await db(`card_orders?stripe_session_id=eq.${session}&select=id`)).length, { timeout: 60_000 }).toBe(1)
  step('the paid order was recorded')
  await shot(page, '3-details-form')
  // 202, not 200: the details are stored, but this copy is not allowed to send the founder's alert email
  expect(await sendDetails(page, buyer)).toEqual({ status: 202, received: true })
  await shot(page, '4-details-sent')
  step('the buyer sent their details')

  // the founder, on a computer. Only screens from here: nothing is run, fixed or refreshed by hand.
  const desk = await browser.newContext({ viewport: { width: 1360, height: 900 }, locale: 'en-AU' })
  const f = await desk.newPage()
  f.on('console', (m) => { if (m.type() === 'error') problems.push(m.text().slice(0, 200)) })
  await f.goto(`${env.APP}/auth/login`)
  await f.getByRole('button', { name: 'Use email instead' }).click()
  await f.locator('#login-email').fill(env.FOUNDER_EMAIL)
  await f.locator('#login-password').fill(env.FOUNDER_PASSWORD)
  await f.getByRole('button', { name: 'Sign in', exact: true }).click()
  await f.waitForURL(/\/founder/, { timeout: 20_000 })
  await f.goto(`${env.APP}/founder/contacts`)
  await expect(f.getByText(buyer.name).first()).toBeVisible({ timeout: 30_000 })
  await shot(f, '5-crm-contacts')
  step('the buyer is in the CRM')
  await f.goto(`${env.APP}/founder/card-orders`)
  const order = f.locator('[data-card-order]', { hasText: buyer.name })
  await expect(order).toHaveAttribute('data-state', 'draft_ready')
  await shot(f, '6-card-orders')
  await order.getByRole('link', { name: 'Contact' }).click()
  await expect(f.getByText(buyer.email).first()).toBeVisible({ timeout: 30_000 })
  await shot(f, '7-crm-client')
  await f.getByRole('link', { name: 'Open card' }).click()
  await f.waitForURL(/\/founder\/card-orders\/[a-z0-9-]+$/, { timeout: 20_000 })
  const draft = f.locator('[data-card-draft]') // the client page also has the buyer's name as a heading, so look inside the card
  await expect(draft.getByRole('heading', { name: buyer.name })).toBeVisible({ timeout: 20_000 })
  await expect(draft.getByRole('link', { name: 'Call' })).toHaveAttribute('href', `tel:${buyer.phone.replace(/ /g, '')}`)
  await shot(f, '8-draft-card')
  const slug = f.url().split('/').pop()
  step('the founder opened the draft card from the client page')

  expect((await page.goto(`${env.APP}/c/${slug}`)).status()).toBe(404)
  step('the draft is not public')

  // the ways it goes wrong in real life
  expect(await fetch(`${env.APP}/api/cards/intake`, { method: 'POST', headers: { 'content-type': 'application/json', origin: env.APP }, body: '{}' }).then((r) => r.status)).toBe(400)
  if (!REAL) {
    expect((await signedPayment(session, buyer.email)).status).toBe(200)
    step('the same payment event delivered twice was accepted once')
  }
  await page.goto(`${env.APP}/cards/thanks?session_id=${session}`)
  const before = await counts()
  const intake = async () => (await db(`card_orders?stripe_session_id=eq.${session}&select=card_order_intakes(*)`))[0].card_order_intakes
  const intakeBefore = await intake()
  expect(await sendDetails(page, { ...buyer, business: 'Somebody Else Pty Ltd' })).toEqual({ status: 409, received: false })
  expect(await intake()).toEqual(intakeBefore) // every stored field, so a changed resend cannot slip through
  const orders = await db(`card_orders?stripe_session_id=eq.${session}&select=id,contact_id,card_slug,livemode,card_order_intakes(name,business,email)`)
  const contacts = await db(`contacts?email=eq.${encodeURIComponent(buyer.email)}&select=id,status,source,phone`)
  const drafts = await db(`card_profiles?email=eq.${encodeURIComponent(buyer.email)}&select=card_slug,published_at`)
  expect(await counts()).toEqual(before)
  expect(orders).toHaveLength(1); expect(contacts).toHaveLength(1); expect(drafts).toEqual([{ card_slug: slug, published_at: null }])
  expect(orders[0]).toMatchObject({ contact_id: contacts[0].id, card_slug: slug, livemode: false })
  expect([orders[0].card_order_intakes].flat()).toEqual([{ name: buyer.name, business: buyer.business, email: buyer.email }])
  expect(contacts[0]).toMatchObject({ status: 'client', source: 'card_order_test', phone: buyer.phone })
  step('sending the details twice made no second client and no second card')

  // the database cannot build the next buyer's card: their details must be kept, and the scheduled repair must finish the job
  const late = { ...buyer, name: `Remy Buyer ${tag}`, email: `remy.${tag}@example.com` }
  const lateSession = `cs_test_late${tag}`
  const lateOrder = async () => (await db(`card_orders?stripe_session_id=eq.${lateSession}&select=contact_id,card_slug,card_order_intakes(name)`))[0]
  stack('break')
  try {
    expect((await signedPayment(lateSession, late.email)).status).toBe(200)
    await page.goto(`${env.APP}/cards/thanks?session_id=${lateSession}`)
    expect(await sendDetails(page, late)).toEqual({ status: 202, received: true })
    const waiting = await lateOrder()
    expect(waiting.card_slug).toBeNull(); expect([waiting.card_order_intakes].flat()).toEqual([{ name: late.name }])
  } finally { stack('mend') }
  const cron = await fetch(`${env.APP}/api/cron/card-builds`, { headers: { authorization: `Bearer ${env.CRON_SECRET}` } })
  expect(cron.status).toBe(200)
  const repaired = await lateOrder()
  expect(repaired.card_slug).toBeTruthy(); expect(repaired.contact_id).toBeTruthy()
  step('a build that failed was finished by the scheduled repair, with nothing lost')

  writeFileSync(join(OUT, 'result.json'), JSON.stringify({ at: new Date().toISOString(), payment: REAL ? 'stripe test mode' : 'self-signed, not a payment', session, buyer, order: orders[0], contact: contacts[0], draft: drafts[0], steps }, null, 2))
  console.log(`PASS (${REAL ? 'Stripe test payment' : 'self-signed event, NOT proof of payment'}) pictures in ${OUT}`)
} catch (err) {
  for (const [i, c] of browser.contexts().entries()) for (const p of c.pages()) await p.screenshot({ path: join(OUT, `failed-${i}.png`) }).catch(() => {})
  console.error(`FAIL after: ${steps.at(-1) ?? 'nothing'}\n${err instanceof Error ? err.message : err}\n${problems.slice(-5).join('\n')}`)
  process.exitCode = 1
} finally {
  await browser.close()
}
