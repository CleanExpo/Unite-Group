// @vitest-environment jsdom
// Two open copies of one private link, against the real server rules and an in-memory store (UNI-4177). Neither copy may
// undo what the other saved, and nothing typed may disappear without the person being told.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { handleCardManage } from '@/lib/card/staff-actions'
import { ID_A1, OWNER_A, STAFF_A1, twoAccounts } from '@/lib/card/__tests__/staff-fake'

import { ManageView } from '../manage-view'

let store: ReturnType<typeof twoAccounts>
let sent: Array<Record<string, unknown>>
/** Turns the next answer into something else after the server has done its work, as a dropped connection does. */
let spoil: ((body: Record<string, unknown>) => Response) | null
const business = () => store.tables.card_business_accounts[0]
const card = () => store.tables.card_staff_cards[0]

beforeEach(() => {
  store = twoAccounts()
  sent = []
  spoil = null
  Element.prototype.scrollIntoView = vi.fn()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
    const input = JSON.parse(String(init.body)) as Record<string, unknown>
    if (input.action !== 'load') sent.push(input)
    const { status, body } = await handleCardManage(store.admin, input)
    const change = input.action === 'load' ? null : spoil
    if (change) spoil = null
    return change ? change(body) : new Response(JSON.stringify(body), { status })
  }))
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  window.location.hash = ''
})

const LOST = () => { throw new TypeError('connection lost') }

async function openTab(token: string, button: string) {
  window.location.hash = `#k=${token}`
  const tab = within(render(<ManageView />).container)
  await tab.findByRole('button', { name: button })
  return {
    tab,
    box: (label: string) => tab.getByLabelText(label) as HTMLInputElement,
    type: (label: string, value: string) => fireEvent.change(tab.getByLabelText(label), { target: { value } }),
    save: () => fireEvent.click(tab.getByRole('button', { name: button })),
    press: (name: string) => fireEvent.click(tab.getAllByRole('button', { name })[0]),
  }
}
const ownerTab = () => openTab(OWNER_A, 'Save business details')
const staffTab = () => openTab(STAFF_A1, 'Save my details')

describe('two tabs on one link', () => {
  it('an owner saving the phone keeps the offer another tab saved', async () => {
    const [a, b] = [await ownerTab(), await ownerTab()]
    a.type('Phone', '07 3000 0000')
    b.type('Offer', 'New offer')
    b.save()
    await b.tab.findByText('Saved.')
    a.save()
    await a.tab.findByText('Saved.')
    expect(business()).toMatchObject({ phone: '07 3000 0000', offer: 'New offer' })
    expect(sent.at(-1)).toMatchObject({ fields: { phone: '07 3000 0000' }, previous: { phone: null } })
    expect(Object.keys(sent.at(-1)!.fields as object)).toEqual(['phone'])
    expect(a.box('Offer').value).toBe('New offer')
  })

  it('a staff member saving their mobile keeps the name another tab saved', async () => {
    const [a, b] = [await staffTab(), await staffTab()]
    a.type('Mobile', '0400 111 222')
    b.type('Your name', 'New Name')
    b.save()
    await b.tab.findByText('Saved.')
    a.save()
    await a.tab.findByText('Saved.')
    expect(card()).toMatchObject({ mobile: '0400 111 222', staff_name: 'New Name' })
  })

  it('refuses to replace a newer value unseen, shows it, and saves on the second press', async () => {
    const [a, b] = [await ownerTab(), await ownerTab()]
    a.type('Phone', '07 3000 0000')
    b.type('Phone', '07 4000 0000')
    b.save()
    await b.tab.findByText('Saved.')
    a.save()
    const message = await a.tab.findByText(/Not saved/)
    expect(message.textContent).toContain('Phone is now "07 4000 0000"')
    expect(business().phone).toBe('07 4000 0000')
    expect(a.box('Phone').value).toBe('07 3000 0000')
    a.save()
    await a.tab.findByText('Saved.')
    expect(business().phone).toBe('07 3000 0000')
  })

  it('refuses again when the value moved once more after the first refusal', async () => {
    const a = await ownerTab()
    a.type('Phone', '07 3000 0000')
    business().phone = '07 4000 0000'
    a.save()
    await a.tab.findByText(/07 4000 0000/)
    business().phone = '07 5000 0000'
    a.save()
    await a.tab.findByText(/07 5000 0000/)
    expect(business().phone).toBe('07 5000 0000')
  })
})

describe('a staff action beside an unsaved business draft', () => {
  it.each(['Replace link', 'Deactivate'])('%s keeps what the owner typed and says what it did', async (action) => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const a = await ownerTab()
    a.type('Phone', '07 3000 0000')
    business().offer = 'Saved elsewhere'
    a.press(action)
    await vi.waitFor(() => expect(a.box('Offer').value).toBe('Saved elsewhere'))
    expect(a.box('Phone').value).toBe('07 3000 0000')
    expect(a.tab.queryByText('Saved.')).toBeNull()
    expect(a.tab.getByRole('status').textContent).toMatch(/link|deactivated/)
    expect(business().phone).toBeNull()
    a.save()
    await a.tab.findByText('Saved.')
    expect(business()).toMatchObject({ phone: '07 3000 0000', offer: 'Saved elsewhere' })
  })
})

describe('an answer that never arrived, or proves nothing', () => {
  it('a save whose answer was lost is not called saved or lost, and pressing again settles it', async () => {
    const a = await ownerTab()
    a.type('Phone', '07 3000 0000')
    spoil = LOST
    a.save()
    expect((await a.tab.findByRole('status')).textContent).toMatch(/cannot be sure your change was saved/)
    expect(business().phone).toBe('07 3000 0000')
    a.save()
    await a.tab.findByText('Saved.')
  })

  it('stops recommending a link that a second replacement may have ended', async () => {
    const a = await ownerTab()
    a.press('Replace link')
    await a.tab.findByText(/Send this link/)
    spoil = LOST
    a.press('Replace link')
    await vi.waitFor(() => expect(a.tab.getByRole('status').textContent).toMatch(/may no longer work/))
    expect(a.tab.queryByText(/Send this link/)).toBeNull()
  })

  it('closes the editor when the link has been ended', async () => {
    const a = await staffTab()
    await handleCardManage(store.admin, { token: OWNER_A, action: 'deactivate_staff', staff_id: ID_A1 })
    a.type('Mobile', '0400 111 222')
    a.save()
    await a.tab.findByText(/This link is not valid/)
    expect(a.tab.queryByRole('button')).toBeNull()
  })

  const reply = (body: unknown) => () => new Response(JSON.stringify(body), { status: 200 })
  it.each([
    ['an account with nothing in it', () => reply({ role: 'owner', rounds_included: 1, business: {}, staff: [] })],
    ['another role', () => reply({ role: 'staff', business_name: 'A Pty', card: { id: 'x' } })],
    ['the account without the change', () => (body: Record<string, unknown>) => reply({ ...body, business: { ...(body.business as object), phone: null } })()],
  ])('a save answered with %s is not called saved', async (_name, make) => {
    const a = await ownerTab()
    a.type('Phone', '07 3000 0000')
    spoil = make()
    a.save()
    await a.tab.findByText(/cannot be sure your change was saved/)
    expect(a.box('Business name').value).toBe('A Pty')
    expect(a.box('Phone').value).toBe('07 3000 0000')
  })

  it.each([
    ['Replace link', /cannot be sure a new link was made/],
    ['Deactivate', /cannot be sure the card was deactivated/],
  ])('%s answered with the unchanged account is not called done', async (action, words) => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const { body } = await handleCardManage(store.admin, { token: OWNER_A, action: 'load' })
    const a = await ownerTab()
    spoil = reply(body)
    a.press(action)
    await a.tab.findByText(words)
  })
})
