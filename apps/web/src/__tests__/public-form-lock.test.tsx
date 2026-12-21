// @vitest-environment jsdom
// Nothing typed into a public form can be lost (UNI-4176): its boxes are locked until the page can handle them, and
// again while it is being sent, because a sent form is replaced by its receipt.
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const submitEnquiryAction = vi.fn()
vi.mock('@/app/c/[slug]/actions', () => ({ submitEnquiryAction: (...a: unknown[]) => submitEnquiryAction(...a) }))
vi.mock('@/components/analytics/site-tracker', () => ({ trackSiteEvent: vi.fn() }))

import { LeadDemo } from '@/app/bots/lead-demo'
import { EnquiryForm } from '@/app/c/[slug]/enquiry-form'
import { CardEnquiryForm } from '@/app/cards/order/enquiry-form'
import { BuyFilm } from '@/app/cards/order/order-buy'
import { IntakeForm as CardIntakeForm } from '@/app/cards/thanks/intake-form'
import { IntakeForm as WebsiteIntakeForm } from '@/app/get-a-website/intake-form'
import { LeadForm } from '@/app/grow/lead-form'
import { TenClipsForm } from '@/app/video/ten-clips/ten-clips-form'
import { ContactForm } from '@/components/public/contact-form'

type Case = { element: () => ReactElement; field: string; prepare?: () => void }
const CASES: Record<string, Case> = {
  '/contact': { element: () => <ContactForm />, field: 'message' },
  '/grow': { element: () => <LeadForm />, field: 'message' },
  '/cards/order': { element: () => <CardEnquiryForm referrer={null} />, field: 'message' },
  '/video/ten-clips': { element: () => <TenClipsForm />, field: 'message' },
  '/get-a-website': { element: () => <WebsiteIntakeForm />, field: 'services' },
  '/bots': {
    element: () => <LeadDemo />,
    field: 'need',
    prepare: () => fireEvent.click(screen.getByRole('button', { name: /prefer a form/i })),
  },
  '/cards/thanks': { element: () => <CardIntakeForm reference="cs_test_reference" />, field: 'contact_details' },
  '/c/[slug]': { element: () => <EnquiryForm slug="sam" />, field: 'ask' },
}

const fetchMock = vi.fn()
let refuse: () => Promise<void>

beforeEach(() => {
  const held: Array<() => void> = []
  fetchMock.mockImplementation(() => new Promise((resolve) => held.push(() => resolve(new Response('{}', { status: 500 })))))
  submitEnquiryAction.mockImplementation(() => new Promise((resolve) => held.push(() => resolve({ ok: false, status: 500, error: 'refused in test' }))))
  refuse = async () => { await act(async () => held.splice(0).forEach((answer) => answer())) }
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  fetchMock.mockReset()
  submitEnquiryAction.mockReset()
})

const sentText = () => JSON.stringify([...fetchMock.mock.calls, ...submitEnquiryAction.mock.calls])
const controls = (form: HTMLFormElement) => [...form.elements].filter((el) => el.tagName !== 'FIELDSET')
const unlocked = (form: HTMLFormElement) => controls(form).filter((el) => !el.matches(':disabled'))

describe.each(Object.entries(CASES))('%s', (_path, { element, field, prepare }) => {
  function open() {
    const { container } = render(element())
    prepare?.()
    const box = container.querySelector<HTMLTextAreaElement>(`[name="${field}"]`)!
    return { box, form: box.form! }
  }

  it('locks every box while it is being sent, and sends what was typed', async () => {
    const { box, form } = open()
    expect(unlocked(form)).toEqual(controls(form))
    fireEvent.change(box, { target: { value: 'Original question' } })
    fireEvent.submit(form)
    expect(sentText()).toContain('Original question')
    expect(unlocked(form)).toHaveLength(0)
    fireEvent.submit(form)
    expect(fetchMock.mock.calls.length + submitEnquiryAction.mock.calls.length).toBe(1)
    await refuse()
    expect(unlocked(form)).toEqual(controls(form))
    expect(box.value).toBe('Original question')
  })

  it('puts the reader back in the box they pressed Enter in when it is refused', async () => {
    const { box, form } = open()
    box.focus()
    fireEvent.submit(form)
    box.blur() // a browser drops the focus of a box that becomes locked
    await refuse()
    expect(document.activeElement).toBe(box)
  })
})

describe('before the page can handle a form', () => {
  it.each(Object.entries(CASES))('%s arrives locked, and never puts details in the address', (_path, { element }) => {
    const page = document.createElement('div')
    page.innerHTML = renderToString(element())
    const form = page.querySelector('form')!
    expect(form.method).toBe('post')
    expect(controls(form).length).toBeGreaterThan(0)
    expect(unlocked(form)).toHaveLength(0)
  })

  // The manage page's forms exist only after it has loaded an account, and it has its own lock and tests.
  it('has no public form outside the shared one', () => {
    const src = path.resolve(__dirname, '..')
    const own = ['app', 'components/public']
      .flatMap((root) => readdirSync(path.join(src, root), { recursive: true, encoding: 'utf8' }).map((f) => `${root}/${f}`))
      .filter((f) => f.endsWith('.tsx') && !/__tests__|\.test\.|^app\/\((founder|portal|auth)\)\//.test(f))
      .filter((f) => /<form\b/.test(readFileSync(path.join(src, f), 'utf8')))
    expect(own.sort()).toEqual(['app/cards/manage/manage-view.tsx', 'components/public/locked-form.tsx'])
  })
})

it('locks the film choice too, which belongs to the order form but sits outside it', async () => {
  const { container } = render(<><BuyFilm edition="forge" /><CardEnquiryForm referrer={null} /></>)
  const film = () => [...container.querySelectorAll<HTMLInputElement>('[name="edition"]')]
  expect(film().every((el) => !el.disabled)).toBe(true)
  fireEvent.submit(container.querySelector('form')!)
  expect(sentText()).toContain('living-card:forge')
  expect(film().every((el) => el.disabled)).toBe(true)
  await refuse()
  expect(film().every((el) => !el.disabled)).toBe(true)
})

it('keeps the visitor on the details form while it is being sent, so a late answer cannot replace a new chat', async () => {
  const capture = { name: 'Sam Lee', email: 'sam@example.com', phone: '', need: 'Bookings' }
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ reply: 'Thanks Sam.', capture, turnsLeft: 4 }), { status: 200 }))
  render(<LeadDemo />)
  fireEvent.change(screen.getByLabelText('Your message'), { target: { value: 'Sam Lee, sam@example.com' } })
  fireEvent.submit(screen.getByLabelText('Your message').closest('form')!)
  const box = await screen.findByDisplayValue('sam@example.com')
  const back = screen.getByRole('button', { name: 'Back to the chat' }) as HTMLButtonElement
  expect(back.disabled).toBe(false)
  fireEvent.submit(box.closest('form')!)
  expect(back.disabled).toBe(true)
  await refuse()
  expect(back.disabled).toBe(false)
})
