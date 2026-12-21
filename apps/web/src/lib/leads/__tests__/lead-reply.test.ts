// What a visitor reads when a lead form is refused (UNI-4175). The wording has one owner, lib/leads/lead-reply.ts.
import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { LEAD_NOT_SAVED, leadFailureMessage } from '../lead-reply'

const reply = (status: number, body: unknown) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })

describe('leadFailureMessage', () => {
  it('asks for the name in plain words, not the server field name', async () => {
    expect(await leadFailureMessage(reply(400, { error: 'first_name is required' }))).toBe('Please enter your name.')
  })

  it('keeps the other messages the visitor can act on', async () => {
    expect(await leadFailureMessage(reply(400, { error: 'A valid email is required' }))).toBe('A valid email is required.')
  })

  it.each([
    [500, { error: 'Failed to capture lead' }],
    [500, { error: 'Lead capture unavailable' }],
    [502, '<html>Bad gateway</html>'],
    [400, '<html>Bad request</html>'],
    [400, { error: 'Invalid JSON body' }],
    [403, { error: 'forbidden' }],
  ])('never repeats a %i server message, and says nothing was saved', async (status, body) => {
    expect(await leadFailureMessage(reply(status, body))).toBe(LEAD_NOT_SAVED)
  })

  it('tells a rate-limited visitor to wait', async () => {
    const message = await leadFailureMessage(reply(429, { error: 'Too many requests', retryAfter: 20 }))
    expect(message).toMatch(/not saved/)
    expect(message).toMatch(/wait a minute/)
  })
})

describe('every form that posts a lead uses the one owner', () => {
  it.each([
    'src/components/public/contact-form.tsx',
    'src/app/grow/lead-form.tsx',
    'src/app/cards/order/enquiry-form.tsx',
    'src/app/video/ten-clips/ten-clips-form.tsx',
    'src/app/get-a-website/intake-form.tsx',
    'src/app/bots/lead-demo.tsx',
  ])('%s', (file) => {
    const source = readFileSync(file, 'utf8')
    expect(source).toContain("fetch('/api/leads'")
    expect(source).toContain('leadFailureMessage(res)')
  })
})
