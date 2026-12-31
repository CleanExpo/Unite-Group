import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import type { ProjectItem, ProjectView } from '@/lib/portal/projects/service'
import { ITEM_STATES } from '@/lib/portal/projects/state'

import { PortalWelcome } from '../portal-welcome'
import { PortalNow, stageOf } from '../portal-now'

const item = (id: string, state: string, group: string) => ({ id, title: `Request ${id}`, state, group, updatedAt: '2026-12-29T02:00:00Z', blockerReason: 'Waiting on your domain provider.' }) as unknown as ProjectItem
const view = (items: ProjectItem[], otherProjects: ProjectView['otherProjects'] = []) => ({ project: { slug: 'site' }, items, waitingOnYou: items.filter((i) => i.group === 'waiting_on_you'), otherProjects }) as unknown as ProjectView

describe('PortalNow', () => {
  it('puts what needs the client first, once', () => {
    render(<PortalNow now={view([item('a', 'awaiting_client_review', 'waiting_on_you'), item('b', 'in_development', 'with_us')])} />)
    expect(screen.getByRole('heading', { name: '1 thing needs you.' })).toBeTruthy()
    expect(screen.getAllByText(/Request a/)).toHaveLength(1)
    expect(screen.getByRole('list', { name: 'Step 3 of 5: Being built' })).toBeTruthy()
  })
  it('says so when nothing needs them, and when the project could not be read', () => {
    const { unmount } = render(<PortalNow now={view([])} />)
    expect(screen.getByText('Nothing needs you right now.')).toBeTruthy(); unmount()
    render(<PortalNow now="unavailable" />)
    expect(screen.getByRole('status').textContent).toMatch(/could not load/)
  })
  it('keeps the setup, proposal and change pages within reach once there is a project', () => {
    render(<PortalWelcome email={null} plan="paid" now={view([])} />)
    for (const href of ['/portal/setup', '/portal/proposal', '/portal/changes']) expect(document.querySelector(`a[href="${href}"]`), href).toBeTruthy()
    expect(screen.queryByText('Your checklist')).toBeNull()
  })
  it('says why a request is blocked instead of showing a stage', () => {
    render(<PortalNow now={view([item('c', 'blocked', 'with_us')])} />)
    expect(screen.getByText('Waiting on your domain provider.')).toBeTruthy()
  })
  it('counts what is waiting in another project, and links to it', () => {
    render(<PortalNow now={view([], [{ slug: 'growth', name: 'Growth', waiting: 2 }, { slug: 'old', name: 'Old', waiting: 0 }])} />)
    expect(screen.getByRole('heading', { name: '2 things need you.' })).toBeTruthy()
    expect(screen.getByRole('link', { name: /Growth: 2 things need you/ }).getAttribute('href')).toBe('/portal/project?project=growth')
    expect(screen.queryByText(/Old/)).toBeNull()
  })
  it('gives every state its own stage, and only a blocked one has none', () => {
    expect(Object.fromEntries(ITEM_STATES.map((state) => [state, stageOf(state)]))).toEqual({
      proposed: 0, clarification_required: 0, approved_scope: 1, ready_for_development: 1, in_development: 2, in_testing: 2, technically_verified: 2,
      awaiting_client_review: 3, client_accepted: 3, approved_for_release: 3, deployed: 3, production_verified: 4, done: 4, blocked: null,
    })
  })
})
