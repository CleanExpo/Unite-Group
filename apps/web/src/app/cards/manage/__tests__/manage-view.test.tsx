// @vitest-environment jsdom
// The card owner can always see the answer to what they pressed, and can recover from an outage (UNI-4175).
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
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
})
