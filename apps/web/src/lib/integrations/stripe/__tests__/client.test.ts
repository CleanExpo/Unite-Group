import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// UNI-3855. The Stripe SDK is replaced by a fake constructor that records the key it was given, so no client ever
// reaches Stripe. Placeholder values only; no real key.
const constructedWith = vi.hoisted(() => [] as string[])
vi.mock('stripe', () => ({
  default: class FakeStripe {
    readonly key: string
    constructor(key: string) {
      this.key = key
      constructedWith.push(key)
    }
  },
}))

const MAIN = 'sk_test_main_account_placeholder'
const CARD = 'rk_test_card_account_placeholder'

// Each test loads a fresh module: both clients are cached per process.
const load = async () => {
  vi.resetModules()
  return import('../client')
}

beforeEach(() => {
  constructedWith.length = 0
  vi.stubEnv('STRIPE_SECRET_KEY', '')
  vi.stubEnv('CARD_STRIPE_SECRET_KEY', '')
})
afterEach(() => vi.unstubAllEnvs())

describe('getCardStripe (Business Card checkout key)', () => {
  it('builds its client from CARD_STRIPE_SECRET_KEY', async () => {
    vi.stubEnv('CARD_STRIPE_SECRET_KEY', CARD)
    vi.stubEnv('STRIPE_SECRET_KEY', MAIN)
    const { getCardStripe } = await load()
    expect((getCardStripe() as unknown as { key: string }).key).toBe(CARD)
    expect(constructedWith).toEqual([CARD])
  })

  it('is null with only the main STRIPE_SECRET_KEY set: that key is another Stripe account, never a fallback', async () => {
    vi.stubEnv('STRIPE_SECRET_KEY', MAIN)
    const { getCardStripe } = await load()
    expect(getCardStripe()).toBeNull()
    vi.stubEnv('CARD_STRIPE_SECRET_KEY', '   ')
    expect((await load()).getCardStripe()).toBeNull()
    expect(constructedWith).toEqual([])
  })

  it('leaves the main client on STRIPE_SECRET_KEY (command centre and webhook)', async () => {
    vi.stubEnv('CARD_STRIPE_SECRET_KEY', CARD)
    vi.stubEnv('STRIPE_SECRET_KEY', MAIN)
    const { getStripe, getCardStripe } = await load()
    expect((getStripe() as unknown as { key: string }).key).toBe(MAIN)
    expect((getCardStripe() as unknown as { key: string }).key).toBe(CARD)
    expect(getCardStripe()).not.toBe(getStripe())
  })
})
