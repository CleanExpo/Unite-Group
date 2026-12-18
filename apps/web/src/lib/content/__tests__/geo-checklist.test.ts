import { describe, it, expect } from 'vitest'
import { runGEOChecklist } from '../geo-checklist'

const evidence = (text: string, ids?: readonly string[]) =>
  (ids === undefined ? runGEOChecklist(text, true) : runGEOChecklist(text, true, ids)).hasSpecificEvidence

describe('runGEOChecklist hasSpecificEvidence', () => {
  it('does not count a bare year', () => {
    expect(evidence('Updated for 2026.')).toBe(false)
  })
  it('does not count a small number', () => {
    expect(evidence('Here are 3 tips for cleaners.')).toBe(false)
  })
  it('does not count a dollar amount or percentage', () => {
    expect(evidence('It costs $450.')).toBe(false)
    expect(evidence('It saves 20%.')).toBe(false)
  })
  it('does not count an unresolved exp tag', () => {
    expect(evidence('We dried the hall [exp:job-1].', [])).toBe(false)
    expect(evidence('We dried the hall [exp:job-1].')).toBe(false)
  })
  it('does not count an exp tag whose id is not in evidenceIds', () => {
    expect(evidence('We dried the hall [exp:job-1].', ['job-2'])).toBe(false)
  })
  it('counts an exp tag whose id is in evidenceIds', () => {
    expect(evidence('We dried the hall [exp:job-1].', ['job-1'])).toBe(true)
  })
})

describe('runGEOChecklist recommendations', () => {
  const recs = runGEOChecklist('Plain words.', false).recommendations.join(' ')
  it('never suggests FAQPage or FAQ rich results', () => {
    expect(recs).not.toMatch(/FAQPage|FAQ rich result|FAQ format/i)
  })
  it('asks for a verified job record or metric as evidence', () => {
    expect(recs).toMatch(/verified job record or metric/i)
  })
})
