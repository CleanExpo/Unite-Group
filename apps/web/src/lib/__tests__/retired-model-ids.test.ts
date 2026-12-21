import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// UNI model audit 19/12/2026. Gemini 2.0 models are shut down, so a request that
// names one fails. Sources, read 19/12/2026:
//   https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/model-versions
//     (gemini-2.0-flash retired 01/06/2026)
//   https://ai.google.dev/gemini-api/docs/models ("Nano Banana 2" is gemini-3.1-flash-image)
const RETIRED = [/\bgemini-1\.[05][\w.-]*/, /\bgemini-2\.0-[\w-]+/, /\bgemini-pro(?:-vision)?(?![\w.-])/]

const FILES = ['campaigns/brand-extractor.ts', 'campaigns/image-generator.ts', 'provider-pool/execute.ts']

describe('retired model IDs', () => {
  it.each(FILES)('%s names no shut-down Gemini model', (file) => {
    const src = readFileSync(join(__dirname, '..', file), 'utf8')
    expect(RETIRED.map((re) => src.match(re)?.[0]).filter(Boolean)).toEqual([])
  })
})
