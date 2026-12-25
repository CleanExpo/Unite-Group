import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/client', () => ({ createClient: () => ({}) }))
vi.mock('@/lib/command-centre/realtime', () => ({ subscribeToQueue: () => () => undefined }))

import { QueueBoard } from './QueueBoard'

const task = {
  id: 'task-1', title: 'Tidy the parts list', objective: 'Sort it by name', status: 'queued', priority: 'P2',
  risk_level: 'low', origin: 'founder', project_key: null, updated_at: '2026-12-25T00:00:00.000Z',
}

function response(body: unknown, status = 200): Response {
  return { ok: status < 400, status, json: async () => body } as Response
}

/** Opens the lane and returns queries over its row. */
async function openLane(status: string) {
  const lane = await screen.findByTestId(`queue-lane-${status}`)
  fireEvent.click(lane.querySelector('summary')!)
  return within(lane)
}

afterEach(() => vi.restoreAllMocks())

describe('QueueBoard approval state', () => {
  it.each([
    ['queued', 'approve', 'Approval not saved', 'Approve again'],
    ['failed', 'reject', 'Decision not saved', 'Reject again'],
    ['blocked', 'defer', 'Decision not saved', 'Defer again'],
  ])('marks a held %s task and offers one button that repeats %s', async (status, decision, label, button) => {
    const posts: unknown[] = []
    vi.spyOn(global, 'fetch').mockImplementation(async (_input, init) => {
      if (init?.method !== 'POST') return response({ tasks: [{ ...task, status, approvalState: { state: 'held', decision } }] })
      posts.push(JSON.parse(String(init.body)))
      return response({}, 201)
    })
    render(<QueueBoard />)
    const lane = await openLane(status)

    expect(lane.getByText(label)).toBeTruthy()
    expect(lane.queryByRole('button', { name: 'Start' })).toBeNull()
    fireEvent.click(lane.getByRole('button', { name: button }))
    await waitFor(() => expect(posts).toEqual([{ decision }]))
  })

  it('offers Start for a saved approval, with no warning', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValue(response({ tasks: [{ ...task, approvalState: { state: 'saved', decision: 'approve' } }] }))
    render(<QueueBoard />)
    const lane = await openLane('queued')
    expect(lane.getByRole('button', { name: 'Start' })).toBeTruthy()
    expect(lane.queryByText(/not saved|unknown/i)).toBeNull()
    expect(lane.queryByRole('button', { name: /again/ })).toBeNull()
  })

  it('says the approval is unknown, and offers neither button, when it could not be checked', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValue(response({ tasks: [{ ...task, approvalState: { state: 'unknown', decision: 'approve' } }] }))
    render(<QueueBoard />)
    const lane = await openLane('queued')
    expect(lane.getByText('Approval status unknown')).toBeTruthy()
    expect(lane.queryByRole('button', { name: 'Start' })).toBeNull()
    expect(lane.queryByRole('button', { name: /again/ })).toBeNull()
  })

  it('shows every held task, past the lane limit, so each can be approved again', async () => {
    const saved = Array.from({ length: 9 }, (_, n) => ({ ...task, id: `saved-${n}`, title: `Saved ${n}`, approvalState: { state: 'saved', decision: 'approve' } }))
    const held = ['held-1', 'held-2'].map((id) => ({ ...task, id, title: id, approvalState: { state: 'held', decision: 'approve' } }))
    vi.spyOn(global, 'fetch').mockResolvedValue(response({ tasks: [...saved, ...held] }))
    render(<QueueBoard />)
    const lane = await openLane('queued')
    expect(lane.getAllByRole('button', { name: 'Approve again' })).toHaveLength(2)
    expect(lane.queryByText('Saved 8')).toBeNull()
  })

  it('after a failed save, keeps the message and shows the held row with a working repeat button', async () => {
    let moved = false
    const message = 'The task is approved, but the approval record did not save.'
    vi.spyOn(global, 'fetch').mockImplementation(async (_input, init) => {
      if (init?.method === 'POST') {
        moved = true
        return response({ error: message, code: 'decision_not_saved' }, 500)
      }
      return response({
        tasks: [moved ? { ...task, approvalState: { state: 'held', decision: 'approve' } } : { ...task, status: 'awaiting_approval' }],
      })
    })
    render(<QueueBoard />)
    const waiting = await openLane('awaiting_approval')
    fireEvent.click(waiting.getAllByRole('button', { name: 'Approve' })[0])

    const lane = await openLane('queued')
    expect(screen.getByRole('alert').textContent).toBe(message)
    await waitFor(() => expect((lane.getByRole('button', { name: 'Approve again' }) as HTMLButtonElement).disabled).toBe(false))
  })
})
