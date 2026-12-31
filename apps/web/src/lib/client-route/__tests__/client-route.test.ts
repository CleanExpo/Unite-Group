import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { tellSomeone } from '../alerts'
import { piPort, readPlan, requestWords, sign } from '../pi'
import { EVENT_TYPE, slackPort } from '../slack'
import { routeStore } from '../store'
import { clientKeys, synthexPort } from '../synthex'
import { taskMaker } from '../task'
import { messageOnce, runOnce, tick, type MessageClaim, type RouteDeps, type RunClaim } from '../tick'
import { clientMessage, MESSAGE_KINDS } from '../words'

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers })
const to = { teamId: 'T1', channelId: 'C1' }
const yes = async () => true
const facts = { kind: 'live', sentByClient: true, addedAt: '2026-12-30T00:00:00Z', siteUrl: 'https://unite-group.in', projectSlug: 'site' } as const
const message = clientMessage(facts)
const PRIVATE = { id: 'C1', is_private: true, is_member: true, is_archived: false, is_shared: false, is_ext_shared: false, is_pending_ext_shared: false }

/** A pretend Slack that records every call. */
function fakeSlack(o: { team?: string; auth?: () => Response; info?: () => Response; post?: () => Response | Promise<Response>; history?: () => Response } = {}) {
  const calls: { method: string; body: string; type: string | null }[] = []
  const fetcher = (async (url: string, init: RequestInit) => {
    const method = String(url).split('/').pop()!
    calls.push({ method, body: String(init.body), type: new Headers(init.headers).get('content-type') })
    if (method === 'auth.test') return o.auth ? o.auth() : json({ ok: true, team_id: o.team ?? 'T1' })
    if (method === 'conversations.info') return o.info ? o.info() : json({ ok: true, channel: PRIVATE })
    if (method === 'conversations.history') return o.history ? o.history() : json({ ok: true, has_more: false, messages: [] })
    return o.post ? o.post() : json({ ok: true, channel: 'C1', ts: '1.1' })
  }) as unknown as typeof fetch
  return { calls, methods: () => calls.map((c) => c.method), port: slackPort('t', fetcher) }
}

describe('Slack posts', () => {
  it('checks the workspace and the channel, then posts once', async () => {
    const s = fakeSlack()
    expect(await s.port.send(to, 'm1', message, yes)).toEqual({ kind: 'sent', ts: '1.1' })
    expect(s.methods()).toEqual(['auth.test', 'conversations.info', 'chat.postMessage'])
    // Slack reads questions as a form and posts as JSON.
    expect(s.calls[1]).toMatchObject({ body: 'channel=C1', type: 'application/x-www-form-urlencoded' })
    expect(JSON.parse(s.calls[2]!.body)).toMatchObject({ channel: 'C1', text: message.text, metadata: { event_payload: { id: 'm1' } } })
  })
  it('never posts with a key for another workspace', async () => {
    const s = fakeSlack({ team: 'T2' })
    expect(await s.port.send(to, 'm1', message, yes)).toEqual({ kind: 'refused', problem: 'wrong_workspace' })
    expect(s.methods()).not.toContain('chat.postMessage')
  })
  it.each([['public', { is_private: false }], ['shared with another company', { is_ext_shared: true }], ['about to be shared', { is_pending_ext_shared: true }], ['shared', { is_shared: true }],
    ['a direct message', { is_im: true }], ['a group message', { is_mpim: true }],
    ['not ours', { is_member: false }], ['archived', { is_archived: true }], ['a different channel', { id: 'C2' }], ['not saying whether it is private', { is_private: undefined }],
    ['not saying whether it is shared', { is_shared: undefined }], ['not saying whether another company is in it', { is_ext_shared: undefined }], ['not saying whether it is about to be shared', { is_pending_ext_shared: undefined }]])('never posts to a channel that is %s', async (_name, over) => {
    const s = fakeSlack({ info: () => json({ ok: true, channel: { ...PRIVATE, ...over } }) })
    expect((await s.port.send(to, 'm1', message, yes)).kind).toBe('refused')
    expect(s.methods()).not.toContain('chat.postMessage')
  })
  it('never posts, and tries again, when a check comes back without saying what it is about', async () => {
    for (const over of [{ auth: () => json({}) }, { auth: () => json({ ok: true }) }, { auth: () => json({ ok: true, team_id: '' }) }, { info: () => json({}) }, { info: () => json({ ok: true }) }, { info: () => json({ ok: true, channel: { ...PRIVATE, id: undefined } }) }, { info: () => json({ ok: false }) }]) {
      const s = fakeSlack(over); expect((await s.port.send(to, 'm1', message, yes)).kind).toBe('retry'); expect(s.methods()).not.toContain('chat.postMessage')
    }
  })
  it('never posts when the channel check fails, and tries again only when Slack was busy', async () => {
    for (const [info, want] of [[() => json({ ok: false, error: 'missing_scope' }), 'refused'], [() => json({ ok: false, error: 'ratelimited' }, 429), 'retry'], [() => new Response('<html>', { status: 502 }), 'retry'], [() => { throw new Error('lost') }, 'retry']] as const) {
      const s = fakeSlack({ info }); expect((await s.port.send(to, 'm1', message, yes)).kind).toBe(want); expect(s.methods()).not.toContain('chat.postMessage')
    }
  })
  it('says "unsure", not "try again", whenever the message may already be there', async () => {
    const kind = async (post: () => Response) => (await fakeSlack({ post }).port.send(to, 'm1', message, yes)).kind
    for (const post of [() => { throw new Error('lost') }, () => new Response('<html>', { status: 502 }), () => json({ ok: false, error: 'internal_error' })]) expect(await kind(post)).toBe('unsure')
    expect(await kind(() => json({ ok: false, error: 'ratelimited' }, 429))).toBe('retry')
    expect(await kind(() => json({ ok: false, error: 'channel_not_found' }))).toBe('refused')
    // Not a plain "no", so it may be there: nobody is told it did not go out, or that it went to the wrong place.
    const post = { ok: true, channel: 'C1', ts: '1.1' }
    for (const half of [{}, null, [], { ok: true }, { ...post, ts: undefined }, { ...post, ts: ' ' }, { ...post, channel: undefined }, { ...post, channel: '' }, { ...post, channel: 7 }, { ...post, channel: 'not a channel' }, { ...post, ok: undefined }, { ok: false }, { ok: false, error: '' }, { ok: false, error: 7 }, { error: 'channel_not_found' }]) {
      expect(await kind(() => json(half)), JSON.stringify(half)).toBe('unsure')
    }
    expect(await kind(() => json({ ok: false, error: 'channel_not_found' }, 503))).toBe('unsure')
    expect(await fakeSlack({ post: () => json({ ok: true, channel: 'C0OTHER99', ts: '1' }) }).port.send(to, 'm1', message, yes)).toEqual({ kind: 'elsewhere', problem: 'Slack put it in C0OTHER99' })
  })
  it('does not call a message absent unless the whole history was read', async () => {
    const find = (history: () => Response) => fakeSlack({ history }).port.find(to, 'm1', '2026-12-30T00:00:00Z', yes)
    for (const has_more of [true, undefined, null, '']) expect((await find(() => json({ ok: true, messages: [], has_more }))).kind).toBe('unknown')
    expect((await find(() => json({ ok: true, has_more: false, messages: [] }))).kind).toBe('absent')
    expect(await find(() => json({ ok: true, has_more: false, messages: [{ ts: '9.1', metadata: { event_type: EVENT_TYPE, event_payload: { id: 'm1' } } }] }))).toEqual({ kind: 'found', ts: '9.1' })
    // One of ours that lost its number may be this one, so it is never "absent". The right one is still found among them.
    for (const event_payload of [undefined, {}, { id: 7 }, { id: '' }]) {
      const blank = { ts: '9.0', metadata: { event_type: EVENT_TYPE, event_payload } }
      expect((await find(() => json({ ok: true, has_more: false, messages: [blank] }))).kind).toBe('unknown')
      expect((await find(() => json({ ok: true, has_more: false, messages: [blank, { ts: '9.1', metadata: { event_type: EVENT_TYPE, event_payload: { id: 'm1' } } }] }))).kind).toBe('found')
    }
    expect((await find(() => json({ ok: true, has_more: false, messages: [{ metadata: { event_type: EVENT_TYPE, event_payload: { id: 'm1' } } }] }))).kind).toBe('unknown')
    expect((await find(() => json({ ok: true, has_more: false, messages: [{ ts: '9.0', metadata: { event_type: EVENT_TYPE, event_payload: { id: 'm2' } } }, { ts: '9.2', metadata: { event_type: 'other' } }] }))).kind).toBe('absent')
  })
  it('never rules out one of our own messages that came back without its label', async () => {
    const us = { ok: true, team_id: 'T1', bot_id: 'B1', user_id: 'U1' }
    const look = async (m: object, auth: object = us) => (await fakeSlack({ auth: () => json(auth), history: () => json({ ok: true, has_more: false, messages: [{ ts: '9.0', ...m }] }) }).port.find(to, 'm1', '2026-12-30T00:00:00Z', yes)).kind
    const other = { metadata: { event_type: EVENT_TYPE, event_payload: { id: 'm2' } } }
    for (const label of [{}, { metadata: null }, { metadata: {} }, { metadata: { event_type: '' } }, { metadata: { event_type: 7 } }, { metadata: { event_payload: { id: 'm1' } } }, { metadata: { event_payload: { id: 'm2' } } }, { metadata: { event_type: EVENT_TYPE } }]) {
      for (const who of [{ bot_id: 'B1' }, { user: 'U1' }, { bot_id: 'B1', user: 'U1' }, {}]) expect(await look({ ...who, ...label }), JSON.stringify([who, label])).toBe('unknown')
      // When we do not know our own number, any app's message could be ours.
      expect(await look({ bot_id: 'B9', ...label }, { ok: true, team_id: 'T1' })).toBe('unknown')
    }
    expect(await look({ user: 'U9' }, { ok: true, team_id: 'T1', bot_id: 'B1' })).toBe('unknown')
    expect(await look({ bot_id: 'B9' }, { ok: true, team_id: 'T1', user_id: 'UBOT' })).toBe('unknown')
    for (const who of [{ bot_id: 'B9' }, { user: 'U9' }, { bot_id: 'B9', user: 'U9' }]) for (const label of [{}, { metadata: {} }]) expect(await look({ ...who, ...label }), JSON.stringify(who)).toBe('absent')
    for (const who of [{ bot_id: 'B1' }, {}]) { expect(await look({ ...who, ...other })).toBe('absent'); expect(await look({ ...who, metadata: { event_type: 'other' } })).toBe('absent') }
  })
  it('does not post again when our own message came back with empty details', async () => {
    const s = fakeSlack({ auth: () => json({ ok: true, team_id: 'T1', bot_id: 'B1' }), history: () => json({ ok: true, has_more: false, messages: [{ ts: '9.0', bot_id: 'B1', metadata: {} }] }) }); const saved = vi.fn(async (..._a: unknown[]) => true)
    const c = { ...facts, id: 'm1', lease: 'l', attempts: 2, teamId: 'T1', channelId: 'C1', checkFirst: true, since: '2026-12-30T00:00:00Z', old: false, moved: false }
    expect(await messageOnce({ store: { claimMessage: async () => c, saveMessage: saved, mayAct: yes }, slack: s.port, siteUrl: 'https://x.test' } as unknown as RouteDeps)).toBe('unsure')
    expect(s.methods()).not.toContain('chat.postMessage'); expect(saved.mock.calls[0]![1]).toMatchObject({ status: 'unsure', went: 'unsure' })
  })
  it('is never sure a message is absent when Slack did not answer properly', async () => {
    const look = (over: Parameters<typeof fakeSlack>[0]) => fakeSlack(over).port.find(to, 'm1', '2026-12-30T00:00:00Z', yes)
    const lost = () => { throw new Error('timed out') }
    for (const history of [lost, () => json({ ok: false, error: 'internal_error' }), () => json({ ok: true }), () => new Response('oops', { status: 502 }),
      () => json({ ok: true, messages: [], response_metadata: { next_cursor: 'more' } })]) expect((await look({ history })).kind).toBe('unknown')
    // The key now belongs to another workspace, or that could not be checked: the channel there is not the one posted to.
    for (const auth of [lost, () => json({ ok: true, team_id: 'T9' }), () => json({ ok: false, error: 'x' })]) {
      const s = fakeSlack({ auth, history: () => json({ ok: true, has_more: false, messages: [] }) })
      expect((await s.port.find(to, 'm1', '2026-12-30T00:00:00Z', yes)).kind).toBe('unknown'); expect(s.methods()).toEqual(['auth.test'])
    }
    // Our own message that came back with no details at all may be this one. Another app's may not.
    const auth = () => json({ ok: true, team_id: 'T1', bot_id: 'B1', user_id: 'UBOT' })
    expect((await look({ auth, history: () => json({ ok: true, has_more: false, messages: [{ ts: '9.0', bot_id: 'B1' }] }) })).kind).toBe('unknown')
    expect((await look({ auth, history: () => json({ ok: true, has_more: false, messages: [{ ts: '9.0', bot_id: 'B2' }, { ts: '9.1', user: 'U1' }] }) })).kind).toBe('absent')
  })
  it('asks the switch before every call, and stops where it is', async () => {
    const until = (n: number) => { let asked = 0; return async () => ++asked <= n }
    const page = { history: () => json({ ok: true, messages: [], response_metadata: { next_cursor: 'more' } }) }
    for (const [n, methods] of [[0, []], [1, ['auth.test']], [2, ['auth.test', 'conversations.history']], [3, ['auth.test', 'conversations.history', 'conversations.history']]] as const) {
      const s = fakeSlack(page); expect(await s.port.find(to, 'm1', '2026-12-30T00:00:00Z', until(n))).toEqual({ kind: 'stopped' }); expect(s.methods()).toEqual(methods)
    }
    for (const [n, methods] of [[0, []], [1, ['auth.test']], [2, ['auth.test', 'conversations.info']]] as const) {
      const s = fakeSlack(); expect(await s.port.send(to, 'm1', message, until(n))).toEqual({ kind: 'stopped' }); expect(s.methods()).toEqual(methods)
    }
  })
  it('gives up looking through a slow channel in time to save the answer', async () => {
    let clock = 0
    const port = slackPort('t', (async (url: string) => { clock += 9_000; return String(url).endsWith('auth.test') ? json({ ok: true, team_id: 'T1' }) : json({ ok: true, messages: [], response_metadata: { next_cursor: 'more' } }) }) as unknown as typeof fetch, () => clock)
    expect((await port.find(to, 'm1', '2026-12-30T00:00:00Z', yes)).kind).toBe('unknown')
    expect(clock).toBeLessThanOrEqual(36_000)
  })
})

describe('what is saved after each Slack answer', () => {
  const claim = (over: Partial<MessageClaim> = {}): MessageClaim => ({ id: 'm1', lease: 'l', kind: 'live', attempts: 1, ...to, checkFirst: false, since: '', old: false, moved: false, projectSlug: 'site', addedAt: '', sentByClient: true, ...over })
  const once = async (c: MessageClaim, slack: { send?: unknown; find?: unknown }, mayAct: (what: string) => Promise<boolean> = yes) => {
    const send = vi.fn(async () => slack.send); // Like the real one: it asks before it looks.
    const find = vi.fn(async (_to: unknown, _id: string, _since: string, mayLook: () => Promise<boolean>) => ((await mayLook()) ? slack.find : { kind: 'stopped' })); const saveMessage = vi.fn(async (..._a: unknown[]) => true)
    const result = await messageOnce({ store: { claimMessage: async () => c, saveMessage, mayAct }, slack: { send, find }, siteUrl: 'https://x.test' } as unknown as RouteDeps)
    expect(saveMessage).toHaveBeenCalledTimes(1); expect(saveMessage.mock.calls[0]![0]).toBe(c)
    return { result, posts: send.mock.calls.length, saved: saveMessage.mock.calls[0]![1] }
  }
  it.each([
    ['sent', { kind: 'sent', ts: '1' }, 1, 'sent', { status: 'sent', ts: '1' }],
    ['stopped', { kind: 'stopped' }, 1, 'not_sent', { status: 'pending', untried: true }],
    ['unsure', { kind: 'unsure', problem: 'x' }, 6, 'unsure', { status: 'unsure', went: 'unsure' }],
    ['busy', { kind: 'retry', problem: 'x', waitSeconds: 500 }, 1, 'not_sent', { status: 'pending', waitSeconds: 500 }],
    ['busy for the sixth time', { kind: 'retry', problem: 'x', waitSeconds: 1 }, 6, 'not_sent', { status: 'needs_person' }],
    ['refused', { kind: 'refused', problem: 'x' }, 1, 'not_sent', { status: 'needs_person', problem: 'x' }],
    ['posted somewhere else', { kind: 'elsewhere', problem: 'x' }, 1, 'elsewhere', { status: 'needs_person', went: 'elsewhere', problem: 'x' }],
  ] as const)('%s', async (_name, send, attempts, result, saved) => {
    const r = await once(claim({ attempts }), { send }); expect(r.result).toBe(result); expect(r.saved).toMatchObject(saved)
  })
  it.each([
    ['found', { kind: 'found', ts: '1' }, {}, { status: 'sent', ts: '1' }],
    ['still not known', { kind: 'unknown', problem: 'x' }, { attempts: 2 }, { status: 'unsure', went: 'unsure' }],
    ['never known', { kind: 'unknown', problem: 'x' }, { attempts: 6 }, { status: 'needs_person', went: 'unsure' }],
    ['not there, and old news', { kind: 'absent' }, { old: true, attempts: 9 }, { status: 'cancelled' }],
    ['not there after every try', { kind: 'absent' }, { attempts: 7 }, { status: 'needs_person' }],
    ['not there after every try, in a channel since changed', { kind: 'absent' }, { attempts: 7, moved: true }, { status: 'needs_person' }],
    ['not in the old channel', { kind: 'absent' }, { attempts: 5, moved: true }, { status: 'pending' }],
    ['not in the old channel, on the sixth try', { kind: 'absent' }, { attempts: 6, moved: true }, { status: 'needs_person' }],
  ] as const)('looked first: %s, so nothing is posted', async (_name, find, over, saved) => {
    const r = await once(claim({ checkFirst: true, ...over }), { find }); expect(r.posts).toBe(0); expect(r.saved).toMatchObject(saved)
  })
  it('never tries a seventh time, however the message got there', async () => {
    for (const checkFirst of [true, false]) for (const attempts of [7, 8, 40]) {
      const r = await once(claim({ attempts, checkFirst }), { find: { kind: 'absent' }, send: { kind: 'sent', ts: '1' } })
      expect(r.posts).toBe(0); expect(r.saved).toMatchObject({ status: 'needs_person' }); expect(r.saved).not.toHaveProperty('went')
    }
    expect((await once(claim({ attempts: 6 }), { send: { kind: 'sent', ts: '1' } })).posts).toBe(1)
  })
  it('does not read the channel once it is switched off, and keeps the message as "cannot tell"', async () => {
    const asked: string[] = []; const r = await once(claim({ checkFirst: true, attempts: 3 }), { find: { kind: 'absent' } }, async (what) => { asked.push(what); return false })
    expect(asked).toEqual(['look']); expect([r.posts, r.result]).toEqual([0, 'unsure']); expect(r.saved).toMatchObject({ status: 'unsure', went: 'unsure', untried: true })
  })
  it('looked first and it is not there: posted once more', async () => {
    const r = await once(claim({ checkFirst: true, attempts: 2 }), { find: { kind: 'absent' }, send: { kind: 'sent', ts: '2' } }); expect(r.posts).toBe(1); expect(r.saved).toEqual({ status: 'sent', ts: '2' })
  })
})

const run = (over: Partial<RunClaim> = {}) => ({ id: 'r', lease: 'l', step: 'plan', attempts: 1, tenantSlug: 'a', businessName: 'A', context: null, planRequestedAt: null, exchange: [], item: { id: 'i', title: 'T', client_text: 'words', client_note: null, kind: 'requirement' }, ...over }) as unknown as RunClaim
const PLAN = { summary: 'Remove all pages', steps: ['Remove'], questions: [], included: true, risk: 'low' as const }
/** Runs one step and returns what it did and saved. Fails the test when nothing, or more than one thing, was saved. */
async function step(c: RunClaim, over: Record<string, unknown> = {}, store: Record<string, unknown> = {}) {
  const saveRun = vi.fn(async (..._a: unknown[]) => true)
  const result = await runOnce({ store: { claimRun: async () => c, mayAct: yes, reservePlan: async () => 'ok', saveRun, ...store }, task: async () => 'done', synthex: { read: async () => ({ status: 'no_profile' }) }, pi: { plan: async () => ({ kind: 'working' }) }, ...over } as unknown as RouteDeps)
  expect(saveRun).toHaveBeenCalledTimes(1); expect(saveRun.mock.calls[0]![0]).toBe(c)
  return { result, saved: saveRun.mock.calls[0]![1] }
}

describe('what is saved after each step', () => {
  it('moves one step at a time', async () => {
    expect(await step(run({ step: 'task' }))).toEqual({ result: 'moved', saved: { step: 'context', status: 'active' } })
    expect(await step(run({ step: 'context' }))).toEqual({ result: 'moved', saved: { step: 'plan', status: 'active', context: { status: 'no_profile' } } })
  })
  it('waits for Pi without using up a try, and tells a person after two hours', async () => {
    expect(await step(run())).toEqual({ result: 'waiting', saved: { step: 'await_plan', status: 'active', waitSeconds: 60 } })
    const asked = '2026-12-30T00:00:00Z'; const at = (h: number) => ({ now: () => Date.parse(asked) + h * 3_600_000 })
    expect((await step(run({ step: 'await_plan', planRequestedAt: asked, attempts: 40 }), at(1.9))).saved).toMatchObject({ status: 'active' })
    expect((await step(run({ step: 'await_plan', planRequestedAt: asked }), at(2.1))).saved).toMatchObject({ status: 'needs_person', problem: 'Pi took too long' })
    // Asked long ago, but Pi never had it until now: that wait was not Pi's.
    expect((await step(run({ planRequestedAt: asked }), at(9))).saved).toEqual({ step: 'await_plan', status: 'active', waitSeconds: 60 })
  })
  it('gives every finished plan to a person, whatever it says and whatever was asked', async () => {
    for (const plan of [PLAN, { ...PLAN, risk: 'high' as const }]) {
      expect(await step(run({ item: { ...run().item, client_text: 'fix typo' } }), { pi: { plan: async () => ({ kind: 'ready', plan }) } })).toEqual({ result: 'needs_person', saved: { step: 'decide', status: 'needs_person', problem: 'plan ready: needs a yes', plan } })
    }
  })
  it('gives Pi every answer beside its question, in order, and the last one only once', async () => {
    const plan = vi.fn(async (..._a: unknown[]) => ({ kind: 'working' }))
    const exchange = [{ kind: 'question' as const, question: 'Which blue?', shown: 'Make it blue', verdict: 'answer' as const, answer: 'Navy' }, { kind: 'review' as const, question: null, shown: 'Use navy on desktop only.', verdict: 'request_changes' as const, answer: 'Darker' },
      { kind: 'question' as const, question: 'How dark?', shown: 'Use navy on desktop only.', verdict: 'answer' as const, answer: 'Nearly black' }, { kind: 'review' as const, question: null, shown: 'Use midnight blue.', verdict: 'accept' as const, answer: null },
      { kind: 'review' as const, question: null, shown: 'Use midnight blue.', verdict: 'accept' as const, answer: 'Lovely' }]
    await step(run({ exchange, item: { ...run().item, client_text: 'Make it blue', client_note: 'Lovely' } }), { pi: { plan } })
    expect(plan.mock.calls[0]![0]).toMatchObject({ clientNote: null, requestText: 'Make it blue\n\nWe asked: Which blue?\nThe client answered: Navy\n\nWe described the work to the client as: Use navy on desktop only.\nThe client checked the finished work and asked for a change: Darker\n\nWe asked: How dark?\nThe client answered: Nearly black\n\nWe described the work to the client as: Use midnight blue.\nThe client checked the finished work and accepted it.\n\nThe client checked the finished work and accepted it: Lovely' })
    await step(run({ item: { ...run().item, client_note: 'only a note' } }), { pi: { plan } })
    expect(plan.mock.calls[1]![0]).toMatchObject({ clientNote: 'only a note', requestText: 'words' })
  })
  it('gives our words again when they go back to being the same as the request', () => {
    const review = (shown: string, answer: string) => ({ kind: 'review' as const, question: null, shown, verdict: 'request_changes' as const, answer })
    expect(requestWords('Swap the photo', [review('Swap the photo and the footer.', 'Leave the footer'), review('Swap the photo', 'You missed part')])).toBe(
      'Swap the photo\n\nWe described the work to the client as: Swap the photo and the footer.\nThe client checked the finished work and asked for a change: Leave the footer\n\nWe described the work to the client as: Swap the photo\nThe client checked the finished work and asked for a change: You missed part')
  })
  it('gives our words before a question too, when they are new', () => {
    expect(requestWords('Make it blue', [{ kind: 'question', question: 'Which one?', shown: 'Use navy.', verdict: 'answer', answer: 'Both' }])).toBe('Make it blue\n\nWe described the work to the client as: Use navy.\nWe asked: Which one?\nThe client answered: Both')
  })
  it('says so when what they were asked was not kept', () => {
    expect(requestWords('Make it blue', [{ kind: 'earlier', question: null, shown: null, verdict: 'answer', answer: 'Not on the home page' }])).toBe('Make it blue\n\nThe client wrote this earlier. What they were asked was not kept: Not on the home page')
    expect(requestWords('Make it blue', [{ kind: 'earlier', question: null, shown: null, verdict: 'accept', answer: null }])).toBe('Make it blue\n\nThe client checked the finished work and accepted it.')
  })
  it('never cuts what was said: too long for Pi goes whole to a person, and uses none of the daily plans', async () => {
    const plan = vi.fn(async () => ({ kind: 'working' })); const reservePlan = vi.fn(async () => 'ok')
    const long = (n: number) => run({ item: { ...run().item, client_text: '\u{1F600}'.repeat(n) } })
    expect((await step(long(4001), { pi: { plan } }, { reservePlan })).saved).toEqual({ step: 'decide', status: 'needs_person', plan: undefined, problem: 'too long for Pi, so there is no plan: read it all and decide' })
    expect(plan).not.toHaveBeenCalled(); expect(reservePlan).not.toHaveBeenCalled()
    await step(long(4000), { pi: { plan } }, { reservePlan }); expect(plan).toHaveBeenCalledTimes(1)
  })
  it('gives a refusal or a missing connection to a person, and waits an hour at the daily limit', async () => {
    expect((await step(run(), { pi: { plan: async () => ({ kind: 'refused', problem: 'no' }) } })).saved).toMatchObject({ status: 'needs_person', problem: 'no' })
    expect((await step(run(), { pi: null })).saved).toMatchObject({ step: 'plan', status: 'needs_person', problem: 'Pi is not connected' })
    const plan = vi.fn(); expect((await step(run(), { pi: { plan } }, { reservePlan: async () => 'limit' })).saved).toMatchObject({ status: 'active', waitSeconds: 3600 }); expect(plan).not.toHaveBeenCalled()
  })
  it('tries again after a fault, later each time, then tells a person', async () => {
    const down = { task: async () => ({ problem: 'down' }) }
    expect(await step(run({ step: 'task', attempts: 1 }), down)).toEqual({ result: 'failed', saved: { step: 'task', status: 'active', waitSeconds: 60, problem: 'task: down', failed: true } })
    expect((await step(run({ step: 'task', attempts: 5 }), down)).saved).toMatchObject({ status: 'active', waitSeconds: 960 })
    expect((await step(run({ step: 'task', attempts: 6 }), down)).saved).toMatchObject({ status: 'needs_person' })
  })
})

describe('a result that could not be saved', () => {
  const no = async () => false
  it('is never counted as progress, for work or for a message', async () => {
    const steps = [[run({ step: 'task' }), {}], [run({ step: 'context' }), {}], [run(), {}], [run(), { pi: null }], [run(), { pi: { plan: async () => ({ kind: 'ready', plan: PLAN }) } }], [run({ step: 'task' }), { task: async () => ({ problem: 'down' }) }]] as const
    for (const [c, over] of steps) {
      const saveRun = vi.fn(no)
      expect(await runOnce({ store: { claimRun: async () => c, mayAct: yes, reservePlan: async () => 'ok', saveRun }, task: async () => 'done', synthex: { read: async () => ({ status: 'no_profile' }) }, pi: { plan: async () => ({ kind: 'working' }) }, ...over } as unknown as RouteDeps)).toBe('stopped')
      expect(saveRun).toHaveBeenCalledTimes(1)
    }
    let work = 1; let news = 1
    const store = { claimRun: async () => (work-- > 0 ? run({ step: 'context' }) : null), claimMessage: async () => (news-- > 0 ? { ...facts, id: 'm', attempts: 1 } : null), mayAct: yes, saveRun: no, saveMessage: no }
    expect(await tick({ siteUrl: 'x', synthex: { read: async () => ({ status: 'no_profile' }) }, slack: { send: async () => ({ kind: 'sent', ts: '1' }) }, store } as unknown as RouteDeps)).toEqual({ steps: 0, stopped: 2, sent: 0, notSent: 0, unsure: 0, elsewhere: 0, failed: 0 })
  })
  it('is written to the database exactly as it is known', async () => {
    const rpc = vi.fn(async (_fn: string, _args: Record<string, unknown>) => ({ data: true, error: null })); const store = routeStore({ rpc }); const c = { id: 'm', lease: 'l' } as never
    await store.saveMessage(c, { status: 'unsure', problem: 'x', waitSeconds: 60, went: 'unsure', untried: true })
    expect(rpc).toHaveBeenLastCalledWith('client_route_save_message', { p_id: 'm', p_lease: 'l', p_status: 'unsure', p_ts: null, p_wait_seconds: 60, p_problem: 'x', p_went: 'unsure', p_untried: true })
    await store.saveMessage(c, { status: 'needs_person', went: 'elsewhere' }); expect(rpc.mock.lastCall![1]).toMatchObject({ p_went: 'elsewhere', p_untried: false })
    await store.saveMessage(c, { status: 'sent', ts: '1.1' }); expect(rpc.mock.lastCall![1]).toMatchObject({ p_status: 'sent', p_ts: '1.1', p_went: 'no' })
    await store.saveRun(c, { step: 'plan', status: 'active', problem: 'x', failed: true, waitSeconds: 5 })
    expect(rpc).toHaveBeenLastCalledWith('client_route_save_run', { p_id: 'm', p_lease: 'l', p_step: 'plan', p_status: 'active', p_wait_seconds: 5, p_context: null, p_plan: null, p_problem: 'x', p_failed: true })
  })
  it('keeps the plan Pi made and what Synthex knew, whole', async () => {
    const rpc = vi.fn(async (fn: string, _args: Record<string, unknown>) => ({ data: fn === 'client_route_reserve_plan' ? 'ok' : true, error: null })); const store = routeStore({ rpc })
    const go = (c: RunClaim) => runOnce({ store: { ...store, claimRun: async () => c }, synthex: { read: async () => ({ status: 'no_profile' }) }, pi: { plan: async () => ({ kind: 'ready', plan: PLAN }) } } as unknown as RouteDeps)
    expect(await go(run())).toBe('needs_person'); expect(rpc).toHaveBeenLastCalledWith('client_route_save_run', { p_id: 'r', p_lease: 'l', p_step: 'decide', p_status: 'needs_person', p_wait_seconds: 0, p_context: null, p_plan: PLAN, p_problem: 'plan ready: needs a yes', p_failed: false })
    expect(await go(run({ step: 'context' }))).toBe('moved'); expect(rpc.mock.lastCall![1]).toMatchObject({ p_step: 'plan', p_context: { status: 'no_profile' }, p_plan: null })
    for (const what of ['run', 'message', 'look'] as const) { await store.mayAct(what, { id: 'i', lease: 'l' }); expect(rpc).toHaveBeenLastCalledWith('client_route_may_act', { p_what: what, p_id: 'i', p_lease: 'l' }) }
  })
})

describe('the stop switch, read again immediately before anything leaves', () => {
  it('posts nothing to Slack when it is switched off during the channel check', async () => {
    let on = true; const s = fakeSlack({ info: () => { on = false; return json({ ok: true, channel: PRIVATE }) } })
    expect(await s.port.send(to, 'm1', message, async () => on)).toEqual({ kind: 'stopped' })
    expect(s.methods()).not.toContain('chat.postMessage')
  })
  it('asks neither Synthex nor Pi, makes no task, and puts the step back exactly as it was', async () => {
    const read = vi.fn(); const plan = vi.fn(); const create = vi.fn(); const db = { rpc: vi.fn() }
    const off = { mayAct: async () => false, reservePlan: async () => 'stopped' }
    for (const s of ['task', 'context', 'plan', 'await_plan'] as const) {
      expect(await step(run({ step: s }), { synthex: { read }, pi: { plan }, task: taskMaker(db as never, {} as never, 'f', create) }, off)).toEqual({ result: 'stopped', saved: { step: s, status: 'active' } })
    }
    for (const f of [read, plan, create, db.rpc]) expect(f).not.toHaveBeenCalled()
  })
  it('does not link a task when it is switched off after the task was made', async () => {
    const answers = [true, false]; const rpc = vi.fn()
    const create = vi.fn(async () => ({ task: { id: 't', external_ref: 'portal-item:i' }, created: true }))
    expect(await taskMaker({ rpc } as never, {} as never, 'f', create as never)({ id: 'i', title: 'T', tenant_slug: 'a', cc_task_id: null } as never, async () => answers.shift()!)).toBe('stopped')
    expect(create).toHaveBeenCalledTimes(1); expect(rpc).not.toHaveBeenCalled()
  })
  it('links the task while it is on, and reports a failed link', async () => {
    const create = (async () => ({ task: { id: 't', external_ref: 'portal-item:i' }, created: true })) as never
    const item = { id: 'i', title: 'T', tenant_slug: 'a', cc_task_id: null } as never
    const rpc = vi.fn(async (): Promise<{ data: unknown; error: { message: string } | null }> => ({ data: 't', error: null }))
    expect(await taskMaker({ rpc }, {} as never, 'f', create)(item, yes)).toBe('done')
    expect(rpc).toHaveBeenCalledWith('portal_team_link_project_task', { p_item_id: 'i', p_task_id: 't' })
    rpc.mockResolvedValueOnce({ data: null, error: { message: 'no' } })
    expect(await taskMaker({ rpc }, {} as never, 'f', create)(item, yes)).toEqual({ problem: expect.stringContaining('no') })
  })
})

describe('the last stop check belongs to the message being posted', () => {
  it('is asked with that message, after the channel check, and is the answer that counts', async () => {
    const seen: unknown[] = []; const s = fakeSlack(); const saved = vi.fn(async (..._a: unknown[]) => true)
    const c = { ...facts, id: 'm7', lease: 'l7', attempts: 1, teamId: 'T1', channelId: 'C1', checkFirst: false, since: '', old: false, moved: false }
    const result = await messageOnce({ store: { claimMessage: async () => c, saveMessage: saved, mayAct: async (what: string, x: { id: string; lease: string }) => { seen.push([what, x.id, x.lease, s.methods()]); return seen.length < 3 } }, slack: s.port, siteUrl: 'https://x.test' } as unknown as RouteDeps)
    expect(seen).toEqual([['message', 'm7', 'l7', []], ['message', 'm7', 'l7', ['auth.test']], ['message', 'm7', 'l7', ['auth.test', 'conversations.info']]])
    expect(s.methods()).not.toContain('chat.postMessage'); expect(result).toBe('not_sent'); expect(saved.mock.calls[0]![1]).toMatchObject({ status: 'pending', untried: true })
  })
})

describe('the words a client sees', () => {
  it.each([
    ['received', 'We have your message about the request you sent on 30 December. A person will look at it. You do not need to do anything yet.', 'Open your portal'],
    ['question', 'We have a question about the request you sent on 30 December. Please answer it in your portal so we can keep going.', 'Answer in your portal'],
    ['agreed', 'The request you sent on 30 December is agreed and is with our team. You do not need to do anything.', 'Open your portal'],
    ['review', 'The request you sent on 30 December is ready for you to check. Please look at it, then accept it or ask for changes.', 'Check it in your portal'],
    ['live', 'The request you sent on 30 December is live, and we have checked it.', 'See what changed'],
  ] as const)('say exactly this for "%s"', (kind, text, label) => {
    expect(clientMessage({ ...facts, kind })).toEqual({ text, button: { label, url: 'https://unite-group.in/portal/project?project=site' } })
    const ours = text.replace('The request you sent', 'The item added to your project').replace('the request you sent', 'the item added to your project')
    expect(clientMessage({ ...facts, kind, sentByClient: false }).text).toBe(ours)
  })
  it('are fixed, and link to the right project', () => {
    for (const kind of MESSAGE_KINDS) {
      const m = clientMessage({ ...facts, kind, projectSlug: 'growth' })
      expect(m.text).not.toMatch(/<|@|undefined|null|Invalid/); expect(m.button.url).toBe('https://unite-group.in/portal/project?project=growth')
    }
  })
  it('say "the request you sent" only about something the client sent', () => {
    for (const kind of MESSAGE_KINDS) {
      expect(clientMessage({ ...facts, kind }).text).toMatch(/the request you sent on 30 December/i)
      expect(clientMessage({ ...facts, kind, sentByClient: false }).text).not.toMatch(/you sent|your request/i)
    }
  })
})

describe('sharing the time', () => {
  const quietly = () => vi.spyOn(console, 'error').mockImplementation(() => {})
  const pass = async (o: { slackMs?: number; stepMs?: number; messageFault?: boolean }) => {
    let clock = 0; const did: string[] = []; let made = 0; const receipts: unknown[] = []
    const send = vi.fn(async (_to: unknown, id: string) => ({ kind: 'sent', ts: `ts-${id}` })); const { claimRun, ...rest } = { claimRun: async () => { did.push('step'); clock += o.stepMs ?? 0; return run({ step: 'context' }) }, mayAct: yes, saveRun: yes, saveMessage: async (c: { id: string }, o: { status: string; ts?: string }) => { receipts.push([c.id, o.status, o.ts]); return true } }
    const result = await tick({
      now: () => clock, siteUrl: 'x', synthex: { read: async () => ({ status: 'no_profile' }) }, pi: null, slack: { send },
      store: { ...rest, claimRun, claimMessage: async () => { did.push('message'); clock += o.slackMs ?? 0; if (o.messageFault) throw new Error('down'); return { ...facts, id: `m${++made}`, attempts: 1 } } },
    } as unknown as RouteDeps, 40_000)
    // What was really handed to Slack and really saved, not what was picked up.
    expect(send.mock.calls.map((c) => c[1])).toEqual(receipts.map((r) => (r as string[])[0])); expect(receipts).toEqual(receipts.map((_, n) => [`m${n + 1}`, 'sent', `ts-m${n + 1}`])); expect(result.sent).toBe(receipts.length)
    return { clock, result, posted: receipts.length, messages: did.filter((d) => d === 'message').length, steps: did.filter((d) => d === 'step').length }
  }
  it('gives the work its turn after one very slow Slack look-up, and Slack its turn before slow work', async () => {
    const slow = await pass({ slackMs: 60_000, stepMs: 5_000 }); expect([slow.messages, slow.posted]).toEqual([1, 1]); expect(slow.steps).toBe(4)
    const both = await pass({ slackMs: 5_000, stepMs: 60_000 }); expect([both.messages, both.posted]).toEqual([4, 4]); expect(both.steps).toBe(1)
  })
  it('counts every message as exactly what is known about it, first to last', async () => {
    const answers = [{ kind: 'sent', ts: '1' }, { kind: 'refused', problem: 'x' }, { kind: 'unsure', problem: 'x' }, { kind: 'elsewhere', problem: 'x' }, { kind: 'unsure', problem: 'x' }, { kind: 'stopped' }, { kind: 'retry', problem: 'x', waitSeconds: 1 }, { kind: 'refused', problem: 'x' }]
    let n = 0
    const result = await tick({ siteUrl: 'x', slack: { send: async () => answers[n++] }, store: { claimRun: async () => null, claimMessage: async () => (n < answers.length ? { ...facts, id: `m${n}`, attempts: 1 } : null), mayAct: yes, saveMessage: yes } } as unknown as RouteDeps)
    expect(result).toEqual({ steps: 0, stopped: 0, sent: 1, notSent: 4, unsure: 2, elsewhere: 1, failed: 0 })
  })
  it('does the work even when messages fail, and reports the fault', async () => {
    const log = quietly(); const r = await pass({ messageFault: true, stepMs: 10_000 }); log.mockRestore()
    expect(r.steps).toBe(2); expect(r.result).toEqual({ steps: 2, stopped: 0, sent: 0, notSent: 0, unsure: 0, elsewhere: 0, failed: 1 })
  })
})

describe('telling a person', () => {
  const alerts = [{ source: 'run', id: '1', until: 'u1', who: '<b>Shop</b>', why: 'A request needs you: x' }]
  const order: string[] = []
  /** 'due' is what may still be told just before the email; 'left' is how many marks had to be left, each time. */
  const db = (list: unknown[] = alerts, due?: unknown[], left: number[] = []) => ({ rpc: vi.fn(async (fn: string, args: Record<string, unknown>) => { order.push(fn); return { data: fn === 'client_route_claim_alerts' ? list : fn === 'client_route_alerts_due' ? (due ?? args.p_told) : left.shift() ?? 0, error: null } }) })
  const send = (over?: () => Promise<string | null>) => vi.fn(async (_: { subject: string; html?: string }) => { order.push('email'); return over ? over() : 'id' })
  beforeEach(() => { order.length = 0; vi.stubEnv('MAILTRAP_API_KEY', 'k') })
  afterEach(() => vi.unstubAllEnvs())
  it('sends exactly one email, then marks exactly what it said', async () => {
    const d = db(); const s = send()
    expect(await tellSomeone(d, s as never)).toBe(1)
    expect(order).toEqual(['client_route_claim_alerts', 'client_route_alerts_due', 'email', 'client_route_alerts_sent'])
    expect(s.mock.calls[0]![0].subject).toBe('1 client thing needs you'); expect(s.mock.calls[0]![0].html).not.toContain('<b>')
    for (const n of [1, 2]) expect(d.rpc.mock.calls[n]![1]).toEqual({ p_told: [{ source: 'run', id: '1', until: 'u1' }] })
    expect(s.mock.calls[0]![0].html).toContain('A request needs you: x [run 1]')
  })
  it('leaves out what may no longer be told, and sends nothing when that is all of it', async () => {
    const two = [alerts[0]!, { ...alerts[0]!, source: 'message', why: 'second' }]; const s = send(); const d = db(two, [{ source: 'message', id: '1', until: 'u1' }])
    expect(await tellSomeone(d, s as never)).toBe(1); expect(s.mock.calls[0]![0].html).toContain('second'); expect(s.mock.calls[0]![0].html).not.toContain('needs you: x'); expect(d.rpc.mock.lastCall![1]).toEqual({ p_told: [{ source: 'message', id: '1', until: 'u1' }] })
    order.length = 0; const none = send(); expect(await tellSomeone(db(two, []), none as never)).toBe(0); expect(none).not.toHaveBeenCalled(); expect(order).toEqual(['client_route_claim_alerts', 'client_route_alerts_due'])
  })
  it('marks again what it had to leave, without a second email', async () => {
    const s = send(); expect(await tellSomeone(db(alerts, undefined, [1, 1]), s as never, 0)).toBe(1); expect(s).toHaveBeenCalledTimes(1); expect(order.filter((x) => x === 'client_route_alerts_sent')).toHaveLength(3)
    order.length = 0; expect(await tellSomeone(db(alerts, undefined, [1, 1, 1, 1]), s as never, 0)).toBe(1); expect(order.filter((x) => x === 'client_route_alerts_sent')).toHaveLength(3)
  })
  it('counts an accepted email with no receipt number as sent', async () => {
    expect(await tellSomeone(db(), send(async () => null) as never)).toBe(1); expect(order.at(-1)).toBe('client_route_alerts_sent')
  })
  it('does not mark it told when the email did not go', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await tellSomeone(db(), send(async () => { throw new Error('down') }) as never)).toBe('failed'); log.mockRestore()
    expect(order).toEqual(['client_route_claim_alerts', 'client_route_alerts_due', 'email'])
  })
  it('tries again to mark what was sent, without sending it again, and says when it may be a repeat', async () => {
    let faults = 2; const s = send(); const d = db([{ ...alerts[0], again: true }]); const real = d.rpc.getMockImplementation()!
    d.rpc.mockImplementation(async (fn, args) => { const r = await real(fn, args); return fn === 'client_route_alerts_sent' && faults-- > 0 ? { data: null, error: { message: 'lost' } } as never : r })
    expect(await tellSomeone(d, s as never, 0)).toBe(1); expect(s).toHaveBeenCalledTimes(1); expect(s.mock.calls[0]![0].html).toContain('We may have told you this already')
    const first = send(); await tellSomeone(db(), first as never); expect(first.mock.calls[0]![0].html).not.toContain('already')
    const log = vi.spyOn(console, 'error').mockImplementation(() => {}); faults = 99; const once = send(); expect(await tellSomeone(d, once as never, 0)).toBe('failed'); expect(once).toHaveBeenCalledTimes(1); log.mockRestore()
  })
  it('sends nothing when there is nothing to say, and takes nothing without an email key', async () => {
    expect(await tellSomeone(db([]), send() as never)).toBe(0); expect(order).toEqual(['client_route_claim_alerts']); order.length = 0
    vi.stubEnv('MAILTRAP_API_KEY', ' '); expect(await tellSomeone(db(), send() as never)).toBe('not_connected'); expect(order).toEqual([])
  })
})

describe('Pi', () => {
  const plan = { summary: 'We will do it.', steps: ['One'], questions: [], included: true, risk: 'low' as const }
  const request = { trackingId: 'id-1', businessName: 'A', kind: 'requirement', requestText: 'x', clientNote: null, context: { status: 'not_connected' as const } }
  const now = 1_800_000_000_000; const ts = String(now / 1000)
  const pi = (body: object, signedFor = 'id-1', key = 'k', at = ts) => piPort('https://pi.test', 'k', (async () => { const t = JSON.stringify(body); return new Response(t, { headers: { 'x-route-timestamp': at, 'x-route-signature': sign(key, at, signedFor, t) } }) }) as typeof fetch, () => now)
  it('takes only an answer signed for this request, now', async () => {
    const good = { tracking_id: 'id-1', status: 'ready', plan }
    expect(await pi(good).plan(request)).toEqual({ kind: 'ready', plan })
    await expect(pi(good, 'id-2').plan(request)).rejects.toThrow('not signed')
    await expect(pi(good, 'id-1', 'other').plan(request)).rejects.toThrow('not signed')
    await expect(pi(good, 'id-1', 'k', String(now / 1000 - 900)).plan(request)).rejects.toThrow('not signed')
    await expect(pi({ ...good, tracking_id: 'id-2' }).plan(request)).rejects.toThrow('different request')
  })
  it('is sent exactly the words, note and client details it is given', async () => {
    let sent = ''; const port = piPort('https://pi.test', 'k', (async (_u: unknown, init: RequestInit) => { sent = String(init.body); const t = JSON.stringify({ tracking_id: 'id-1', status: 'working' }); return new Response(t, { headers: { 'x-route-timestamp': ts, 'x-route-signature': sign('k', ts, 'id-1', t) } }) }) as typeof fetch, () => now)
    expect(await port.plan({ ...request, requestText: 'All of it', clientNote: 'n', context: { status: 'ok', readAt: 'x', profile: { goals: 'g' } } })).toEqual({ kind: 'working' })
    expect(JSON.parse(sent)).toEqual({ tracking_id: 'id-1', business_name: 'A', kind: 'requirement', request_text: 'All of it', client_note: 'n', context: { goals: 'g' } })
  })
  it('signs the same way as the Python side', () => {
    // The same value is pinned in Pi-Dev-Ops tests/test_client_plan_route.py.
    expect(sign('test-key', '1800000000', 'id-1', '{"a":"\u00e9"}')).toBe('7b12805beba4723282138f3deb962348da3291eb27ae57975c60c9c37975b430')
  })
  it('refuses half-formed plans', () => {
    for (const bad of [null, {}, { ...plan, steps: [] }, { ...plan, risk: 'none' }, { ...plan, included: 'yes' }]) expect(readPlan(bad)).toBeNull()
  })
})

describe('keys and client words', () => {
  it('never go to an address that is not https', async () => {
    const fetcher = vi.fn()
    await expect(synthexPort('http://synthex.test', { a: 'k' }, fetcher as never).read('a')).rejects.toThrow('not https')
    await expect(piPort('http://pi.test', 'k', fetcher as never).plan({ trackingId: 't', context: { status: 'not_connected' } } as never)).rejects.toThrow('not https')
    expect(fetcher).not.toHaveBeenCalled()
  })
  it("never use one client's Synthex key for another", async () => {
    const fetcher = vi.fn(); const port = synthexPort('https://s.test', clientKeys('{"client-a":"key-a"}'), fetcher as never)
    for (const other of ['client-b', 'constructor']) expect(await port.read(other)).toEqual({ status: 'not_connected' })
    expect(fetcher).not.toHaveBeenCalled()
  })
  it('refuse the whole Synthex list when any entry is wrong or shared', () => {
    expect(clientKeys('{"a":"k1","b":"k2"}')).toEqual({ a: 'k1', b: 'k2' })
    expect(clientKeys(' {\n "b" : "k2", "10":"k1" } ')).toEqual({ 10: 'k1', b: 'k2' })
    for (const bad of ['{"a":"k1","a":"k2"}', '{"a":"k","b":"k"}', '{"a":"k","b":"k "}', '{"a":" k"}', '{"a":"k\\n"}', '{"a":"k\u00a0"}', '{"a":"k\u00e9"}', '{"a":""}', '{"a":"k","B":"k2"}', '{"a":"k","b":7}', '["k"]', 'nope', '']) expect(clientKeys(bad), bad).toEqual({})
  })
})
