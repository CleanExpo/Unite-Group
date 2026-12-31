// @vitest-environment jsdom
import { createElement } from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'

import { INTAKE_REFUSALS } from '@/lib/card/intake-refusals'

import { IntakeForm } from '../intake-form'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

// A maxLength on the box cuts the end off a pasted number and the buyer never knows. The whole value must reach the route, which
// stores it or says what is wrong with it.
it.each(['+49 (0) 170 123 45 67', '0 4 9 1 5 7 0 0 0 6 1 2 3 4 5 6 7 8'])('sends every digit pasted into the phone box: %s', async (typed) => {
  const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 400, json: async () => ({ error: INTAKE_REFUSALS.phone }) })
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  render(createElement(IntakeForm, { reference: 'cs_test_phone1' }))
  await user.type(screen.getByLabelText('Your name'), 'Sam Lee')
  await user.type(screen.getByLabelText('Email (the one you paid with)'), 'sam@example.com')
  await user.selectOptions(screen.getByLabelText('Which film did you choose?'), 'made-for-you')
  await user.type(screen.getByLabelText('Contact details to show at the end of the film'), 'Sam')
  await user.click(screen.getByLabelText('Phone number for your card (optional)'))
  await user.paste(typed)
  await user.click(screen.getByRole('button', { name: 'Send my details' }))
  expect(JSON.parse(fetchMock.mock.calls[0][1].body).phone).toBe(typed)
  expect(await screen.findByText(INTAKE_REFUSALS.phone)).toBeInTheDocument()
  expect(screen.getByLabelText('Phone number for your card (optional)')).toHaveValue(typed)
})
