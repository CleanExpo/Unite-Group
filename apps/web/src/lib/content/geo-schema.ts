// src/lib/content/geo-schema.ts
// GEO structured data generator
// Produces schema.org JSON-LD for AI search engine citation optimisation.
//
// GEO (Generative Engine Optimisation) targets AI search surfaces:
// ChatGPT browsing, Perplexity, Google AI Overviews, Bing Copilot.
// These engines prefer content with clear attribution, structured Q&A,
// and entity-rich schema markup they can confidently cite.

export interface GeoMetadata {
  title: string
  description: string
  author: string          // brand/person name
  organisation?: string
  datePublished: string   // ISO 8601
  url?: string
  topics: string[]        // key entities/topics in the content
}

// ── Article Schema ───────────────────────────────────────────────────────────

/**
 * Generates Article schema.org JSON-LD.
 * Produces a stringified JSON-LD script block ready for insertion into <head>.
 */
export function generateArticleSchema(content: string, meta: GeoMetadata): string {
  const wordCount = content.trim().split(/\s+/).length

  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: meta.title,
    description: meta.description,
    author: {
      '@type': 'Person',
      name: meta.author,
      ...(meta.organisation ? { worksFor: { '@type': 'Organization', name: meta.organisation } } : {}),
    },
    ...(meta.organisation
      ? { publisher: { '@type': 'Organization', name: meta.organisation } }
      : {}),
    datePublished: meta.datePublished,
    dateModified: meta.datePublished,
    ...(meta.url ? { url: meta.url, mainEntityOfPage: { '@type': 'WebPage', '@id': meta.url } } : {}),
    wordCount,
    ...(meta.topics.length > 0 ? { keywords: meta.topics.join(', ') } : {}),
    inLanguage: 'en-AU',
  }

  return JSON.stringify(schema, null, 2)
}

// ── AI Snippet ───────────────────────────────────────────────────────────────

/**
 * Generates a GEO-optimised AI snippet for citation by AI search engines.
 *
 * Finds the first 3 sentences that mention the topic keyword, then
 * reformats each as "According to [author], [factual claim]."
 *
 * If fewer than 3 topic-containing sentences exist, falls back to the
 * first 3 sentences of the content overall.
 */
export function generateAISnippet(content: string, topic: string): string {
  // Split into sentences — handles ., !, ? followed by whitespace or end
  const allSentences = content
    .replace(/\n+/g, ' ')
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 15)

  const topicLower = topic.toLowerCase()
  const topicSentences = allSentences.filter((s) =>
    s.toLowerCase().includes(topicLower)
  )

  // Use topic-matching sentences; fall back to opening sentences
  const candidates = topicSentences.length >= 2 ? topicSentences : allSentences
  const selected = candidates.slice(0, 3)

  if (selected.length === 0) {
    return ''
  }

  // Strip leading "I", "We", "Our" — rephrase into third-person citation form
  const cited = selected.map((sentence) => {
    // Remove leading personal pronouns so the citation reads naturally
    const cleaned = sentence
      .replace(/^(I|We|Our|My)\s+/i, '')
      .replace(/^[a-z]/, (c) => c.toUpperCase())

    return `According to ${topic}, ${cleaned.endsWith('.') ? cleaned : cleaned + '.'}`
  })

  return cited.join(' ')
}

// ── GEO Package ─────────────────────────────────────────────────────────────

/**
 * Wraps content in GEO-optimal format for blog/web publishing.
 * Returns the JSON-LD article schema and an AI snippet.
 */
export function packageForGEO(
  content: string,
  meta: GeoMetadata
): { jsonLd: string; aiSnippet: string } {
  const jsonLd = generateArticleSchema(content, meta)

  const primaryTopic = meta.topics[0] ?? meta.author
  const aiSnippet = generateAISnippet(content, primaryTopic)

  return { jsonLd, aiSnippet }
}

// ── Typed builders ───────────────────────────────────────────────────────────
// Each returns a JSON-LD string. Optional fields that are absent are omitted,
// never invented.

function compact(obj: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined && v !== ''))
}

function toJsonLd(type: string, fields: Record<string, unknown>): string {
  return JSON.stringify({ '@context': 'https://schema.org', '@type': type, ...compact(fields) }, null, 2)
}

export interface PostalAddressInput {
  streetAddress?: string
  addressLocality?: string
  addressRegion?: string
  postalCode?: string
  addressCountry?: string
}

export interface LocalBusinessInput {
  name: string
  url?: string
  telephone?: string
  description?: string
  image?: string
  priceRange?: string
  address?: PostalAddressInput
}

export function buildLocalBusinessSchema(input: LocalBusinessInput): string {
  const address = input.address ? compact({ ...input.address }) : undefined
  return toJsonLd('LocalBusiness', {
    name: input.name,
    url: input.url,
    telephone: input.telephone,
    description: input.description,
    image: input.image,
    priceRange: input.priceRange,
    address: address && Object.keys(address).length > 0 ? { '@type': 'PostalAddress', ...address } : undefined,
  })
}

export interface ServiceInput {
  name: string
  description?: string
  serviceType?: string
  areaServed?: string
  providerName?: string
  url?: string
}

export function buildServiceSchema(input: ServiceInput): string {
  return toJsonLd('Service', {
    name: input.name,
    description: input.description,
    serviceType: input.serviceType,
    areaServed: input.areaServed,
    url: input.url,
    provider: input.providerName ? { '@type': 'Organization', name: input.providerName } : undefined,
  })
}

export interface BreadcrumbItemInput {
  name: string
  url?: string
}

export function buildBreadcrumbListSchema(items: readonly BreadcrumbItemInput[]): string {
  return toJsonLd('BreadcrumbList', {
    itemListElement: items.map((it, i) =>
      compact({ '@type': 'ListItem', position: i + 1, name: it.name, item: it.url }),
    ),
  })
}

export interface ImageObjectInput {
  contentUrl: string
  caption?: string
  width?: number
  height?: number
  creditText?: string
}

export function buildImageObjectSchema(input: ImageObjectInput): string {
  return toJsonLd('ImageObject', {
    contentUrl: input.contentUrl,
    caption: input.caption,
    width: input.width,
    height: input.height,
    creditText: input.creditText,
  })
}
