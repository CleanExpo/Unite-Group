import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// --- Supabase service mock: per-table FIFO queues + write capture --------
let responses: Record<string, any[]>
let inserts: Array<{ table: string; payload: any }>
let resolvedTables: string[]

function makeChain(table: string) {
  const next = () => {
    resolvedTables.push(table)
    const queue = responses[table] ?? []
    return queue.shift() ?? { data: null, error: null }
  }
  const b: Record<string, any> = {
    select: vi.fn(),
    eq: vi.fn(),
    order: vi.fn(),
    insert: vi.fn(),
    single: vi.fn(() => Promise.resolve(next())),
    maybeSingle: vi.fn(() => Promise.resolve(next())),
    then(onFulfilled: any, onRejected: any) {
      return Promise.resolve(next()).then(onFulfilled, onRejected)
    },
  }
  b.select.mockReturnValue(b)
  b.eq.mockReturnValue(b)
  b.order.mockReturnValue(b)
  b.insert.mockImplementation((payload: any) => {
    inserts.push({ table, payload })
    return b
  })
  return b
}

const mockFrom = vi.fn((table: string) => makeChain(table))

vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: vi.fn(() => ({ from: mockFrom })),
}))

const { mockNotify, mockSaveNotification } = vi.hoisted(() => ({
  mockNotify: vi.fn(),
  mockSaveNotification: vi.fn(),
}))
vi.mock('@/lib/notifications', () => ({ notify: mockNotify, saveNotification: mockSaveNotification }))

import { POST, maxDuration } from '../route'

function req(body: unknown, headers: Record<string, string> = {}) {
  return new Request('https://app.test/api/leads', {
    method: 'POST',
    body: typeof body === 'string' ? body : JSON.stringify(body),
    headers,
  }) as any
}

const VALID_LEAD = { first_name: 'Jane', email: 'Jane@Example.com' }

describe('POST /api/leads', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockNotify.mockReset().mockResolvedValue({ email: 'sent' })
    vi.unstubAllEnvs()
    vi.stubEnv('FOUNDER_USER_ID', 'founder-1')
    responses = {}
    inserts = []
    resolvedTables = []
  })

  afterEach(() => vi.useRealTimers())

  describe('website intake (UNI-3172)', () => {
    const INTAKE = { ...VALID_LEAD, source: 'website_intake', contact_consent: true, company: 'Sample Cafe' }
    const leadInsert = () => inserts.find((i) => i.table === 'crm_leads')?.payload

    beforeEach(() => {
      responses.crm_leads = [{ data: { id: 'lead-1', captured_at: '2026-11-02T00:00:00Z' }, error: null }]
      mockSaveNotification.mockReset().mockResolvedValue(undefined)
    })

    it('saves source website_intake with only the known answers', async () => {
      const res = await POST(req({
        ...INTAKE,
        intake: { goals: '  More bookings ', budget_band: 'Not sure yet', call_time: 'Yes, in the morning', founder_id: 'attacker', role: 'admin', timeline: 42 },
      }))
      expect(res.status).toBe(201)
      expect(leadInsert().source).toBe('website_intake')
      expect(leadInsert().founder_id).toBe('founder-1')
      expect(leadInsert().additional_data).toEqual({
        contact_consent: true,
        intake: { goals: 'More bookings', budget_band: 'Not sure yet', call_time: 'Yes, in the morning' },
      })
    })

    it('caps a long answer', async () => {
      await POST(req({ ...INTAKE, intake: { goals: 'x'.repeat(5000), socials: 'y'.repeat(500) } }))
      expect(leadInsert().additional_data.intake.goals).toHaveLength(1500)
      expect(leadInsert().additional_data.intake.socials).toHaveLength(256)
    })

    it('keeps the four Google answers and caps the typed ones', async () => {
      await POST(req({ ...INTAKE, intake: {
        ideal_customer: 'a'.repeat(900), recent_jobs: 'b'.repeat(5000), google_traffic: 'Yes, it has dropped', past_seo: 'Not sure' } }))
      expect(leadInsert().additional_data.intake).toEqual({
        ideal_customer: 'a'.repeat(500), recent_jobs: 'b'.repeat(1500), google_traffic: 'Yes, it has dropped', past_seo: 'Not sure' })
    })

    it('drops a choice that is not one of the listed options', async () => {
      await POST(req({ ...INTAKE, intake: { goals: 'More bookings', photos: 'x', google_traffic: 'my own text', past_seo: 'yes', budget_band: '1', timeline: 'now', call_time: 'noon' } }))
      expect(leadInsert().additional_data.intake).toEqual({ goals: 'More bookings' })
    })

    it('never stores half an emoji, whether the cut or the sender made it', async () => {
      await POST(req({ ...INTAKE, first_name: 'Jane \ud83d', message: `${'m'.repeat(3999)}😀`, intake: {
        goals: `${'x'.repeat(1499)}😀`, services: `${'y'.repeat(1498)}😀 more`, socials: '\ude00' } }))
      const lead = leadInsert()
      expect(lead.first_name).toBe('Jane')
      expect(lead.message).toBe('m'.repeat(3999))
      expect(lead.additional_data.intake).toEqual({ goals: 'x'.repeat(1499), services: `${'y'.repeat(1498)}😀` })
      expect(JSON.stringify(lead)).not.toMatch(/\\ud[89a-f]/i)
    })

    it.each(['\ud83d \ude00', '\ud83d', ' \u0000 '])('refuses a name that is blank once unusable characters are removed (%j)', async (first_name) => {
      expect((await POST(req({ ...INTAKE, first_name }))).status).toBe(400)
      expect(inserts).toEqual([])
    })

    it('strips NUL characters, which the database cannot store, from every field', async () => {
      const res = await POST(req({ ...INTAKE, first_name: 'Ja\u0000ne', message: '\u0000', intake: { goals: '\u0000 More\u0000 bookings', services: '\u0000' } }))
      expect(res.status).toBe(201)
      expect(leadInsert()).toMatchObject({ first_name: 'Jane', message: null })
      expect(leadInsert().additional_data.intake).toEqual({ goals: 'More bookings' })
    })

    it.each([[undefined], [false], ['true']])('refuses contact_consent %s and saves nothing', async (consent) => {
      const res = await POST(req({ ...INTAKE, contact_consent: consent }))
      expect(res.status).toBe(400)
      expect(inserts).toEqual([])
      expect(mockSaveNotification).not.toHaveBeenCalled()
    })

    it.each([[null], ['a string'], [['goals']]])('stores no answers for a bad intake value %j', async (intake) => {
      const res = await POST(req({ ...INTAKE, intake }))
      expect(res.status).toBe(201)
      expect(leadInsert().additional_data.intake).toEqual({})
    })

    it('notifies in-app and sends no email alert', async () => {
      await POST(req(INTAKE))
      expect(mockNotify).not.toHaveBeenCalled()
      expect(mockSaveNotification).toHaveBeenCalledExactlyOnceWith('founder-1', 'new_website_intake', {
        message: 'Sample Cafe asked for a new website',
        leadId: 'lead-1',
        businessName: 'Sample Cafe',
        capturedAt: '2026-11-02T00:00:00Z',
      })
    })

    it('never enrols an intake lead in a drip, even with consent and a campaign id', async () => {
      const res = await POST(req({ ...INTAKE, marketing_consent: true, drip_campaign_id: 'camp-1' }))
      expect(await res.json()).toEqual({ id: 'lead-1' })
      expect(mockFrom).not.toHaveBeenCalledWith('drip_campaigns')
      expect(inserts.some((i) => i.table === 'drip_enrollments')).toBe(false)
    })

    it.each([['anything_else'], ['WEBSITE_INTAKE'], [7]])('stores an unknown source %j as website_form', async (source) => {
      const res = await POST(req({ ...VALID_LEAD, source, intake: { goals: 'ignored' } }))
      expect(res.status).toBe(201)
      expect(leadInsert().source).toBe('website_form')
      expect(leadInsert().additional_data).toEqual({})
      expect(mockNotify).toHaveBeenCalledTimes(1)
      expect(mockSaveNotification).not.toHaveBeenCalled()
    })
  })

  it.each(['null', '[]', '"text"', '7'])('refuses a body that is not an object: %s', async (body) => {
    const res = await POST(req(body))
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Invalid JSON body' })
    expect(inserts).toHaveLength(0)
  })

  it('returns 500 when FOUNDER_USER_ID is not configured', async () => {
    vi.stubEnv('FOUNDER_USER_ID', '')
    const res = await POST(req(VALID_LEAD))
    expect(res.status).toBe(500)
  })

  it('returns 400 on invalid JSON', async () => {
    const res = await POST(req('not-json'))
    expect(res.status).toBe(400)
  })

  it('returns 400 when first_name is missing', async () => {
    const res = await POST(req({ email: 'jane@example.com' }))
    expect(res.status).toBe(400)
    expect(await res.json()).toMatchObject({ error: 'first_name is required' })
  })

  it('returns 400 when email is invalid', async () => {
    const res = await POST(req({ first_name: 'Jane', email: 'not-an-email' }))
    expect(res.status).toBe(400)
  })

  it('captures a lead with founder scoping, source, request metadata, and a sanitized CRM timeline event', async () => {
    responses.crm_leads = [{ data: { id: 'lead-1' }, error: null }]

    const res = await POST(
      req(
        {
          ...VALID_LEAD,
          phone: '0400 000 000',
          business_key: 'dr',
          marketing_consent: true,
        },
        { 'x-forwarded-for': '203.0.113.7, 10.0.0.1', 'user-agent': 'vitest' }
      )
    )

    expect(res.status).toBe(201)
    expect(await res.json()).toMatchObject({ id: 'lead-1' })
    const insert = inserts.find((i) => i.table === 'crm_leads')
    expect(insert?.payload).toMatchObject({
      founder_id: 'founder-1',
      first_name: 'Jane',
      email: 'jane@example.com',
      source: 'website_form',
      marketing_consent: true,
      ip_address: '203.0.113.7',
      user_agent: 'vitest',
      additional_data: { business_key: 'dr' },
    })

    const timelineInsert = inserts.find((i) => i.table === 'agent_actions')
    expect(timelineInsert?.payload).toMatchObject({
      source: 'margot',
      action_type: 'crm_timeline_lead_captured',
      status: 'done',
      idea_text: 'Lead captured: Jane via api/leads.',
      client_id: null,
      business_id: null,
      linear_ticket_id: null,
      parent_id: null,
      payload: {
        type: 'lead_captured',
        category: 'lead',
        severity: 'normal',
        actionClass: 'auto',
        actor: 'website_form',
        subjectId: 'lead-1',
        subjectLabel: 'Jane',
        source: 'api/leads',
        summary: 'Lead captured: Jane via api/leads.',
        requiresApproval: false,
        clientSlug: null,
        businessSlug: 'dr',
        metadata: { marketingConsent: true },
      },
    })
    expect(timelineInsert?.payload.payload.metadata).not.toHaveProperty('email')
    expect(timelineInsert?.payload.payload.metadata).not.toHaveProperty('phone')
    expect(timelineInsert?.payload.payload.metadata).not.toHaveProperty('ipAddress')
  })

  it('returns 500 when the insert fails', async () => {
    responses.crm_leads = [{ data: null, error: { message: 'boom' } }]
    const res = await POST(req(VALID_LEAD))
    expect(res.status).toBe(500)
  })

  describe('failure logging carries no undefined and no personal data', () => {
    const PII = 'Jane@Example.com 0400000000 SecretMessage'
    // PostgrestError-shaped: no `name`, personal values in message/details/hint
    const nameless = { message: PII, details: PII, hint: PII, code: 'XX000' }
    const logged = (spy: ReturnType<typeof vi.spyOn>) => spy.mock.calls
    const expectClean = (spy: ReturnType<typeof vi.spyOn>) => {
      const calls = logged(spy)
      expect(calls.length).toBeGreaterThan(0)
      for (const call of calls) {
        expect(call).not.toContain(undefined)
        expect(call).not.toContain(null)
      }
      const text = JSON.stringify(calls)
      for (const value of ['Jane', 'Example.com', '0400000000', 'SecretMessage', 'XX000']) expect(text).not.toContain(value)
    }

    it.each([
      ['an error with no name', { data: null, error: nameless }, 'Error'],
      ['no error and no row', { data: null, error: null }, 'no row returned'],
    ])('insert failure with %s logs a fixed label', async (_label, response, expected) => {
      const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
      responses.crm_leads = [response]
      const res = await POST(req({ ...VALID_LEAD, phone: '0400000000', message: 'SecretMessage' }))
      expect(res.status).toBe(500)
      expectClean(spy)
      expect(spy).toHaveBeenCalledWith('[leads] insert failed:', expected)
    })

    it('keeps a real error name when the error has one', async () => {
      const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
      responses.crm_leads = [{ data: null, error: { ...nameless, name: 'PostgrestError' } }]
      await POST(req(VALID_LEAD))
      expect(spy).toHaveBeenCalledWith('[leads] insert failed:', 'PostgrestError')
      expectClean(spy)
    })

    it('timeline insert failure with a nameless error logs a fixed label', async () => {
      const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
      responses.crm_leads = [{ data: { id: 'lead-1' }, error: null }]
      responses.agent_actions = [{ data: null, error: nameless }]
      const res = await POST(req(VALID_LEAD))
      expect(res.status).toBe(201)
      expectClean(spy)
      expect(spy).toHaveBeenCalledWith('[leads] timeline insert failed:', 'Error')
    })

    it('drip enrol failure with a nameless error logs a fixed label', async () => {
      const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
      responses.crm_leads = [{ data: { id: 'lead-1' }, error: null }]
      responses.drip_campaigns = [{ data: { id: 'camp-1' }, error: null }]
      responses.drip_steps = [{ data: [{ id: 'step-1', step_order: 1 }], error: null }]
      responses.contacts = [
        { data: null, error: null },
        { data: { id: 'c-1', email: 'jane@example.com', first_name: 'Jane', last_name: null }, error: null },
      ]
      responses.drip_enrollments = [{ data: null, error: null }, { data: null, error: nameless }]
      const res = await POST(req({ ...VALID_LEAD, marketing_consent: true, drip_campaign_id: 'camp-1' }))
      expect(res.status).toBe(201)
      expectClean(spy)
      expect(spy).toHaveBeenCalledWith('[leads] drip enroll failed:', 'Error')
    })
  })

  it('creates a contact and enrolls it when drip_campaign_id is provided', async () => {
    responses.crm_leads = [{ data: { id: 'lead-1' }, error: null }]
    responses.drip_campaigns = [{ data: { id: 'camp-1' }, error: null }]
    responses.drip_steps = [{ data: [{ id: 'step-1', step_order: 1 }], error: null }]
    responses.contacts = [
      { data: null, error: null }, // lookup miss
      { data: { id: 'c-1', email: 'jane@example.com', first_name: 'Jane', last_name: null }, error: null }, // create
    ]
    responses.drip_enrollments = [
      { data: null, error: null }, // duplicate check miss
      { data: null, error: null }, // enrollment insert
    ]

    const res = await POST(req({ ...VALID_LEAD, marketing_consent: true, drip_campaign_id: 'camp-1' }))

    expect(res.status).toBe(201)
    expect(await res.json()).toMatchObject({
      id: 'lead-1',
      drip: { enrolled: true, contactId: 'c-1' },
    })
    expect(inserts.find((i) => i.table === 'contacts')?.payload).toMatchObject({
      founder_id: 'founder-1',
      status: 'lead',
      email: 'jane@example.com',
    })
    expect(inserts.find((i) => i.table === 'drip_enrollments')?.payload).toMatchObject({
      founder_id: 'founder-1',
      campaign_id: 'camp-1',
      contact_id: 'c-1',
      status: 'active',
      current_step_order: 1,
    })
  })

  it('still captures the lead when the drip campaign is unknown', async () => {
    responses.crm_leads = [{ data: { id: 'lead-1' }, error: null }]
    responses.drip_campaigns = [{ data: null, error: { message: 'not found' } }]

    const res = await POST(req({ ...VALID_LEAD, marketing_consent: true, drip_campaign_id: 'missing' }))

    expect(res.status).toBe(201)
    expect(await res.json()).toMatchObject({
      id: 'lead-1',
      drip: { enrolled: false, reason: 'campaign_not_found' },
    })
  })

  it('captures the lead but never enrols it in a drip without marketing consent (UNI-2918)', async () => {
    for (const consent of [undefined, false, 'true', 1]) {
      vi.clearAllMocks()
      inserts = []
      responses = { crm_leads: [{ data: { id: 'lead-1' }, error: null }] }
      const body: Record<string, unknown> = { ...VALID_LEAD, drip_campaign_id: 'camp-1' }
      if (consent !== undefined) body.marketing_consent = consent

      const res = await POST(req(body))

      expect(res.status, JSON.stringify(consent)).toBe(201)
      expect(await res.json()).toMatchObject({
        id: 'lead-1',
        drip: { enrolled: false, reason: 'no_marketing_consent' },
      })
      expect(inserts.some((i) => i.table === 'crm_leads')).toBe(true)
      const touched = mockFrom.mock.calls.map(([table]) => table)
      expect(touched).not.toContain('drip_campaigns')
      expect(touched).not.toContain('contacts')
      expect(touched).not.toContain('drip_enrollments')
    }
  })

  it('alerts once only after the lead insert resolves, with the minimal payload', async () => {
    responses.crm_leads = [{ data: { id: 'lead-1', captured_at: '2026-10-24T00:00:00Z' }, error: null }]
    mockNotify.mockImplementation(async (payload) => {
      expect(inserts.filter((row) => row.table === 'crm_leads')).toHaveLength(1)
      expect(resolvedTables).toContain('crm_leads')
      expect(payload).toEqual({
        type: 'new_lead', leadId: 'lead-1', firstName: 'Jane', businessName: 'Example business',
        interests: 'living-card', capturedAt: '2026-10-24T00:00:00Z',
      })
      return { email: 'sent' }
    })
    const response = await POST(req({ ...VALID_LEAD, company: 'Example business', interests: 'living-card' }))
    expect(maxDuration).toBe(30)
    expect(response.status).toBe(201)
    expect(mockNotify).toHaveBeenCalledTimes(1)
  })

  it.each(['rejected', 'failed', 'unconfigured', 'deduped', 'never'])(
    'preserves the exact response and one lead insert when alerts are %s, with and without drip',
    async (outcome) => {
      vi.useFakeTimers()
      for (const withDrip of [false, true]) {
        inserts = []
        responses = { crm_leads: [{ data: { id: 'lead-1' }, error: null }] }
        if (outcome === 'rejected') mockNotify.mockRejectedValue(new Error('provider failure'))
        else if (outcome === 'never') mockNotify.mockImplementation(() => new Promise(() => {}))
        else mockNotify.mockResolvedValue({ email: outcome })
        const pending = POST(req({ ...VALID_LEAD, ...(withDrip ? { drip_campaign_id: 'camp-1' } : {}) }))
        await vi.advanceTimersByTimeAsync(6000)
        const response = await pending
        expect(response.status).toBe(201)
        expect(await response.json()).toEqual({
          id: 'lead-1', ...(withDrip ? { drip: { enrolled: false, reason: 'no_marketing_consent' } } : {}),
        })
        expect(inserts.filter((row) => row.table === 'crm_leads')).toHaveLength(1)
      }
    }, 1000
  )

  it('does not alert on validation or insert failures', async () => {
    await POST(req({ email: 'bad' }))
    responses.crm_leads = [{ data: null, error: { message: 'insert rejected' } }]
    await POST(req(VALID_LEAD))
    expect(mockNotify).not.toHaveBeenCalled()
  })

})
