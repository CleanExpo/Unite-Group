import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const submitEnquiryAction = vi.fn()
vi.mock('@/app/c/[slug]/actions', () => ({ submitEnquiryAction: (...a: unknown[]) => submitEnquiryAction(...a) }))

import { LeadDemo } from '@/app/bots/lead-demo'
import { EnquiryForm } from '@/app/c/[slug]/enquiry-form'
import { CardEnquiryForm } from '@/app/cards/order/enquiry-form'
import { IntakeForm as CardIntakeForm } from '@/app/cards/thanks/intake-form'
import { IntakeForm as WebsiteIntakeForm } from '@/app/get-a-website/intake-form'
import { LeadForm } from '@/app/grow/lead-form'
import { TenClipsForm } from '@/app/video/ten-clips/ten-clips-form'
import { ContactForm } from '@/components/public/contact-form'

import type { CollectionNoticeForm } from '../collection-notice'
import { EXPECTED_KEY, KEY_PATH, type SendPath } from './notice-paths'

/**
 * UNI-3179: every form that shows a collection notice is rendered and submitted here, and where its details actually
 * go decides the send path. The notice it rendered must be the key for that path. This binds the notice to what the
 * form does when submitted, not to strings in its source.
 */
const RENDERERS: Record<string, { element: () => ReactElement; prepare?: () => void }> = {
  'app/grow/lead-form.tsx': { element: () => <LeadForm /> },
  'components/public/contact-form.tsx': { element: () => <ContactForm /> },
  'app/bots/lead-demo.tsx': {
    element: () => <LeadDemo />,
    // The demo opens on the chat; its details form is one tap away.
    prepare: () => fireEvent.click(screen.getByRole('button', { name: /prefer a form/i })),
  },
  'app/video/ten-clips/ten-clips-form.tsx': { element: () => <TenClipsForm /> },
  'app/get-a-website/intake-form.tsx': { element: () => <WebsiteIntakeForm /> },
  'app/cards/order/enquiry-form.tsx': { element: () => <CardEnquiryForm referrer={null} /> },
  'app/cards/thanks/intake-form.tsx': { element: () => <CardIntakeForm reference="cs_test_reference" /> },
  'app/c/[slug]/enquiry-form.tsx': { element: () => <EnquiryForm slug="sam" /> },
}

const fetchMock = vi.fn()

beforeEach(() => {
  // A refusal, so no form navigates away after a successful post.
  fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: 'refused in test' }), { status: 500 }))
  vi.stubGlobal('fetch', fetchMock)
  submitEnquiryAction.mockResolvedValue({ ok: false, status: 500, error: 'refused in test' })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  fetchMock.mockReset()
  submitEnquiryAction.mockReset()
})

/** Where a submission went, read from what the form actually called. */
function observedPath(): SendPath | string {
  if (submitEnquiryAction.mock.calls.length > 0 && fetchMock.mock.calls.length === 0) return 'card-page-action'
  if (fetchMock.mock.calls.length !== 1 || submitEnquiryAction.mock.calls.length > 0)
    return `ambiguous: ${fetchMock.mock.calls.length} fetch, ${submitEnquiryAction.mock.calls.length} action`
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
  const body = JSON.parse(String(init.body)) as { source?: unknown }
  if (url === '/api/leads') return body.source === 'website_intake' ? 'leads-website-intake' : 'leads'
  if (url === '/api/cards/intake') return 'cards-intake'
  return `unknown: ${url}`
}

describe('every collection notice matches where its form sends the details', () => {
  it('covers exactly the renderers the source scan expects', () => {
    expect(Object.keys(RENDERERS).sort()).toEqual(Object.keys(EXPECTED_KEY).sort())
  })

  it.each(Object.keys(RENDERERS))('%s', async (file) => {
    const { element, prepare } = RENDERERS[file]
    const { container } = render(element())
    prepare?.()
    const notices = container.querySelectorAll('[data-collection-notice]')
    expect(notices).toHaveLength(1)
    const key = notices[0].getAttribute('data-collection-notice') as CollectionNoticeForm
    expect(key).toBe(EXPECTED_KEY[file])
    const form = notices[0].closest('form')
    expect(form, 'the notice sits inside the form it describes').not.toBeNull()
    fireEvent.submit(form!)
    await waitFor(() => expect(fetchMock.mock.calls.length + submitEnquiryAction.mock.calls.length).toBeGreaterThan(0))
    expect(observedPath()).toBe(KEY_PATH[key])
  })
})
