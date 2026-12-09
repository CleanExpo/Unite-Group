import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { readPresentation, readScope } from '@/lib/portal/proposals/validate'

import { ProposalDocument } from '../proposal-document'

const photo = (src: string, alt: string) => ({ src, alt, credit: 'Unite Group product screen', source: 'public/solutions' })

function renderDoc(presentation: Record<string, unknown> = {}, scope: Record<string, unknown> = {}) {
  return render(
    <ProposalDocument
      scope={readScope({ projectName: 'Quotes', objective: 'From 5 days to 2', acceptance: { passMark: '36 of 40', signOff: { name: 'Sam Lee', role: 'Ops' } }, ...scope })}
      presentation={readPresentation({ title: 'Quotes in two days', investment: { amountAud: 18500 }, ...presentation })}
      validUntil="2027-03-05" revision={3} sowUrl={null}
      accept={<button type="button">Approve and sign</button>}
    />,
  )
}

describe('ProposalDocument', () => {
  it('shows the eleven sections in the agreed order, with the accept button last', () => {
    renderDoc({ findings: { text: 'Found things' }, evidence: [{ title: 'Real job', source: 'Job sheet' }] })
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.id)
    expect(headings).toEqual(['pp-result', 'pp-found', 'pp-plan', 'pp-scope', 'pp-proof', 'pp-evidence', 'pp-team', 'pp-invest', 'pp-terms', 'pp-accept'])
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Quotes in two days')
    const buttons = screen.getAllByRole('button')
    expect(buttons).toHaveLength(1)
    expect(within(screen.getByRole('region', { name: 'Accept this proposal' })).getByRole('button')).toHaveTextContent('Approve and sign')
  })

  it('states money as AUD, GST exclusive, and the valid-until date as DD/MM/YYYY', () => {
    renderDoc()
    expect(screen.getByRole('heading', { name: '$18,500 + GST' })).toBeInTheDocument()
    expect(screen.getAllByText(/05\/03\/2027/).length).toBeGreaterThan(0)
  })

  it('never shows evidence without a source, or a number tile without a basis', () => {
    renderDoc({
      evidence: [{ title: 'Invented case study', figure: '300%', source: '' }],
      result: { headline: 'Two days', tiles: [{ value: '10x', label: 'faster', basis: '' }, { value: '5 → 2', label: 'days', basis: 'measured' }] },
    })
    expect(screen.queryByText('Invented case study')).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Work we have delivered' })).toBeNull()
    expect(screen.queryByText('10x')).toBeNull()
    expect(screen.getByText('5 → 2')).toBeInTheDocument()
  })

  it('shows only self-hosted photos, each with its credit and source line', () => {
    renderDoc({
      cover: photo('/solutions/visibility-site-analytics.webp', 'Analytics dashboard'),
      findings: { text: 'x', photos: [photo('https://evil.example/a.webp', 'Remote image'), photo('/solutions/intelligence-inbox.webp', 'Inbox view')] },
    })
    expect(screen.queryByAltText('Remote image')).toBeNull()
    expect(screen.getByAltText('Inbox view')).toBeInTheDocument()
    expect(screen.getByAltText('Analytics dashboard')).toBeInTheDocument()
    expect(screen.getAllByText(/Unite Group product screen – Source: public\/solutions/)).toHaveLength(2)
  })

  it('names the acceptance pass mark and the person who signs off', () => {
    renderDoc()
    const proof = screen.getByRole('region', { name: /Agreed tests/ })
    expect(proof).toHaveTextContent('36 of 40')
    expect(proof).toHaveTextContent('Sam Lee, Ops')
  })

  it('always lists the human-review line out of scope', () => {
    renderDoc()
    expect(screen.getByText('No automated decisions are made without human review.')).toBeInTheDocument()
  })
})
