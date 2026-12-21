// @vitest-environment jsdom
// The card owner can always see the answer to what they pressed, and can recover from an outage (UNI-4175).
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ManageView } from '../manage-view'

const OWNER = {
  role: 'owner', rounds_included: 3, staff: [],
  business: { business_name: 'Harbour Bakery', logo_url: null, phone: '07 5550 1234', email: null, website: null, address: null, offer: null },
}
const json = (status: number, body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status }))
const fetchMock = vi.fn()
const scrolled = vi.fn()

beforeEach(() => {
  window.location.hash = `#k=${'ab12'.repeat(10)}abc`
  vi.stubGlobal('fetch', fetchMock)
  Element.prototype.scrollIntoView = scrolled
})
afterEach(() => {
  cleanup()
  fetchMock.mockReset()
  scrolled.mockReset()
  vi.unstubAllGlobals()
  window.location.hash = ''
})

describe('ManageView', () => {
  it('offers Try again when the first load fails, and it loads the account', async () => {
    fetchMock
      .mockReturnValueOnce(json(500, { error: 'Something went wrong. Please try again.' }))
      .mockReturnValueOnce(json(200, OWNER))
    render(createElement(ManageView))
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('Your Business Pack account')
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  })

  it('offers Try again when the connection drops', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('network'))
    render(createElement(ManageView))
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy()
  })

  it('does not offer Try again for a link that is not valid', async () => {
    fetchMock.mockReturnValueOnce(json(404, { error: 'This link is not valid. Ask the account owner for a new one.' }))
    render(createElement(ManageView))
    await screen.findByText(/This link is not valid/)
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  })

  it.each([
    [200, OWNER, 'Saved.'],
    [400, { error: 'Please check phone.' }, 'Please check phone.'],
  ])('brings the %i answer to a save into view', async (status, body, text) => {
    fetchMock.mockReturnValueOnce(json(200, OWNER)).mockReturnValueOnce(json(status, body))
    render(createElement(ManageView))
    const save = await screen.findByRole('button', { name: 'Save business details' })
    expect(scrolled).not.toHaveBeenCalled()
    fireEvent.click(save)
    const message = await screen.findByText(text)
    await waitFor(() => expect(scrolled).toHaveBeenCalled())
    expect(scrolled.mock.instances.at(-1)).toBe(message)
  })

  it('stays beside a new staff link, which is shown only once', async () => {
    const card = { id: 'c1', card_slug: 's-1', staff_name: null, photo_url: null, mobile: null, status: 'active', rounds_included: 1, has_link: false }
    const before = { ...OWNER, staff: [card] }
    fetchMock.mockReturnValueOnce(json(200, before)).mockReturnValueOnce(json(200, { ...before, issued_link: 'https://unite-group.in/cards/manage#k=new', issued_for: 'c1' }))
    render(createElement(ManageView))
    fireEvent.click(await screen.findByRole('button', { name: 'Make link' }))
    await screen.findByText('https://unite-group.in/cards/manage#k=new')
    expect(scrolled).not.toHaveBeenCalled()
  })

  it.each([
    ['a sign-in page', '<html>Sign in</html>'],
    ['an empty object', '{}'],
    ['an owner with no staff list', JSON.stringify({ role: 'owner', business: OWNER.business })],
    ['a list of nothing', 'null'],
  ])('never says Saved when a 200 reply is %s, and keeps the editor', async (_name, body) => {
    fetchMock.mockReturnValueOnce(json(200, OWNER)).mockReturnValueOnce(Promise.resolve(new Response(body, { status: 200 })))
    render(createElement(ManageView))
    fireEvent.click(await screen.findByRole('button', { name: 'Save business details' }))
    await screen.findByText(/Something went wrong/)
    expect(screen.queryByText('Saved.')).toBeNull()
    expect(screen.getByRole('button', { name: 'Save business details' })).toBeTruthy()
  })

  it('never shows server text for an outage', async () => {
    fetchMock.mockReturnValueOnce(json(500, { error: 'relation card_x does not exist' }))
    render(createElement(ManageView))
    await screen.findByText('Something went wrong. Please try again.')
  })

  it.each([400, 403, 404, 429])('never shows a refusal it does not know (%i), and keeps the editor', async (status) => {
    fetchMock.mockReturnValueOnce(json(200, OWNER)).mockReturnValueOnce(json(status, { error: 'relation card_x does not exist' }))
    render(createElement(ManageView))
    fireEvent.click(await screen.findByRole('button', { name: 'Save business details' }))
    expect((await screen.findByRole('status')).textContent).not.toMatch(/relation/)
    expect(screen.getByRole('button', { name: 'Save business details' })).toBeTruthy()
  })

  it('locks the form while a save is on its way, so nothing typed can be lost', async () => {
    let answer: (r: Response) => void = () => {}
    fetchMock.mockReturnValueOnce(json(200, OWNER)).mockReturnValueOnce(new Promise<Response>((resolve) => { answer = resolve }))
    render(createElement(ManageView))
    const save = await screen.findByRole('button', { name: 'Save business details' })
    fireEvent.click(save)
    expect(save.matches(':disabled')).toBe(true)
    expect(screen.getByLabelText('Phone').matches(':disabled')).toBe(true)
    fireEvent.submit(save.closest('form')!)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    await act(async () => { answer(await json(200, OWNER)) })
    await screen.findByText('Saved.')
    expect(screen.getByLabelText('Phone').matches(':disabled')).toBe(false)
  })

  it('loads the new account when the link changes in the same tab, and ignores the old one arriving late', async () => {
    let late: (r: Response) => void = () => {}
    const other = { ...OWNER, business: { ...OWNER.business, business_name: 'Corner Cafe' } }
    fetchMock
      .mockReturnValueOnce(new Promise<Response>((resolve) => { late = resolve }))
      .mockReturnValueOnce(json(200, other))
    render(createElement(ManageView))
    const second = 'cd34'.repeat(10) + 'cde'
    await act(async () => {
      window.location.hash = `#k=${second}`
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    expect(((await screen.findByLabelText('Business name')) as HTMLInputElement).value).toBe('Corner Cafe')
    await act(async () => { late(await json(200, OWNER)) })
    expect((screen.getByLabelText('Business name') as HTMLInputElement).value).toBe('Corner Cafe')
    expect(JSON.parse(fetchMock.mock.calls.at(-1)![1].body).token).toBe(second)
  })

  it('says how to get in when the link has no key', async () => {
    window.location.hash = '#k='
    render(createElement(ManageView))
    expect((await screen.findByRole('alert')).textContent).toMatch(/opens from your private link/)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
