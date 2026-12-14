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
type Case = { file: string; element: () => ReactElement; prepare?: () => void }

/**
 * One case per state a form can render in: every prop that changes what the form shows or where it sends gets each
 * of its values (round 2 review: the card page was only rendered with owner alerts off).
 */
const CASES: Record<string, Case> = {
  grow: { file: 'app/grow/lead-form.tsx', element: () => <LeadForm /> },
  home: { file: 'components/public/contact-form.tsx', element: () => <ContactForm /> },
  bots: {
    file: 'app/bots/lead-demo.tsx',
    element: () => <LeadDemo />,
    // The demo opens on the chat; its details form is one tap away.
    prepare: () => fireEvent.click(screen.getByRole('button', { name: /prefer a form/i })),
  },
  video: { file: 'app/video/ten-clips/ten-clips-form.tsx', element: () => <TenClipsForm /> },
  'get-a-website': { file: 'app/get-a-website/intake-form.tsx', element: () => <WebsiteIntakeForm /> },
  'cards order, no referrer': { file: 'app/cards/order/enquiry-form.tsx', element: () => <CardEnquiryForm referrer={null} /> },
  'cards order, referrer': { file: 'app/cards/order/enquiry-form.tsx', element: () => <CardEnquiryForm referrer="ref-test" /> },
  'cards thanks': { file: 'app/cards/thanks/intake-form.tsx', element: () => <CardIntakeForm reference="cs_test_reference" /> },
  'card page, owner alerts off': { file: 'app/c/[slug]/enquiry-form.tsx', element: () => <EnquiryForm slug="sam" /> },
  'card page, owner alerts on': {
    file: 'app/c/[slug]/enquiry-form.tsx',
    element: () => <EnquiryForm slug="sam" ownerAlerts />,
  },
  'card page, fallback contact': {
    file: 'app/c/[slug]/enquiry-form.tsx',
    element: () => <EnquiryForm slug="sam" fallback={{ phone: '0400 000 000', email: 'sam@example.invalid' }} />,
  },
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

const sent = () => fetchMock.mock.calls.length + submitEnquiryAction.mock.calls.length

/** Where every submission so far went, one entry per call, read from what the form actually called. */
function observedPaths(): Array<SendPath | string> {
  const paths: Array<SendPath | string> = submitEnquiryAction.mock.calls.map(() => 'card-page-action')
  for (const [url, init] of fetchMock.mock.calls as Array<[string, RequestInit | undefined]>) {
    let source: unknown
    try {
      source = (JSON.parse(String(init?.body)) as { source?: unknown }).source
    } catch {
      source = undefined
    }
    if (url === '/api/leads') paths.push(source === 'website_intake' ? 'leads-website-intake' : 'leads')
    else if (url === '/api/cards/intake') paths.push('cards-intake')
    else paths.push(`unknown: ${url}`)
  }
  return paths
}

/** The one notice in the container and its key; fails unless there is exactly one. */
function noticeKey(container: HTMLElement): { key: CollectionNoticeForm; form: HTMLFormElement | null } {
  const notices = container.querySelectorAll('[data-collection-notice]')
  expect(notices).toHaveLength(1)
  return {
    key: notices[0].getAttribute('data-collection-notice') as CollectionNoticeForm,
    form: notices[0].closest('form'),
  }
}

describe('every collection notice matches where its form sends the details', () => {
  it('covers exactly the renderers the source scan expects', () => {
    expect([...new Set(Object.values(CASES).map((c) => c.file))].sort()).toEqual(Object.keys(EXPECTED_KEY).sort())
  })

  it.each(Object.keys(CASES))('%s: the first send and a resend after a refusal both match the notice', async (name) => {
    const { file, element, prepare } = CASES[name]
    const { container } = render(element())
    prepare?.()
    const first = noticeKey(container)
    expect(first.key).toBe(EXPECTED_KEY[file])
    expect(first.form, 'the notice sits inside the form it describes').not.toBeNull()
    fireEvent.submit(first.form!)
    await waitFor(() => expect(sent()).toBeGreaterThan(0))
    // Let the refusal land and the form show its error state, then send again from whatever the form now shows
    // (round 2 review: a resend after an error could take a different path under the same notice).
    await waitFor(() => expect(container.textContent ?? '').toMatch(/refused in test|try again|went wrong|could not|couldn/i))
    const again = noticeKey(container)
    expect(again.key).toBe(first.key)
    const before = sent()
    fireEvent.submit(again.form ?? first.form!)
    await waitFor(() => expect(sent()).toBeGreaterThan(before))
    const paths = observedPaths()
    expect(paths.length).toBeGreaterThanOrEqual(2)
    for (const path of paths) expect(path).toBe(KEY_PATH[first.key])
  })

  it('reads a resend that changes path as a mismatch (negative control for the per-call check)', () => {
    fetchMock.mock.calls.push(['/api/leads', { body: JSON.stringify({ source: 'website_intake' }) }])
    fetchMock.mock.calls.push(['/api/leads', { body: JSON.stringify({ source: 'website_form' }) }])
    expect(observedPaths()).toEqual(['leads-website-intake', 'leads'])
  })
})
