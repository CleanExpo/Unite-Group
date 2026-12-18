import { describe, it, expect } from 'vitest'
import {
  packageForGEO,
  generateArticleSchema,
  buildLocalBusinessSchema,
  buildServiceSchema,
  buildBreadcrumbListSchema,
  buildImageObjectSchema,
  type GeoMetadata,
} from '../geo-schema'

const meta: GeoMetadata = {
  title: 'Wands',
  description: 'About wands',
  author: 'Alex Example',
  organisation: 'Example Co',
  datePublished: '2026-12-19',
  topics: ['wand'],
}
const qa =
  'What is a wand?\n\nA wand is the tool that rinses carpet fibre.\n\nWhy rinse it?\n\nRinsing removes the loosened soil from the pile.'

describe('Article schema', () => {
  const a = JSON.parse(generateArticleSchema(qa, meta))
  it('spells Organization per schema.org', () => {
    expect(a.publisher['@type']).toBe('Organization')
    expect(a.author.worksFor['@type']).toBe('Organization')
    expect(JSON.stringify(a)).not.toContain('Organisation')
  })
  it('author is a Person', () => {
    expect(a.author['@type']).toBe('Person')
  })
  it('omits publisher and worksFor without an organisation', () => {
    const b = JSON.parse(generateArticleSchema(qa, { ...meta, organisation: undefined }))
    expect(b.publisher).toBeUndefined()
    expect(b.author.worksFor).toBeUndefined()
  })
})

describe('packageForGEO', () => {
  it('no longer emits FAQPage', () => {
    const p = packageForGEO(qa, meta)
    expect(JSON.stringify(p)).not.toContain('FAQPage')
    expect(Object.keys(p).sort()).toEqual(['aiSnippet', 'jsonLd'])
  })
})

describe('builders', () => {
  it('LocalBusiness includes given fields and omits absent ones', () => {
    const full = JSON.parse(
      buildLocalBusinessSchema({
        name: 'Example Co',
        url: 'https://example.com',
        telephone: '+61 7 0000 0000',
        address: { streetAddress: '1 A St', addressLocality: 'Brisbane', addressRegion: 'QLD', postalCode: '4000', addressCountry: 'AU' },
      }),
    )
    expect(full['@context']).toBe('https://schema.org')
    expect(full['@type']).toBe('LocalBusiness')
    expect(full.address['@type']).toBe('PostalAddress')
    expect(full.address.addressLocality).toBe('Brisbane')
    const min = JSON.parse(buildLocalBusinessSchema({ name: 'Example Co' }))
    expect(Object.keys(min).sort()).toEqual(['@context', '@type', 'name'])
  })
  it('Service uses Organization provider and omits absent fields', () => {
    const s = JSON.parse(buildServiceSchema({ name: 'Water damage', providerName: 'Example Co', areaServed: 'Brisbane' }))
    expect(s['@type']).toBe('Service')
    expect(s.provider).toEqual({ '@type': 'Organization', name: 'Example Co' })
    expect(s.areaServed).toBe('Brisbane')
    const min = JSON.parse(buildServiceSchema({ name: 'Water damage' }))
    expect(Object.keys(min).sort()).toEqual(['@context', '@type', 'name'])
  })
  it('BreadcrumbList numbers items from 1', () => {
    const b = JSON.parse(buildBreadcrumbListSchema([{ name: 'Home', url: 'https://example.com' }, { name: 'Blog' }]))
    expect(b['@type']).toBe('BreadcrumbList')
    expect(b.itemListElement[0]).toEqual({ '@type': 'ListItem', position: 1, name: 'Home', item: 'https://example.com' })
    expect(b.itemListElement[1]).toEqual({ '@type': 'ListItem', position: 2, name: 'Blog' })
  })
  it('ImageObject omits absent fields', () => {
    const i = JSON.parse(buildImageObjectSchema({ contentUrl: 'https://example.com/a.jpg', width: 800 }))
    expect(i['@type']).toBe('ImageObject')
    expect(i.contentUrl).toBe('https://example.com/a.jpg')
    expect(i.width).toBe(800)
    expect(i.height).toBeUndefined()
    expect(i.caption).toBeUndefined()
  })
})
