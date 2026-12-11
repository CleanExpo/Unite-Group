// Content negotiation for public pages. Browsers keep HTML. An assistant that
// ranks text/markdown above text/html gets Markdown. A tie stays HTML, which
// is what a bare */* and a normal browser Accept header do.

export type MediaMatch = { specificity: number; q: number }

export type Negotiation = 'html' | 'markdown' | 'none'

const Q_PARAM = /^q=(0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/

export function parseAccept(header: string | null): { type: string; q: number }[] {
  if (!header) return []
  const ranges: { type: string; q: number }[] = []
  for (const part of header.split(',')) {
    const bits = part.split(';').map((bit) => bit.trim()).filter(Boolean)
    const type = (bits[0] ?? '').toLowerCase()
    if (!type) continue
    let q = 1
    for (const bit of bits.slice(1)) {
      const found = Q_PARAM.exec(bit.toLowerCase())
      if (found) q = Number(found[1])
    }
    ranges.push({ type, q })
  }
  return ranges
}

/** Best match for one concrete media type. Specificity 3 is an exact type, 2 is a type wildcard, 1 is a full wildcard. */
export function matchMedia(header: string | null, mime: string): MediaMatch {
  const [wantedType] = mime.split('/')
  let best: MediaMatch = { specificity: 0, q: 0 }
  for (const range of parseAccept(header)) {
    const [rangeType, rangeSub] = range.type.split('/')
    let specificity = 0
    if (range.type === mime) specificity = 3
    else if (rangeType === wantedType && rangeSub === '*') specificity = 2
    else if (range.type === '*/*') specificity = 1
    if (specificity === 0) continue
    if (specificity > best.specificity || (specificity === best.specificity && range.q > best.q)) {
      best = { specificity, q: range.q }
    }
  }
  return best
}

/** True when the Accept header allows this media type. An absent or blank header allows everything; q=0 refuses. */
export function acceptsMedia(accept: string | null, mime: string): boolean {
  if (!accept || !accept.trim()) return true
  const match = matchMedia(accept, mime)
  return match.specificity > 0 && match.q > 0
}

// Which representation to send.
// Quality comes first. Specificity breaks a tie, and an equal tie stays HTML.
// text/markdown plus */* at the same q is Markdown. A low-q exact type loses
// to a higher-q wildcard. q=0 refuses a type.
export function negotiateDocument(accept: string | null): Negotiation {
  if (!accept || !accept.trim()) return 'html'
  const markdown = matchMedia(accept, 'text/markdown')
  const html = matchMedia(accept, 'text/html')
  const markdownOk = markdown.specificity > 0 && markdown.q > 0
  const htmlOk = html.specificity > 0 && html.q > 0
  if (!markdownOk && !htmlOk) return 'none'
  if (!markdownOk) return 'html'
  if (!htmlOk) return 'markdown'
  if (markdown.q !== html.q) return markdown.q > html.q ? 'markdown' : 'html'
  if (markdown.specificity !== html.specificity) {
    return markdown.specificity > html.specificity ? 'markdown' : 'html'
  }
  return 'html'
}

export function isRscRequest(headers: { get(name: string): string | null }): boolean {
  return headers.get('rsc') === '1'
    || headers.get('next-router-prefetch') !== null
    || headers.get('next-router-segment-prefetch') !== null
}
