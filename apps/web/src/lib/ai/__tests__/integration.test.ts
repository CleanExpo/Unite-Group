// src/lib/ai/__tests__/integration.test.ts
// Integration test — verifies the full AI service layer barrel exports and execute flow.

import { describe, it, expect, beforeEach, vi } from 'vitest'

// Provide a fake API key so the client singleton initialises without throwing.
vi.stubEnv('ANTHROPIC_API_KEY', 'test-key-integration')

vi.mock('@anthropic-ai/sdk', () => ({
  default: vi.fn().mockImplementation(() => ({
    messages: {
      create: vi.fn().mockResolvedValue({
        content: [{ type: 'text', text: 'Integration test response' }],
        usage: { input_tokens: 10, output_tokens: 5 },
        model: 'claude-sonnet-4-5-20250929',
      }),
    },
  })),
}))

import {
  // Client
  resetAIClient,
  // Router
  registerCapability,
  execute,
  resetRegistry,
  // Capabilities
  registerAllCapabilities,
  // Cost tracker
  resetUsage,
} from '@/lib/ai'

describe('AI Service Layer Integration', () => {
  beforeEach(() => {
    resetRegistry()
    resetAIClient()
    resetUsage()
  })

  it('full flow: register capabilities, execute ideas, verify response shape', async () => {
    registerAllCapabilities()

    const response = await execute('ideas', {
      messages: [{ role: 'user', content: 'Hello from integration test' }],
      context: { userId: 'test-user' },
    })

    expect(response.content).toBe('Integration test response')
    expect(response.usage.inputTokens).toBe(10)
    expect(response.usage.outputTokens).toBe(5)
    expect(response.model).toBe('claude-sonnet-4-5-20250929')
  })
})
