// J1 website enquiry, J2 the other public enquiry forms, J3 an enquiry on an owner's card (UNI-4175).
import { countPosts, evidence, expect, formReady, noSidewaysScroll, replyFrom, SERVER_WORDS, test } from './helpers'
import type { Page } from '@playwright/test'

async function fillWebsiteIntake(page: Page, email: string) {
  await page.getByLabel('Your name').fill("Sam O'Brien")
  await page.getByLabel('Business name').fill('Corner Café')
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('What do you sell or offer?').fill('Coffee and lunches')
  await page.getByLabel('What should the new website do for you?').fill('More bookings')
  for (const label of ['Do you have photos of your business?', 'Your budget', 'When do you want it live?', 'Would you like a call with us?']) {
    await page.getByLabel(label).selectOption({ index: 1 })
  }
  await page.getByLabel(/may contact me about my website/).check()
}

test('J1 visitor happy: a website enquiry is stored once and thanked', async ({ page, store, unique }, info) => {
  const email = `j1-${unique}@example.test`
  await page.goto('/get-a-website')
  await formReady(page)
  const posts = countPosts(page, '/api/leads')
  await fillWebsiteIntake(page, email)
  await noSidewaysScroll(page)
  await page.getByRole('button', { name: 'Send my answers' }).dblclick()
  await expect(page).toHaveURL(/\/get-a-website\/thanks$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('We have your answers.')
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('We have your answers.')
  expect(posts()).toBe(1)
  const rows = await store.rows('crm_leads', (r) => r.email === email)
  expect(rows).toHaveLength(1)
  expect(rows[0]).toMatchObject({ first_name: "Sam O'Brien", company: 'Corner Café', source: 'website_intake', marketing_consent: false })
  expect(rows[0].additional_data).toMatchObject({ contact_consent: true, intake: { services: 'Coffee and lunches', goals: 'More bookings' } })
  await evidence(page, `J1-visitor-${info.project.name}-happy`)
})

test('J1 visitor invalid: bad answers are refused in plain words and nothing is stored', async ({ page, store, unique }, info) => {
  await page.goto('/get-a-website')
  await formReady(page)
  const posts = countPosts(page, '/api/leads')
  const send = page.getByRole('button', { name: 'Send my answers' })
  await send.click()
  expect(await page.getByLabel('Your name').evaluate((e: HTMLInputElement) => e.validity.valueMissing)).toBe(true)
  await fillWebsiteIntake(page, `not-an-email-${unique}`)
  await send.click()
  expect(await page.getByLabel('Email', { exact: true }).evaluate((e: HTMLInputElement) => e.validity.typeMismatch)).toBe(true)
  expect(posts()).toBe(0)

  const email = `j1i-${unique}@example.test`
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Your name').fill('   ')
  const reply = replyFrom(page, '/api/leads')
  await send.click()
  expect((await reply).status()).toBe(400)
  const alert = page.locator('main form').getByRole('alert')
  await expect(alert).toBeVisible()
  await evidence(page, `J1-visitor-${info.project.name}-invalid`)
  await expect(alert).toContainText(/name/i)
  await expect(alert).not.toContainText(SERVER_WORDS)
  expect(await store.rows('crm_leads', (r) => r.email === email)).toHaveLength(0)
})

test('J1 visitor unexpected: an outage says so, keeps the answers and works on retry', async ({ page, store, unique }, info) => {
  const email = `j1u-${unique}@example.test`
  await page.goto('/get-a-website')
  await formReady(page)
  await fillWebsiteIntake(page, email)
  await store.fail(email)
  const send = page.getByRole('button', { name: 'Send my answers' })
  const failed = replyFrom(page, '/api/leads')
  await send.click()
  expect((await failed).status()).toBeGreaterThanOrEqual(500)
  const alert = page.locator('main form').getByRole('alert')
  await expect(alert).toContainText(/cannot be sure your details were saved/)
  await expect(alert).not.toContainText(SERVER_WORDS)
  await expect(page.getByLabel('What do you sell or offer?')).toHaveValue('Coffee and lunches')
  await evidence(page, `J1-visitor-${info.project.name}-unexpected`)
  await store.heal(email)
  await send.click()
  await expect(page).toHaveURL(/\/get-a-website\/thanks$/)
  expect(await store.rows('crm_leads', (r) => r.email === email)).toHaveLength(1)
})

/** The four other forms that post to /api/leads. The bots page has its own details form. */
const FORMS = [
  { path: '/contact', button: 'Send your question', done: /we have your details/i, key: 'unite-smb' },
  { path: '/grow', button: 'Get my free audit', done: /we have your details/i, key: 'unite-smb' },
  { path: '/cards/order', button: 'Send my request', done: /we have your request/i, key: 'unite-cards' },
  { path: '/video/ten-clips', button: 'Send my request', done: /we have your request/i, key: 'unite-smb' },
]

async function openEnquiry(page: Page, path: string, button: string) {
  await page.goto(path)
  const form = page.locator('form', { has: page.getByRole('button', { name: button }) })
  await expect(form).toBeVisible()
  await form.evaluate((el) => { el.dataset.journey = 'enquiry' })
  await formReady(page, 'form[data-journey="enquiry"]')
  return form
}

test('J2 visitor happy: each enquiry form stores one lead and confirms it', async ({ page, store, unique }, info) => {
  for (const f of FORMS) {
    await test.step(f.path, async () => {
      const email = `j2-${unique}${f.path.replace(/\W/g, '')}@example.test`
      const form = await openEnquiry(page, f.path, f.button)
      const posts = countPosts(page, '/api/leads')
      await form.getByLabel('Your name').fill('Alex')
      await form.getByLabel('Email', { exact: true }).fill(email)
      await noSidewaysScroll(page)
      await form.getByRole('button', { name: f.button }).dblclick()
      const done = page.getByRole('status').filter({ hasText: f.done })
      await expect(done).toBeVisible()
      await expect.soft(done, `${f.path}: the visitor can see that it was sent`).toBeInViewport({ ratio: 1 })
      expect(posts()).toBe(1)
      const rows = await store.rows('crm_leads', (r) => r.email === email)
      expect(rows).toHaveLength(1)
      expect(rows[0]).toMatchObject({ first_name: 'Alex', marketing_consent: false, additional_data: { business_key: f.key } })
      if (f.path === '/contact') await evidence(page, `J2-visitor-${info.project.name}-happy`)
    })
  }
})

test('J2 visitor invalid: each form refuses bad details in plain words', async ({ page, store, unique }, info) => {
  for (const f of FORMS) {
    await test.step(f.path, async () => {
      const email = `j2i-${unique}${f.path.replace(/\W/g, '')}@example.test`
      const form = await openEnquiry(page, f.path, f.button)
      const posts = countPosts(page, '/api/leads')
      const send = form.getByRole('button', { name: f.button })
      await form.getByLabel('Your name').fill('Alex')
      await form.getByLabel('Email', { exact: true }).fill('alex-at-example')
      await send.click()
      expect(posts()).toBe(0)
      await form.getByLabel('Your name').fill('   ')
      await form.getByLabel('Email', { exact: true }).fill(email)
      const reply = replyFrom(page, '/api/leads')
      await send.click()
      expect((await reply).status()).toBe(400)
      const alert = form.getByRole('alert')
      await expect(alert).toBeVisible()
      await expect.soft(alert, `${f.path}: the visitor can see why`).toBeInViewport({ ratio: 1 })
      if (f.path === '/contact') await evidence(page, `J2-visitor-${info.project.name}-invalid`)
      await expect.soft(alert, f.path).toContainText(/name/i)
      await expect.soft(alert, f.path).not.toContainText(SERVER_WORDS)
      expect(await store.rows('crm_leads', (r) => r.email === email)).toHaveLength(0)
    })
  }
})

test('J2 visitor unexpected: in an outage each form says so, keeps the answers and works on retry', async ({ page, store, unique }, info) => {
  for (const f of FORMS) {
    await test.step(f.path, async () => {
      const email = `j2u-${unique}${f.path.replace(/\W/g, '')}@example.test`
      const form = await openEnquiry(page, f.path, f.button)
      await form.getByLabel('Your name').fill('Alex')
      await form.getByLabel('Email', { exact: true }).fill(email)
      const question = form.locator('textarea').first()
      await question.fill('Can you help a small bakery?')
      await store.fail(email)
      const failed = replyFrom(page, '/api/leads')
      await form.getByRole('button', { name: f.button }).click()
      expect((await failed).status()).toBeGreaterThanOrEqual(500)
      const alert = form.getByRole('alert')
      await expect(alert).toBeVisible()
      await expect.soft(alert, `${f.path}: the visitor can see why`).toBeInViewport({ ratio: 1 })
      if (f.path === '/contact') await evidence(page, `J2-visitor-${info.project.name}-unexpected`)
      await expect.soft(alert, f.path).toContainText(/cannot be sure your details were saved/)
      await expect.soft(alert, f.path).not.toContainText(SERVER_WORDS)
      await expect(form.getByLabel('Your name')).toHaveValue('Alex')
      await expect(question).toHaveValue('Can you help a small bakery?')
      await store.heal(email)
      await form.getByRole('button', { name: f.button }).click()
      await expect(page.getByRole('status').filter({ hasText: f.done })).toBeVisible()
      expect(await store.rows('crm_leads', (r) => r.email === email)).toHaveLength(1)
    })
  }
})

test('J2 visitor happy: the bots page details form stores one lead', async ({ page, store, unique }) => {
  const email = `j2b-${unique}@example.test`
  // The chat model is not part of this journey, so its answer is the one the page gets when the demo is unavailable.
  await page.route('**/api/bots/lead-chat', (route) => route.fulfill({ status: 503, json: { error: 'The demo bot is not available right now. You can send your details with the form instead.', fallback: 'form' } }))
  await page.goto('/bots')
  const chat = page.locator('form', { has: page.getByRole('button', { name: 'Send', exact: true }) })
  await chat.evaluate((el) => { el.dataset.journey = 'chat' })
  await formReady(page, 'form[data-journey="chat"]')
  await chat.getByRole('textbox').fill('I need help with missed calls')
  await chat.getByRole('button', { name: 'Send', exact: true }).click()
  const form = page.locator('[data-bots-demo="form"] form')
  await form.getByLabel('Your name').fill('Alex Example')
  await form.getByLabel('Email').fill(email)
  await form.getByLabel(/may contact me about my enquiry/).check()
  await form.getByRole('button', { name: 'Send my details' }).dblclick()
  await expect(page.locator('[data-bots-demo="sent"]')).toBeVisible()
  const rows = await store.rows('crm_leads', (r) => r.email === email)
  expect(rows).toHaveLength(1)
  expect(rows[0]).toMatchObject({ first_name: 'Alex', last_name: 'Example', marketing_consent: false })
})

async function seedCard(store: import('./helpers').Store, slug: string) {
  await store.seed('card_profiles', {
    card_slug: slug, display_name: 'Riley Example', role_title: 'Owner', business_name: 'Harbour Bakery', film_src: null, google_place_id: null,
    email: 'riley@example.test', phone: '0491 570 159', service_area: 'Brisbane, Queensland', published_at: '2026-10-24T00:00:00Z',
  })
}

async function fillCardEnquiry(page: Page, ask: string) {
  await page.getByLabel('Your first name').fill('Jo')
  await page.getByLabel('What do you need?').fill(ask)
  await page.getByLabel(/I agree to my details/).check()
  await page.waitForTimeout(3_200) // the form refuses anything filled in under three seconds
}

test('J3 visitor happy: a card enquiry is stored and the reference is the stored row', async ({ page, store, unique }, info) => {
  await seedCard(store, `j3-${unique}`)
  await page.goto(`/c/j3-${unique}`)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Riley Example')
  await expect(page.getByRole('link', { name: 'Call', exact: true })).toHaveAttribute('href', 'tel:0491570159')
  await formReady(page, 'form')
  await noSidewaysScroll(page)
  const ask = `A birthday cake ${unique}`
  await fillCardEnquiry(page, ask)
  await page.getByRole('button', { name: 'Send enquiry' }).click()
  const receipt = page.getByRole('status').filter({ hasText: 'Saved. Reference:' })
  await expect(receipt).toBeVisible()
  const rows = await store.rows('card_enquiries', (r) => r.p_ask === ask)
  expect(rows).toHaveLength(1)
  await expect(receipt).toContainText(`LC-${String(rows[0].id).replace(/-/g, '').slice(0, 12).toUpperCase()}`)
  await expect(receipt).toContainText('the business is not notified yet')
  await evidence(page, `J3-visitor-${info.project.name}-happy`)
})

test('J3 visitor invalid: an unknown card says so, and a blank enquiry is refused', async ({ page, store, unique }, info) => {
  const unknown = await page.goto(`/c/none-${unique}`)
  expect(unknown?.status()).toBe(404)
  await expect(page.getByText('This card is not available.')).toBeVisible()
  await seedCard(store, `j3i-${unique}`)
  await page.goto(`/c/j3i-${unique}`)
  await formReady(page, 'form')
  await fillCardEnquiry(page, '    ')
  await page.getByRole('button', { name: 'Send enquiry' }).click()
  const alert = page.locator('form').getByRole('alert')
  await expect(alert).toContainText('Please tell us what you need')
  await expect.soft(alert).toBeInViewport({ ratio: 1 })
  await expect(alert).toContainText('Your enquiry was not saved.')
  await expect(alert).not.toContainText(SERVER_WORDS)
  expect(await store.rows('card_enquiries', (r) => r.p_card_slug === `j3i-${unique}`)).toHaveLength(0)
  await evidence(page, `J3-visitor-${info.project.name}-invalid`)
})

test('J3 visitor unexpected: an outage never looks like a missing card or a sent enquiry', async ({ page, store, unique }, info) => {
  const slug = `j3u-${unique}`
  await seedCard(store, slug)
  await page.goto(`/c/${slug}`)
  await formReady(page, 'form')
  await fillCardEnquiry(page, `Bread order ${unique}`)
  await store.fail(slug)
  await page.getByRole('button', { name: 'Send enquiry' }).click()
  const alert = page.locator('form').getByRole('alert')
  await expect(alert).toContainText('Something went wrong on our side')
  await expect(alert).toContainText('Your enquiry was not saved.')
  await expect.soft(alert).toBeInViewport({ ratio: 1 })
  await expect(alert.getByRole('link', { name: 'Call' })).toBeVisible()
  await expect(page.getByLabel('What do you need?')).toHaveValue(`Bread order ${unique}`)
  await evidence(page, `J3-visitor-${info.project.name}-unexpected`)
  const down = await page.request.get(`/c/${slug}`)
  expect(down.status()).toBe(500)
  await store.heal(slug)
  await page.getByRole('button', { name: 'Send enquiry' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Saved. Reference:' })).toBeVisible()
  expect(await store.rows('card_enquiries', (r) => r.p_card_slug === slug)).toHaveLength(1)
})
