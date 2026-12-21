// J4 a buyer's card details, J5 a Business Pack owner and their staff, J6 and J7 the sign-in door (UNI-4175).
import { createHash, randomBytes, randomUUID } from 'node:crypto'

import { countPosts, evidence, expect, formReady, FOUNDER_ID, noSidewaysScroll, replyFrom, SERVER_WORDS, test, type Store } from './helpers'
import type { Page } from '@playwright/test'

async function seedOrder(store: Store, unique: string) {
  const session = `cs_test_${'ab12'.repeat(4)}${unique}`
  const id = randomUUID()
  await store.seed('card_orders', { id, founder_id: FOUNDER_ID, stripe_session_id: session, customer_email: `buyer-${unique}@example.test`, tier: 'ready', livemode: false, quantity: 1 })
  return { id, session, email: `buyer-${unique}@example.test` }
}

async function fillCardDetails(page: Page, email: string) {
  await page.getByLabel('Your name').fill('Casey Buyer')
  await page.getByLabel(/^Email/).fill(email)
  await page.getByLabel('Which film did you choose?').selectOption({ index: 1 })
  await page.getByLabel(/Contact details to show/).fill('Casey Buyer, 0491 570 156')
}

test('J4 buyer happy: card details are stored against the paid order', async ({ page, store, unique }, info) => {
  const order = await seedOrder(store, unique)
  await page.goto(`/cards/thanks?session_id=${order.session}`)
  await formReady(page)
  await noSidewaysScroll(page)
  const posts = countPosts(page, '/api/cards/intake')
  await fillCardDetails(page, order.email.toUpperCase())
  await page.getByRole('button', { name: 'Send my details' }).dblclick()
  await expect(page.getByText('Got it, thank you.')).toBeVisible()
  await expect.soft(page.getByRole('status'), 'the buyer can see that it was sent').toBeInViewport({ ratio: 1 })
  expect(posts()).toBe(1)
  const rows = await store.rows('card_order_intakes', (r) => r.order_id === order.id)
  expect(rows).toHaveLength(1)
  // No email key here, so the alert cannot go: the row must say so rather than claim it was sent.
  expect(rows[0]).toMatchObject({ name: 'Casey Buyer', contact_details: 'Casey Buyer, 0491 570 156', delivery_state: 'failed' })
  await evidence(page, `J4-buyer-${info.project.name}-happy`)
  await page.reload()
  await formReady(page)
  await fillCardDetails(page, order.email)
  await page.getByRole('button', { name: 'Send my details' }).click()
  await expect(page.locator('main form').getByRole('alert')).toContainText('We already have your details for this order')
  expect(await store.rows('card_order_intakes', (r) => r.order_id === order.id)).toHaveLength(1)
})

test('J4 buyer invalid: no order, the wrong email and blank details are each refused', async ({ page, store, unique }, info) => {
  await page.goto('/cards/thanks?session_id=not-a-session')
  await expect(page.getByText('This page did not get your order reference.')).toBeVisible()
  const order = await seedOrder(store, unique)
  await page.goto(`/cards/thanks?session_id=${order.session}`)
  await formReady(page)
  await fillCardDetails(page, `someone-else-${unique}@example.test`)
  const send = page.getByRole('button', { name: 'Send my details' })
  const alert = page.locator('main form').getByRole('alert')
  await send.click()
  await expect(alert).toContainText('Use the email you paid with')
  await expect(alert).not.toContainText(SERVER_WORDS)
  await expect.soft(alert).toBeInViewport({ ratio: 1 })
  await evidence(page, `J4-buyer-${info.project.name}-invalid`)
  await page.getByLabel(/^Email/).fill(order.email)
  await page.getByLabel(/Contact details to show/).fill('   ')
  const reply = replyFrom(page, '/api/cards/intake')
  await send.click()
  expect((await reply).status()).toBe(400)
  await expect(alert).toContainText('contact details')
  expect(await store.rows('card_order_intakes', (r) => r.order_id === order.id)).toHaveLength(0)
})

test('J4 buyer unexpected: an outage never says the payment was not found', async ({ page, store, unique }, info) => {
  const order = await seedOrder(store, unique)
  await page.goto(`/cards/thanks?session_id=${order.session}`)
  await formReady(page)
  await fillCardDetails(page, order.email)
  await store.fail(order.session)
  const failed = replyFrom(page, '/api/cards/intake')
  await page.getByRole('button', { name: 'Send my details' }).click()
  expect((await failed).status()).toBeGreaterThanOrEqual(500)
  const alert = page.locator('main form').getByRole('alert')
  await expect(alert).toContainText(/try again/)
  await expect(alert).not.toContainText(/could not find|not valid/i)
  await expect(alert).not.toContainText(SERVER_WORDS)
  await expect(page.getByLabel('Your name')).toHaveValue('Casey Buyer')
  await evidence(page, `J4-buyer-${info.project.name}-unexpected`)
  await store.heal(order.session)
  await page.getByRole('button', { name: 'Send my details' }).click()
  await expect(page.getByText('Got it, thank you.')).toBeVisible()
  await expect.soft(page.getByRole('status'), 'the buyer can see that it was sent').toBeInViewport({ ratio: 1 })
  expect(await store.rows('card_order_intakes', (r) => r.order_id === order.id)).toHaveLength(1)
})

const hash = (token: string) => createHash('sha256').update(token).digest('hex')

/** One Business Pack account with one staff card, both with a private link. */
async function seedAccount(store: Store) {
  const [ownerToken, staffToken] = [randomBytes(32).toString('base64url'), randomBytes(32).toString('base64url')]
  const accountId = randomUUID()
  const slug = `s-${randomBytes(8).toString('hex')}`
  await store.seed('card_business_accounts', {
    id: accountId, founder_id: FOUNDER_ID, owner_token_hash: hash(ownerToken), rounds_included: 3, business_name: 'Harbour Bakery',
    logo_url: null, phone: '07 5550 1234', email: 'riley@example.test', website: null, address: null, offer: null,
  })
  await store.seed('card_staff_cards', {
    id: randomUUID(), founder_id: FOUNDER_ID, account_id: accountId, card_slug: slug, rounds_included: 1, status: 'active',
    token_hash: hash(staffToken), staff_name: null, photo_url: null, mobile: null, created_at: '2026-12-01T00:00:00Z',
  })
  return { ownerToken, staffToken, accountId, slug }
}

/** A second link in the same tab only changes the fragment, as when a person pastes a new link over an old one. */
async function openLink(page: Page, token: string) {
  await page.goto(`/cards/manage#k=${token}`)
}

test('J5 owner happy: a business change is saved and reaches the staff card; a new staff link works', async ({ page, store }, info) => {
  const a = await seedAccount(store)
  await openLink(page, a.ownerToken)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your Business Pack account')
  await noSidewaysScroll(page)
  await page.getByLabel('Phone').fill('07 5550 9876')
  await page.getByRole('button', { name: 'Save business details' }).click()
  const saved = page.getByRole('status').filter({ hasText: 'Saved.' })
  await expect(saved).toBeVisible()
  await expect.soft(saved, 'the owner can see that it saved').toBeInViewport()
  await evidence(page, `J5-owner-${info.project.name}-happy`) // before a new link is on screen: it is a private key
  await page.reload()
  await expect(page.getByLabel('Phone')).toHaveValue('07 5550 9876')
  await page.getByRole('button', { name: 'Replace link' }).click()
  const issued = await page.locator('[data-issued-link] code').innerText()

  await openLink(page, a.staffToken)
  await expect(page.getByRole('status')).toContainText('This link is not valid')
  await openLink(page, issued.split('#k=')[1])
  await page.getByLabel('Your name').fill('Morgan Staff')
  await page.getByRole('button', { name: 'Save my details' }).click()
  await page.getByRole('link', { name: 'View your card' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Morgan Staff')
  await expect(page.getByRole('link', { name: 'Call', exact: true })).toHaveAttribute('href', 'tel:0755509876')
})

test('J5 owner invalid: a bad link and a bad phone number are refused', async ({ page, store }, info) => {
  await openLink(page, randomBytes(32).toString('base64url'))
  await expect(page.getByRole('status')).toContainText('This link is not valid')
  const a = await seedAccount(store)
  await openLink(page, a.ownerToken)
  await page.getByLabel('Phone').fill('call me maybe')
  await page.getByRole('button', { name: 'Save business details' }).click()
  const message = page.getByRole('status').filter({ hasText: 'Please check phone.' })
  await expect(message).toBeVisible()
  await expect.soft(message, 'the owner can see why it was refused').toBeInViewport()
  await evidence(page, `J5-owner-${info.project.name}-invalid`)
  expect((await store.rows('card_business_accounts', (r) => r.id === a.accountId))[0].phone).toBe('07 5550 1234')
})

test('J5 owner unexpected: an outage never calls the link invalid, and offers a way back', async ({ page, store }, info) => {
  const a = await seedAccount(store)
  await store.fail(hash(a.ownerToken))
  const failed = replyFrom(page, '/api/cards/manage')
  await openLink(page, a.ownerToken)
  expect((await failed).status()).toBeGreaterThanOrEqual(500)
  const message = page.getByRole('status')
  await expect(message).toContainText('try again')
  await expect(message).not.toContainText(/not valid|new one/)
  await evidence(page, `J5-owner-${info.project.name}-unexpected`)
  await store.heal(hash(a.ownerToken))
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your Business Pack account')
})

test('J5 staff happy: a staff member sets up their own card', async ({ page, store }, info) => {
  const a = await seedAccount(store)
  await openLink(page, a.staffToken)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your staff card at Harbour Bakery')
  await noSidewaysScroll(page)
  await page.getByLabel('Your name').fill('Morgan Staff')
  await page.getByLabel('Mobile').fill('0491 570 157')
  await page.getByRole('button', { name: 'Save my details' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Saved.' })).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('Your name')).toHaveValue('Morgan Staff')
  await page.getByRole('link', { name: 'View your card' }).click()
  await expect(page).toHaveURL(new RegExp(`/c/${a.slug}$`))
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Morgan Staff')
  await expect(page.getByRole('link', { name: 'Call', exact: true })).toHaveAttribute('href', 'tel:0491570157')
  await evidence(page, `J5-staff-${info.project.name}-happy`)
})

test('J5 staff invalid: staff cannot change the business, and a card not set up is not shown', async ({ page, store }, info) => {
  const a = await seedAccount(store)
  expect((await page.goto(`/c/${a.slug}`))?.status()).toBe(404)
  await openLink(page, a.staffToken)
  await expect(page.getByLabel('Business name')).toHaveCount(0)
  await page.getByLabel('Your name').fill('   ')
  await page.getByRole('button', { name: 'Save my details' }).click()
  const message = page.getByRole('status').filter({ hasText: 'Please check staff name.' })
  await expect(message).toBeVisible()
  await expect.soft(message).toBeInViewport()
  await evidence(page, `J5-staff-${info.project.name}-invalid`)
  const tamper = await page.request.post('/api/cards/manage', { data: { token: a.staffToken, action: 'update_business', fields: { phone: '07 5550 0000' } } })
  expect(tamper.status()).toBe(403)
  expect((await store.rows('card_business_accounts', (r) => r.id === a.accountId))[0].phone).toBe('07 5550 1234')
})

test('J5 staff unexpected: an outage while saving keeps what was typed', async ({ page, store, unique }, info) => {
  const a = await seedAccount(store)
  await openLink(page, a.staffToken)
  const name = `Morgan ${unique}`
  await page.getByLabel('Your name').fill(name)
  await store.fail(name)
  const failed = replyFrom(page, '/api/cards/manage')
  await page.getByRole('button', { name: 'Save my details' }).click()
  expect((await failed).status()).toBeGreaterThanOrEqual(500)
  await expect(page.getByRole('status')).toContainText('try again')
  await expect(page.getByLabel('Your name')).toHaveValue(name)
  await evidence(page, `J5-staff-${info.project.name}-unexpected`)
  await store.heal(name)
  await page.getByRole('button', { name: 'Save my details' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Saved.' })).toBeVisible()
})

// The site's security policy lets the browser call only the real sign-in host, so the local
// stand-in needs it lifted. This journey only: every other one runs with the policy on.
test.describe('sign-in against the stand-in', () => {
  test.use({ bypassCSP: true })

  test('J6 founder invalid: signed-out pages go to sign-in, APIs hand over no data, a wrong password is refused', async ({ page }, info) => {
    await page.goto('/founder/command-centre')
    await expect(page).toHaveURL(/\/auth\/login\?redirectTo=%2Ffounder%2Fcommand-centre$/)
    // The proxy answers a signed-out API call with a redirect to sign-in, never with data.
    const api = await page.request.get('/api/contacts', { maxRedirects: 0 })
    expect(api.status()).toBe(307)
    expect(api.headers()['location']).toMatch(/\/auth\/login\?redirectTo=%2Fapi%2Fcontacts$/)
    await page.getByRole('button', { name: 'Use email instead' }).click()
    await page.getByLabel('Email').fill('nobody@example.test')
    await page.getByLabel('Password').fill('not the password')
    await page.locator('button[type="submit"]').click()
    await expect(page.getByText('Invalid login credentials')).toBeVisible()
    await noSidewaysScroll(page)
    await expect(page).toHaveURL(/\/auth\/login/)
    await evidence(page, `J6-founder-${info.project.name}-invalid`)
  })
})

test('J6 founder unexpected: when sign-in cannot be reached, the page says so in plain words', async ({ page }, info) => {
  await page.goto('/auth/login?redirectTo=%2Ffounder%2Fcommand-centre')
  await page.getByRole('button', { name: 'Use email instead' }).click()
  await page.getByLabel('Email').fill('nobody@example.test')
  await page.getByLabel('Password').fill('not the password')
  // The security policy stays on here, so the browser cannot reach the sign-in service: an outage, as a person meets it.
  const refused = page.waitForEvent('console', { predicate: (m) => /Content Security Policy/i.test(m.text()), timeout: 15_000 })
  await page.locator('button[type="submit"]').click()
  await refused
  await expect(page.locator('button[type="submit"]')).toBeEnabled()
  await evidence(page, `J6-founder-${info.project.name}-unexpected`)
  await expect(page.locator('form')).not.toContainText(SERVER_WORDS)
  // Marked here, not at the top, so any other fault above still fails the test.
  test.fail(true, 'UNI-4178: the page shows the browser text "Failed to fetch"')
  await expect(page.getByText('Failed to fetch')).toHaveCount(0)
})

test('J7 client invalid: a signed-out client is sent to a sign-in with no password box', async ({ page }, info) => {
  await page.goto('/portal')
  await expect(page).toHaveURL(/\/auth\/login\?redirectTo=%2Fportal$/)
  await expect(page.getByText('Sign in to your owner portal')).toBeVisible()
  await expect(page.locator('input[type="password"]')).toHaveCount(0)
  await page.getByRole('button', { name: 'Email me a sign-in link' }).click()
  await expect(page.getByText('Enter your email first.')).toBeVisible()
  await noSidewaysScroll(page)
  await evidence(page, `J7-client-${info.project.name}-invalid`)
})

test('J7 client unexpected: when the sign-in link cannot be sent, the page says so in plain words', async ({ page }, info) => {
  await page.goto('/portal')
  await page.getByLabel(/email/i).fill('client@example.test')
  // As in J6: the security policy stays on, so the browser cannot reach the sign-in service.
  const refused = page.waitForEvent('console', { predicate: (m) => /Content Security Policy/i.test(m.text()), timeout: 15_000 })
  const send = page.getByRole('button', { name: 'Email me a sign-in link' })
  await send.click()
  await refused
  await expect(send).toBeEnabled()
  await evidence(page, `J7-client-${info.project.name}-unexpected`)
  await expect(page.getByText('Failed to fetch')).toHaveCount(0)
  // Marked here, not at the top, so any other fault above still fails the test.
  test.fail(true, 'UNI-4178: the page says the link is on its way, although nothing could be sent')
  await expect(page.getByText(/on its way/)).toHaveCount(0)
})
