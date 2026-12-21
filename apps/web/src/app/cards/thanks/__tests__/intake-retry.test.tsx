// @vitest-environment jsdom
import { createElement } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { LEAD_UNCONFIRMED } from '@/lib/leads/lead-reply'

import { INTAKE_RETRY_DELAYS_MS, IntakeForm, ORDER_NOT_FOUND_MESSAGE } from '../intake-form'

/**
 * UNI-3847. The buyer can submit before Stripe's webhook has written the order. A 404 from /api/cards/intake is retried
 * three times over about 6 seconds; any other answer is shown at once. The route itself is unchanged.
 */
type Reply = { status: number; body?: unknown }
const reply = ({ status, body = {} }: Reply) => ({ ok: status >= 200 && status < 300, status, json: async () => body })
const NOT_FOUND: Reply = { status: 404, body: { error: 'We could not find that order' } }

const fetchMock = vi.fn()

function submit() {
  render(createElement(IntakeForm, { reference: 'cs_test_retry1' }))
  fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Sam Lee' } })
  fireEvent.change(screen.getByLabelText('Email (the one you paid with)'), { target: { value: 'sam@example.com' } })
  fireEvent.submit(screen.getByRole('button', { name: 'Send my details' }).closest('form')!)
}
const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const totalDelay = INTAKE_RETRY_DELAYS_MS.reduce((a, b) => a + b, 0)

beforeEach(() => {
  vi.useFakeTimers()
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('intake form while the payment webhook lands (UNI-3847)', () => {
  it('retries three times over about 6 seconds and no more', () => {
    expect(INTAKE_RETRY_DELAYS_MS).toHaveLength(3)
    expect(totalDelay).toBe(6000)
  })

  it('retries a 404 and shows the success message once the order exists', async () => {
    fetchMock
      .mockResolvedValueOnce(reply(NOT_FOUND))
      .mockResolvedValueOnce(reply(NOT_FOUND))
      .mockResolvedValueOnce(reply({ status: 201, body: { received: true } }))
    submit()
    await advance(0)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByRole('button').textContent).toBe('Sending…')

    await advance(INTAKE_RETRY_DELAYS_MS[0])
    expect(fetchMock).toHaveBeenCalledTimes(2)
    await advance(INTAKE_RETRY_DELAYS_MS[1])
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(screen.getByText('Got it, thank you.')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()

    // Every attempt sends the same details to the same order.
    const bodies = fetchMock.mock.calls.map(([url, init]) => [url, (init as RequestInit).body])
    expect(new Set(bodies.map((b) => JSON.stringify(b))).size).toBe(1)
    expect(JSON.parse(bodies[0][1] as string)).toMatchObject({ session_id: 'cs_test_retry1', email: 'sam@example.com' })
  })

  it('after the retries run out, says the payment may still be confirming and to use the paid email', async () => {
    fetchMock.mockResolvedValue(reply(NOT_FOUND))
    submit()
    await advance(totalDelay - 1)
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(screen.queryByRole('alert')).toBeNull()

    await advance(1)
    expect(fetchMock).toHaveBeenCalledTimes(4)
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toBe(ORDER_NOT_FOUND_MESSAGE)
    expect(alert.textContent).toContain('try again in a minute')
    expect(alert.textContent).toContain('the email you paid with')
    expect(alert.textContent).toContain('reply to your payment receipt email')
    expect(screen.getByRole('button').textContent).toBe('Send my details')

    await advance(60_000)
    expect(fetchMock).toHaveBeenCalledTimes(4)
  })

  it.each([
    [400, { error: 'Please choose a film' }, 'Please choose a film'],
    [409, { error: 'We already have your details for this order' }, 'We already have your details for this order'],
    [500, { error: 'Something went wrong. Please try again.' }, LEAD_UNCONFIRMED],
    [429, { error: 'Too many requests' }, 'Too many requests from your connection, so your details were not saved. Please wait a minute and try again.'],
  ])('shows a %i answer at once and never retries it', async (status, body, message) => {
    fetchMock.mockResolvedValue(reply({ status, body }))
    submit()
    await advance(0)
    expect(screen.getByRole('alert').textContent).toBe(message)
    await advance(totalDelay * 2)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  // UNI-4176: a signed-out redirect, a proxy page or a cut-off reply is a success status with nothing stored behind it.
  it.each([
    [200, '<html>Sign in</html>'],
    [200, { received: true }],
    [201, '<html>ok</html>'],
    [201, ''],
    [201, {}],
    [201, null],
    [202, { received: false }],
    [502, { error: { code: 'BAD_GATEWAY' } }],
  ])('does not thank the buyer for a %i reply that is not a receipt: %j', async (status, body) => {
    fetchMock.mockResolvedValue(new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }))
    submit()
    await advance(0)
    expect(screen.queryByText('Got it, thank you.')).toBeNull()
    expect(screen.getByRole('alert').textContent).toMatch(/^Something went wrong/)
    expect((screen.getByLabelText('Your name') as HTMLInputElement).value).toBe('Sam Lee')
  })

  it.each([200, 201, 400, 403, 409, 502])('never shows server text it does not know (%i)', async (status) => {
    fetchMock.mockResolvedValue(reply({ status, body: { error: 'relation card_x does not exist' } }))
    submit()
    await advance(0)
    expect(screen.getByRole('alert').textContent).toBe(LEAD_UNCONFIRMED)
  })

  it.each([201, 202])('thanks the buyer when the route says the details are stored (%i)', async (status) => {
    fetchMock.mockResolvedValue(reply({ status, body: { received: true } }))
    submit()
    await advance(0)
    expect(screen.getByText('Got it, thank you.')).toBeTruthy()
  })

  it('does not retry when the network fails', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    submit()
    await advance(0)
    expect(screen.getByRole('alert').textContent).toBe('Could not reach us. Check your connection and try again.')
    await advance(totalDelay * 2)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('labels the email field as the one paid with', () => {
    vi.useRealTimers()
    render(createElement(IntakeForm, { reference: 'cs_test_retry1' }))
    const email = screen.getByLabelText('Email (the one you paid with)') as HTMLInputElement
    expect(email.name).toBe('email')
    expect(email.type).toBe('email')
  })
})
