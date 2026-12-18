// src/lib/content/geo-checklist.ts
// GEO/AEO content survival checklist.
//
// Eight boolean factors in three groups, scored by simple text heuristics:
//   1. Content factors  — original insight, specific evidence, direct answer
//   2. GEO factors      — schema markup, entity authority, citable format
//   3. AEO factors      — Q&A format, term definitions
// "Specific evidence" is true only for an [exp:<id>] tag whose id the caller
// has resolved to a verified record; numbers, dates and prices are not evidence.
//
// Each factor is worth 12.5 points.
// Perfect score = 100. Recommendations are generated for every failing factor.

export interface GEOChecklist {
  // Google survival factors
  hasOriginalInsight: boolean       // not just summarising others
  hasSpecificEvidence: boolean      // [exp:<id>] tag resolved to a verified record
  hasDirectAnswer: boolean          // first paragraph answers the intent
  // GEO citation factors
  hasSchemaMarkup: boolean          // JSON-LD present
  hasEntityAuthority: boolean       // author + org clearly attributed
  hasCitableFormat: boolean         // has a clear AI-extractable claim
  // AEO factors
  hasQuestionAnswer: boolean        // Q&A format present
  hasDefinition: boolean            // defines key terms
  // Score
  geoScore: number                  // 0–100 (8 factors × 12.5 each)
  recommendations: string[]
}

// ── Heuristic detectors ──────────────────────────────────────────────────────

/**
 * True only when the content carries an `[exp:<id>]` tag whose id is in
 * `evidenceIds` (ids the caller has verified against a real job record).
 * Years, small numbers, dollar amounts and percentages do not count.
 */
function detectSpecificEvidence(content: string, evidenceIds: readonly string[]): boolean {
  if (evidenceIds.length === 0) return false
  const known = new Set(evidenceIds)
  for (const match of content.matchAll(/\[exp:([^\]\s]+)\]/g)) {
    if (known.has(match[1])) return true
  }
  return false
}

/** Detects whether the opening paragraph (first ~300 chars) contains a direct answer. */
function detectDirectAnswer(content: string): boolean {
  const opening = content.slice(0, 300).toLowerCase()
  // A direct answer typically starts with a declarative claim or definition
  const directPatterns = [
    /^[^.!?]{10,}(is|are|means|refers to|describes|provides|enables|allows)/,
    /\b(the answer is|in short|in summary|to summarise|the key point|the main)/,
    /\b(defined as|also known as|also called|refers to)\b/,
  ]
  return directPatterns.some((pattern) => pattern.test(opening))
}

/** Detects original insight markers (first-person data, quotes, or unique claims). */
function detectOriginalInsight(content: string): boolean {
  const markers = [
    /\b(we found|our research|our analysis|our data|we tested|we surveyed|our experience)\b/i,
    /\b(according to our|based on our|in our)\b/i,
    /\b(for example|for instance|case study|real-world|in practice)\b/i,
    /\b(uniquely|specifically|exclusively|proprietary)\b/i,
    /"[^"]{20,}"/.test(content) && /\b(said|noted|explained|stated)\b/i.test(content) // attributed quote
      ? /"[^"]{20,}"/
      : null,
  ].filter(Boolean) as RegExp[]

  return markers.some((pattern) => pattern.test(content))
}

/** Detects entity authority signals (author name, organisation attribution). */
function detectEntityAuthority(content: string): boolean {
  // Looks for "By [Name]", "Author:", "Published by", or organisation mentions
  const authorPatterns = [
    /\bby\s+[A-Z][a-z]+\s+[A-Z][a-z]+\b/,   // "By Firstname Lastname"
    /\bauthor[:\s]+[A-Z]/i,
    /\bpublished by\b/i,
    /\b[A-Z][a-z]+\s+(Pty Ltd|Ltd|Inc|Group|Agency|Studio)\b/,
  ]
  return authorPatterns.some((p) => p.test(content))
}

/** Detects a citable claim — a sentence that states a clear, quotable fact. */
function detectCitableFormat(content: string): boolean {
  const sentences = content.split(/(?<=[.!?])\s+/)
  return sentences.some((s) => {
    const lower = s.toLowerCase()
    // A citable sentence contains a quantified or authoritative claim
    return (
      /\b\d+\s*%/.test(s) ||                       // "X% of..."
      /\b(according to|research shows|studies show|data shows|evidence suggests)\b/i.test(s) ||
      (s.length > 40 && s.length < 250 && /\b(is|are|was|were)\b/.test(lower) && /\d/.test(s))
    )
  })
}

/** Detects Q&A format — headings or lines ending in "?" followed by an answer. */
function detectQuestionAnswer(content: string): boolean {
  return /\?[\s\S]{20,300}(?=\n|\?|$)/.test(content) ||
    /^#+\s*[^.!]+\?/m.test(content)   // markdown heading ending in "?"
}

/** Detects whether key terms are defined within the content. */
function detectDefinition(content: string): boolean {
  return /\b(is defined as|refers to|also known as|also called|means that|is a type of|is an? )\b/i.test(content)
}

// ── Recommendation generator ─────────────────────────────────────────────────

function buildRecommendations(checklist: Omit<GEOChecklist, 'geoScore' | 'recommendations'>): string[] {
  const recs: string[] = []

  if (!checklist.hasOriginalInsight) {
    recs.push('Add original data, a first-hand case study, or a proprietary observation — AI engines strongly prefer content that is not purely derivative.')
  }
  if (!checklist.hasSpecificEvidence) {
    recs.push('Cite a verified job record or metric by adding an [exp:<id>] tag that matches a real, verified record. Unsourced numbers do not count as evidence.')
  }
  if (!checklist.hasDirectAnswer) {
    recs.push('Open with a direct, declarative answer in the first paragraph. AI engines extract the opening passage first.')
  }
  if (!checklist.hasSchemaMarkup) {
    recs.push('Add Article JSON-LD schema markup. Use generateArticleSchema() or packageForGEO() from geo-schema.ts.')
  }
  if (!checklist.hasEntityAuthority) {
    recs.push('Clearly attribute the content to an author and/or organisation. Include "By [Name]" or a Publisher field in the metadata.')
  }
  if (!checklist.hasCitableFormat) {
    recs.push('Include at least one short, quotable sentence with a concrete statistic or clearly attributed finding (under 250 characters).')
  }
  if (!checklist.hasQuestionAnswer) {
    recs.push('Add a Q&A section (question heading followed by a direct answer paragraph) so answer engines can extract it.')
  }
  if (!checklist.hasDefinition) {
    recs.push('Define the primary topic or key term early in the content using "X is defined as..." or "X refers to..." language.')
  }

  return recs
}

// ── Main export ──────────────────────────────────────────────────────────────

/**
 * Runs the GEO/AEO survival checklist against raw content.
 *
 * @param content    The full text content to evaluate (plain text or markdown).
 * @param hasSchema  Whether JSON-LD schema markup is already present on the page.
 * @param evidenceIds Ids of verified job records; only `[exp:<id>]` tags matching one count as evidence.
 * @returns          A GEOChecklist with a 0–100 score and prioritised recommendations.
 */
export function runGEOChecklist(
  content: string,
  hasSchema: boolean,
  evidenceIds: readonly string[] = [],
): GEOChecklist {
  const factors = {
    hasOriginalInsight:  detectOriginalInsight(content),
    hasSpecificEvidence: detectSpecificEvidence(content, evidenceIds),
    hasDirectAnswer:     detectDirectAnswer(content),
    hasSchemaMarkup:     hasSchema,
    hasEntityAuthority:  detectEntityAuthority(content),
    hasCitableFormat:    detectCitableFormat(content),
    hasQuestionAnswer:   detectQuestionAnswer(content),
    hasDefinition:       detectDefinition(content),
  }

  const trueCount = Object.values(factors).filter(Boolean).length
  const geoScore = Math.round(trueCount * 12.5)

  const recommendations = buildRecommendations(factors)

  return {
    ...factors,
    geoScore,
    recommendations,
  }
}
