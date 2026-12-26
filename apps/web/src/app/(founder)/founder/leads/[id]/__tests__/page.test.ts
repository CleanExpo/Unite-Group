import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import EnquiryPage from '../page'

const mocks = vi.hoisted(() => ({ getUser: vi.fn(), from: vi.fn(), select: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { getUser: mocks.getUser }, from: mocks.from }) }))
vi.mock('next/navigation', () => ({
  redirect: (path: string) => { throw new Error(`redirect:${path}`) },
  notFound: () => { throw new Error('not-found') },
}))
const ID = '00000000-0000-4000-8000-000000000001'
const page = (id = ID, searchParams: Record<string, string> = {}) =>
  EnquiryPage({ params: Promise.resolve({ id }), searchParams: Promise.resolve(searchParams) })

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv('FOUNDER_USER_ID', 'founder-id')
  mocks.getUser.mockResolvedValue({ data: { user: { id: 'founder-id' } }, error: null })
  const query = { select: mocks.select, eq: mocks.eq, maybeSingle: mocks.maybeSingle }
  mocks.from.mockReturnValue(query)
  mocks.select.mockReturnValue(query)
  mocks.eq.mockReturnValue(query)
  mocks.maybeSingle.mockResolvedValue({ data: { id: ID, first_name: 'Alex', last_name: 'Example',
    company: '<script>business</script>', email: 'lead@example.invalid', phone: '0400000000',
    message: '<script>private message</script>', interests: 'living-card', captured_at: '2026-10-24T12:00:00.000Z' }, error: null })
})
afterEach(() => vi.unstubAllEnvs())

describe('authenticated enquiry view', () => {
  it('redirects unauthenticated readers before querying', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: null })
    await expect(page()).rejects.toThrow('redirect:/auth/login')
    expect(mocks.from).not.toHaveBeenCalled()
  })

  it('rejects other users and invalid ids before querying', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: { id: 'other-user' } }, error: null })
    await expect(page()).rejects.toThrow('not-found')
    mocks.getUser.mockResolvedValue({ data: { user: { id: 'founder-id' } }, error: null })
    await expect(page('invalid')).rejects.toThrow('not-found')
    expect(mocks.from).not.toHaveBeenCalled()
  })

  it('uses the authenticated founder scope and escapes private details', async () => {
    const html = renderToStaticMarkup(await page())
    expect(mocks.from).toHaveBeenCalledWith('crm_leads')
    expect(mocks.eq).toHaveBeenCalledWith('founder_id', 'founder-id')
    expect(mocks.eq).toHaveBeenCalledWith('id', ID)
    expect(html).toContain('lead@example.invalid')
    expect(html).toContain('0400000000')
    expect(html).toContain('Alex Example')
    expect(html).toContain('&lt;script&gt;private message&lt;/script&gt;')
    expect(html).not.toContain('<script>')
  })

  it('shows the Google answers for a website intake, escaped, and says when one was not given', async () => {
    const lead = (await mocks.maybeSingle()).data
    mocks.maybeSingle.mockResolvedValue({ data: { ...lead, additional_data: { intake: {
      ideal_customer: '<b>Homeowners in Ipswich</b>', google_traffic: 'Yes, it has dropped', past_seo: 7 } } }, error: null })
    const html = renderToStaticMarkup(await page())
    expect(mocks.select).toHaveBeenCalledWith(expect.stringContaining('additional_data'))
    expect(html).toContain('&lt;b&gt;Homeowners in Ipswich&lt;/b&gt;')
    expect(html).toContain('Yes, it has dropped')
    expect(html).toMatch(/Recent jobs<\/dt><dd[^>]*>Not given/)
    expect(html).toMatch(/paid links added before\?<\/dt><dd[^>]*>Not given/)
  })

  it.each([[null], [{}], [{ intake: 'text' }], [{ intake: ['text'] }]])('adds no Google rows to other enquiries (%j)', async (additional_data) => {
    const lead = (await mocks.maybeSingle()).data
    mocks.maybeSingle.mockResolvedValue({ data: { ...lead, additional_data }, error: null })
    expect(renderToStaticMarkup(await page())).not.toContain('Ideal customer')
  })

  it('distinguishes missing records from failed reads without exposing provider errors', async () => {
    mocks.maybeSingle.mockResolvedValue({ data: null, error: null })
    await expect(page()).rejects.toThrow('not-found')
    mocks.maybeSingle.mockResolvedValue({ data: null, error: { message: 'SENTINEL-PRIVATE' } })
    await expect(page()).rejects.toThrow('Could not load enquiry')
  })
  it('offers a POST form that erases the alert and timeline records, and confirms after it ran', async () => {
    const html = renderToStaticMarkup(await page())
    expect(html).toContain(`action="/api/founder/leads/${ID}/erase-alert-data"`)
    expect(html).toContain('method="post"')
    expect(html).not.toContain('Alert and timeline records erased')
    const done = renderToStaticMarkup(await page(ID, { erased: '2' }))
    expect(done).toContain('Alert and timeline records erased for 2 enquiries')
    expect(renderToStaticMarkup(await page(ID, { erased: '<b>x</b>' }))).not.toContain('<b>x</b>')
  })

  it('gives the erasure steps in order and says what each run found', async () => {
    const steps = renderToStaticMarkup(await page()).replace(/\s+/g, ' ')
    expect(steps).toContain('run this first, run it a second time and check that it finds no in-app alerts, then delete every enquiry from this email address and their alert emails')
    const first = renderToStaticMarkup(await page(ID, { erased: '1', alerts: '2', unmatched: '0' }))
    expect(first).toContain('In-app alerts removed: 2. Run this again')
    expect(first).not.toContain('no matching enquiry')
    const second = renderToStaticMarkup(await page(ID, { erased: '1', alerts: '0', unmatched: '3' }))
    expect(second).toContain('No in-app alerts were found')
    expect(second).toContain('In-app alerts with no matching enquiry: 3.')
  })
})
