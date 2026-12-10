import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const getPublishedCard = vi.fn()
vi.mock('@/lib/card/published', async (orig) => ({ ...(await orig<typeof import('@/lib/card/published')>()), getPublishedCard: (...a: unknown[]) => getPublishedCard(...a) }))
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NEXT_NOT_FOUND') } }))

import { isValidSlug } from '@/lib/card/slug'

import CardPage, { generateMetadata } from '../[slug]/page'
import { GET } from '../[slug]/contact.vcf/route'

const params = (slug: string) => ({ params: Promise.resolve({ slug }) })

beforeEach(() => getPublishedCard.mockReset())
afterEach(() => vi.unstubAllEnvs())

describe('/c/sample (J3 sample customer card)', () => {
  it('reserves the slug, so no owner can publish a real card at /c/sample', () => {
    expect(isValidSlug('sample')).toBe(false)
  })

  it('renders a labelled SAMPLE card without touching the database', async () => {
    const html = renderToStaticMarkup(await CardPage(params('sample')))
    expect(html).toContain('data-sample-card')
    expect(html).toContain('SAMPLE card.')
    expect(html).toContain('Sam Sample')
    expect(html).toContain('href="/c/sample/contact.vcf"')
    expect(html).toContain('href="/cards"')
    expect(getPublishedCard).not.toHaveBeenCalled()
  })

  it('never shows the enquiry form, even with enquiries switched on', async () => {
    vi.stubEnv('CARD_ENQUIRY_RECEIPT_ENABLED', '1')
    expect(renderToStaticMarkup(await CardPage(params('sample')))).not.toContain('<form')
  })

  it('has no phone link and only a reserved .invalid email, so nobody real is called or emailed', async () => {
    const html = renderToStaticMarkup(await CardPage(params('sample')))
    expect(html).not.toContain('tel:')
    expect(html).toMatch(/mailto:[^"]+\.example\.invalid"/)
  })

  it('is noindex with no canonical', async () => {
    const meta = await generateMetadata(params('sample'))
    expect(meta.robots).toEqual({ index: false, follow: false })
    expect(meta.alternates).toBeUndefined()
    expect(getPublishedCard).not.toHaveBeenCalled()
  })

  it('serves a vCard that says SAMPLE', async () => {
    const res = await GET(new Request('https://unite-group.in/c/sample/contact.vcf'), params('sample'))
    expect(res.status).toBe(200)
    const body = await res.text()
    expect(body).toContain('ORG:Sample Plumbing Co (SAMPLE)')
    expect(body).not.toContain('TEL')
    expect(res.headers.get('Content-Disposition')).toContain('sample.vcf')
  })

  // UNI-3840: the /cards QR and "Open a sample card" link lead here, so the Save contact download must be a vCard a
  // phone will actually import, served the same way as a real card's.
  it('serves the sample as a complete, valid vCard 4.0 download', async () => {
    const res = await GET(new Request('https://unite-group.in/c/sample/contact.vcf'), params('sample'))
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('text/vcard; charset=utf-8')
    expect(res.headers.get('content-disposition')).toBe('attachment; filename="sample.vcf"')
    const body = await res.text()
    const lines = body.split('\r\n')
    // CRLF line ends only, opened and closed exactly once, nothing after END
    expect(body.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/)
    expect(lines[0]).toBe('BEGIN:VCARD')
    expect(lines[1]).toBe('VERSION:4.0')
    expect(lines.at(-2)).toBe('END:VCARD')
    expect(lines.at(-1)).toBe('')
    expect(lines.filter((l) => l === 'BEGIN:VCARD')).toHaveLength(1)
    expect(lines).toContain('FN:Sam Sample')
    expect(lines).toContain('N:Sample;Sam;;;')
    expect(lines).toContain('EMAIL:hello@sample-plumbing.example.invalid')
    expect(lines).toContain('URL:https://unite-group.in/c/sample')
    expect(lines).toContain('UID:urn:unite-group:card:sample')
    for (const l of lines) expect(Buffer.byteLength(l, 'utf8')).toBeLessThanOrEqual(75)
    expect(getPublishedCard).not.toHaveBeenCalled()
  })

  it('escapes commas, semicolons, backslashes and line breaks in a served card, so no field can start a new property', async () => {
    getPublishedCard.mockResolvedValue({
      slug: 'sam',
      displayName: 'Sam Smith',
      roleTitle: 'Owner; lead\\tech',
      businessName: 'Smith, Sons & Co',
      email: 'sam@example.com',
      phone: '+61 400 000 001',
      serviceArea: 'Brisbane\nEND:VCARD',
    })
    const res = await GET(new Request('https://unite-group.in/c/sam/contact.vcf'), params('sam'))
    expect(res.headers.get('content-type')).toBe('text/vcard; charset=utf-8')
    expect(res.headers.get('content-disposition')).toBe('attachment; filename="sam.vcf"')
    const lines = (await res.text()).split('\r\n')
    expect(lines).toContain('ORG:Smith\\, Sons & Co')
    expect(lines).toContain('TITLE:Owner\\; lead\\\\tech')
    expect(lines).toContain('NOTE:Service area: Brisbane\\nEND:VCARD')
    expect(lines).toContain('TEL;VALUE=uri;TYPE="cell,voice":tel:+61400000001')
    expect(lines.filter((l) => l === 'END:VCARD')).toHaveLength(1)
  })

  it('leaves real cards unlabelled', async () => {
    getPublishedCard.mockResolvedValue({ slug: 'sam', displayName: 'Sam Smith', roleTitle: null, businessName: null, email: null, phone: null, serviceArea: null })
    expect(renderToStaticMarkup(await CardPage(params('sam')))).not.toContain('data-sample-card')
  })
})
