// What a visitor reads after sending a lead form (UNI-4176). The reply has one reader, lib/leads/lead-reply.ts.
import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { LEAD_MESSAGE_MAX, LEAD_UNCONFIRMED, readLeadReply } from '../lead-reply'

const reply = (status: number, body: unknown) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })
const refusal = async (status: number, body: unknown) => {
  const result = await readLeadReply(reply(status, body))
  return result.saved ? 'SAVED' : result.message
}

describe('readLeadReply', () => {
  it('counts only a 201 with a lead id as saved', async () => {
    expect(await readLeadReply(reply(201, { id: 'lead-1' }))).toEqual({ saved: true })
  })

  // A signed-out redirect, a proxy page or a truncated reply is a success status with no stored lead behind it.
  it.each([
    [200, '<html>Sign in</html>'],
    [200, { id: 'lead-1' }],
    [201, '<html>ok</html>'],
    [201, {}],
    [201, { id: '' }],
    [201, null],
  ])('does not thank the visitor for a %i reply that is not a receipt: %j', async (status, body) => {
    expect(await refusal(status, body)).toBe(LEAD_UNCONFIRMED)
  })

  it.each([
    ['first_name is required', 'Please enter your name.'],
    ['A valid email is required', 'A valid email is required.'],
    ['Please agree that we may contact you about your website', 'Please agree that we may contact you about your website.'],
  ])('explains the refusal "%s" in plain words', async (error, words) => {
    expect(await refusal(400, { error })).toBe(words)
  })

  it.each([
    [500, { error: 'Failed to capture lead' }],
    [500, { error: 'Lead capture unavailable' }],
    [502, '<html>Bad gateway</html>'],
    [400, '<html>Bad request</html>'],
    [400, { error: 'Invalid JSON body' }],
    [400, null],
    [403, { error: 'forbidden' }],
    [400, { error: ['first_name is required'] }],
    [400, { error: { toString: 1 } }],
  ])('never repeats a %i server message', async (status, body) => {
    expect(await refusal(status, body)).toBe(LEAD_UNCONFIRMED)
  })

  it('does not claim the details were lost, because a stored lead can still answer 500', () => {
    expect(LEAD_UNCONFIRMED).not.toMatch(/not saved/)
    expect(LEAD_UNCONFIRMED).toMatch(/cannot be sure/)
  })

  it('tells a rate-limited visitor to wait', async () => {
    const message = await refusal(429, { error: 'Too many requests', retryAfter: 20 })
    expect(message).toMatch(/not saved/)
    expect(message).toMatch(/wait a minute/)
  })
})

const FORMS = [
  'src/components/public/contact-form.tsx',
  'src/app/grow/lead-form.tsx',
  'src/app/cards/order/enquiry-form.tsx',
  'src/app/video/ten-clips/ten-clips-form.tsx',
  'src/app/get-a-website/intake-form.tsx',
  'src/app/bots/lead-demo.tsx',
]

describe('every form that posts a lead', () => {
  it.each(FORMS)('%s decides saved or not with the one reader', (file) => {
    const source = readFileSync(file, 'utf8')
    const afterPost = source.slice(source.indexOf("fetch('/api/leads'"))
    expect(source).toContain("fetch('/api/leads'")
    expect(afterPost).toContain('readLeadReply(res)')
    expect(afterPost).not.toContain('res.ok')
  })

  // The route cuts a long answer off without saying so, so the box must stop the visitor first.
  it.each(FORMS)('%s limits every box that takes typing', (file) => {
    const boxes = readFileSync(file, 'utf8').replaceAll('=>', '').match(/<(?:input|textarea)\b[^>]*>/g) ?? []
    const typed = boxes.filter((tag) => !/type="(?:checkbox|radio|hidden)"/.test(tag))
    expect(typed.length).toBeGreaterThan(0)
    expect(typed.filter((tag) => !tag.includes('maxLength='))).toEqual([])
  })

  it('leaves room for the lines the forms add in front of the message', () => {
    expect(LEAD_MESSAGE_MAX + 'Offer: ten-clips-for-your-business\nWebsite: \n'.length + 256).toBeLessThanOrEqual(4000)
  })
})
