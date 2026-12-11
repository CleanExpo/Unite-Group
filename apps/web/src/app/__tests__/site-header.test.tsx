import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/server', () => ({ getUser: vi.fn() }))
vi.mock('next/navigation', () => ({ redirect: vi.fn() }))

import CardsShowroomPage from '@/app/cards/page'
import CardTermsPage from '@/app/cards/terms/page'
import { OrderView } from '@/app/cards/order/order-view'
import { PublicHome } from '@/public/home/public-home'
import { PAYMENT_ENTITY_LINE } from '@/app/cards/payment-entity'
import { qrSvg } from '@/lib/card/qr'
import { CONTACT_MAILTO, SiteNav } from '@/public/site/site-nav'

// Phill 26/10/2026 (UNI-3034): /grow is linked from the nav and the home page; /cards, /cards/order and /cards/terms
// carry the same site header as the home page; Email us stays in the page body on / and /cards; the QR code sits on the /cards card face.
const mainNav = (html: string) => {
  const i = html.indexOf('<nav aria-label="Main"')
  return i < 0 ? '' : html.slice(i, html.indexOf('</nav>', i))
}

const pages: Array<[string, () => string]> = [
  ['/', () => renderToStaticMarkup(createElement(PublicHome))],
  ['/cards', () => renderToStaticMarkup(createElement(CardsShowroomPage))],
  ['/cards/order', () => renderToStaticMarkup(createElement(OrderView, { edition: null, referrer: null }))],
  ['/cards/terms', () => renderToStaticMarkup(createElement(CardTermsPage))],
]

describe('shared site header', () => {
  it.each(pages)('%s renders the home page header with links to /, /cards and /grow', (_p, render) => {
    const nav = mainNav(render())
    expect(nav).toContain('href="/cards"')
    expect(nav).toMatch(/href="\/bots"[^>]*>Bots</)
    expect(nav).toMatch(/href="\/grow"[^>]*>Grow your business</)
    expect(render()).toMatch(/<a href="\/" [^>]*>[\s\S]*?Unite Group<\/a>/)
  })

  it('the home page links to /grow from its body, not only the nav', () => {
    const html = renderToStaticMarkup(createElement(PublicHome))
    const body = html.slice(html.indexOf('<main'))
    expect(body).toMatch(/href="\/grow"/)
  })

  it('the guard can fail: a page without the header has no Main nav', () => {
    expect(mainNav('<main><a href="/grow">x</a></main>')).toBe('')
  })
})

const SITE_NAV_CSS = readFileSync(join(__dirname, '../../components/public/site/site-nav.module.css'), 'utf8')

function cssMedia(css: string, query: string) {
  const start = css.indexOf(`@media ${query}`)
  if (start < 0) return ''
  const open = css.indexOf('{', start)
  let depth = 0
  for (let i = open; i < css.length; i++) {
    if (css[i] === '{') depth++
    else if (css[i] === '}') {
      depth--
      if (depth === 0) return css.slice(open + 1, i)
    }
  }
  return ''
}

describe('shared site header: 390px collapse (UNI-3300)', () => {
  it('keeps Order inside Main nav and puts the Menu control after it, so desktop flex children stay links + Order', () => {
    const html = renderToStaticMarkup(createElement(SiteNav))
    const nav = mainNav(html)
    expect(nav).toMatch(/href="\/cards"[\s\S]*<\/ul>\s*<a href="\/cards\/order"/)
    expect(nav).not.toContain('Menu')
    expect(html).toMatch(/<\/nav>\s*<label[^>]*>[\s\S]*<input type="checkbox"[\s\S]*Menu<\/label>/)
  })

  it('hides the link list under 768px instead of wrapping the bar, so Order cannot overflow', () => {
    const mobile = cssMedia(SITE_NAV_CSS, '(max-width: 768px)')
    expect(mobile, 'the 768px header rules exist').not.toBe('')
    expect(mobile).toMatch(/\.bar\s*\{[^}]*flex-wrap:\s*nowrap/)
    expect(mobile).toMatch(/\.bar\s*\{[^}]*width:\s*100%/)
    expect(mobile).not.toMatch(/\.bar\s*\{[^}]*flex-wrap:\s*wrap/)
    expect(mobile).toMatch(/\.links\s*\{[^}]*display:\s*none/)
    expect(mobile).toMatch(/:has\(:checked\)\s+\.links\s*\{[^}]*display:\s*flex/)
    expect(mobile).toMatch(/\.drawerToggle\s*\{[^}]*display:\s*inline-flex/)
    expect(SITE_NAV_CSS).toMatch(/\.drawerToggle\s*\{[^}]*display:\s*none/)
  })

  it('the guard can fail: a wrapping 768px bar is rejected', () => {
    const wrapping = `
@media (max-width: 768px) {
  .bar { flex-wrap: wrap; padding-block: 8px; }
  .nav { width: 100%; }
}`
    expect(wrapping).toMatch(/\.bar\s*\{[^}]*flex-wrap:\s*wrap/)
    expect(cssMedia(wrapping, '(max-width: 768px)')).not.toMatch(/display:\s*none/)
  })
})

describe('Email us', () => {
  it('is a mailto to contact@unite-group.in', () => {
    expect(CONTACT_MAILTO).toBe('mailto:contact@unite-group.in')
  })

  it.each([pages[0], pages[1]])('%s keeps Email us in the page body, not the top nav', (_p, render) => {
    const html = render()
    expect(mainNav(html)).not.toMatch(/href="mailto:contact@unite-group.in"[^>]*>\s*Email us/)
    const body = html.slice(html.indexOf('<main'))
    expect(body).toMatch(/href="mailto:contact@unite-group.in"[^>]*>\s*Email us/)
  })

  // Phill, 27/10/2026: keep Rana's Email us link. It must stay exactly one, outside the contact form section.
  it('/ has exactly one Email us mailto, and none inside the contact section', () => {
    const html = pages[0][1]()
    expect(html.match(/href="mailto:[^"]*"[^>]*>\s*Email us/g)).toHaveLength(1)
    const contact = html.slice(html.indexOf('id="contact"'), html.indexOf('<footer'))
    expect(contact).not.toContain('href="mailto:')
  })
})

// UNI-3840: the QR used to open /cards itself, so scanning it showed the showroom again rather than a finished card.
// It now opens the public sample card (/c/sample, served from code with made-up data, never from the database), and
// the hero has a plain "Open a sample card" link for anyone who cannot scan.
describe('QR code on the /cards card', () => {
  const heroQr = () => {
    const html = renderToStaticMarkup(createElement(CardsShowroomPage))
    const start = html.indexOf('data-card-qr')
    return html.slice(start, html.indexOf('</figure>', start))
  }

  it('sits inside the hero card wrapper, with an accessible label and the scan caption', () => {
    const card = heroQr()
    expect(card).toContain('data-edition="signature"')
    expect(card).toMatch(/<svg[^>]*role="img"[^>]*aria-label="QR code that opens a sample card at unite-group.in\/c\/sample"/)
    expect(card).toContain('Scan to open a sample card')
  })

  it('encodes the sample card address, not the showroom', () => {
    const card = heroQr()
    const qr = card.slice(card.indexOf('aria-label="QR code'))
    const drawn = qr.match(/<path d="([^"]+)"/)?.[1]
    // qrSvg's geometry is proven against the qrcode library's own renderer in lib/card/__tests__/qr.test.ts
    expect(drawn).toBe(qrSvg('https://unite-group.in/c/sample').path)
    expect(drawn).not.toBe(qrSvg('https://unite-group.in/cards').path)
  })

  it('links to the sample card from the hero actions', () => {
    const html = renderToStaticMarkup(createElement(CardsShowroomPage))
    expect(html).toMatch(/<a href="\/c\/sample"[^>]*>Open a sample card<\/a>/)
  })
})

describe('film and business counts (UNI-3034 review)', () => {
  // The showroom lists the signature reveal plus nine editions, so ten films (founder decision; EDITIONS.length).
  // "nine films" would now be the wrong count; "six businesses" stays banned.
  it('/cards and / never say nine films or six businesses', () => {
    for (const [, render] of [pages[0], pages[1]]) {
      const html = render()
      expect(html).not.toMatch(/\bnine (card )?films|\bone of nine\b|\bthe nine\b|six businesses/i)
    }
  })
  it('the showroom really holds ten films', async () => {
    const { EDITIONS } = await import('../cards/editions')
    expect(EDITIONS).toHaveLength(10)
  })
  it('the guard can fail', () => {
    expect('one of nine films').toMatch(/\bnine (card )?films/i)
  })
})

// UNI-3034 review: scan the rendered pages, not only the data. Nothing is stripped. The payment line
// names Unite-Group Nexus Pty Ltd (UNI-3843, Phill 10/12/2026) and must not name another business.
const BANNED = /carsi|disaster|nrpg|restor|training|water damage/i
const visible = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>/g, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/\s+/g, ' ')
const offending = (html: string) => {
  const attrs = [...html.matchAll(/(?:href|src|alt|title|content|aria-label|value)="([^"]*)"/g)].map((m) => m[1])
  return [visible(html), ...attrs].filter((t) => BANNED.test(t))
}

describe('rendered public pages carry no restoration-industry content', () => {
  it('the payment line names Unite-Group Nexus Pty Ltd and no other business', () => {
    expect(PAYMENT_ENTITY_LINE).toBe('Payment is taken by Unite-Group Nexus Pty Ltd. Your statement shows Unite-Group Nexus.')
    expect(PAYMENT_ENTITY_LINE).not.toMatch(BANNED)
  })

  it.each(pages.slice(0, 3))('%s', async (_p, render) => {
    expect(offending(render())).toEqual([])
  })

  it('page metadata is clean', async () => {
    const metas = [(await import('@/app/page')).metadata, (await import('@/app/cards/page')).metadata, (await import('@/app/cards/order/page')).metadata]
    for (const m of metas) expect(JSON.stringify(m ?? {})).not.toMatch(BANNED)
  })

  it('the guard can fail: planted copy is caught, and the payment line is clean', () => {
    expect(offending('<main><p>CARSI restoration training</p></main>')).not.toEqual([])
    expect(offending(`<p>${PAYMENT_ENTITY_LINE}</p>`)).toEqual([])
    expect(offending('<p>Payment is taken by Unite-Group Nexus Pty Ltd, and Restoration training is advertised.</p>')).not.toEqual([])
  })
})
