// src/store/__tests__/ui.test.ts
// @vitest-environment jsdom
import { useUIStore } from '../ui'

beforeEach(() => {
  useUIStore.setState({ sidebarOpen: true, expandedBusinesses: [], theme: 'dark', commandBarOpen: false })
})

describe('commandBar', () => {
  it('commandBarOpen is excluded from persisted state', () => {
    const partialised = useUIStore.persist.getOptions().partialize?.(useUIStore.getState())
    expect(partialised).not.toHaveProperty('commandBarOpen')
  })
})
