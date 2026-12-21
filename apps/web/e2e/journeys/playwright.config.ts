import path from 'node:path'

import { defineConfig, devices } from '@playwright/test'

import { VISUAL_ENV } from '../../playwright.visual.config'
import { isolatedEnv, refuseEnvFiles } from './isolated-env'

/**
 * Whole customer journeys on desktop, tablet and phone (UNI-4175, full-journey-audit skill).
 *
 *   npx playwright test -c e2e/journeys/playwright.config.ts
 *
 * No real Supabase, Stripe, email or network: the app talks to e2e/journeys/stand-in-store.mjs. It serves the production
 * build. JOURNEYS_SKIP_BUILD=1 serves the existing .next build, only after a build made by this config (another config
 * inlines a different NEXT_PUBLIC_SUPABASE_URL). JOURNEYS_REUSE=1 uses servers already running from this config.
 * AUDIT_EVIDENCE_DIR=<folder> also saves one screenshot per matrix cell.
 */
const STORE_PORT = 54397 // 54399 is the card config's
const WEB_PORT = 3017 // 3013 visual, 3014 card
const FAKE_KEY = 'fake-test-key-'.padEnd(60, 'x') // passes the env-guard length floor; not a real key
const APP_DIR = path.resolve(__dirname, '../..')
const build = process.env.JOURNEYS_SKIP_BUILD === '1' ? '' : 'pnpm run build && '
refuseEnvFiles(APP_DIR)
const reuseExistingServer = process.env.JOURNEYS_REUSE === '1'

export default defineConfig({
  testDir: __dirname,
  testMatch: '*.spec.ts',
  outputDir: path.join(APP_DIR, 'test-results/journeys'),
  fullyParallel: true,
  forbidOnly: true,
  workers: 3,
  retries: 0,
  reporter: [['list']],
  timeout: 90_000,
  expect: { timeout: 15_000 },
  use: { baseURL: `http://localhost:${WEB_PORT}`, locale: 'en-AU', timezoneId: 'Australia/Brisbane' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'tablet', use: { ...devices['Desktop Chrome'], viewport: { width: 768, height: 1024 }, hasTouch: true } },
    { name: 'phone', use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
  ],
  webServer: [
    {
      command: 'node e2e/journeys/stand-in-store.mjs',
      cwd: APP_DIR,
      url: `http://127.0.0.1:${STORE_PORT}/__health`,
      env: isolatedEnv(process.env, { STAND_IN_PORT: String(STORE_PORT) }),
      reuseExistingServer,
      timeout: 15_000,
    },
    {
      command: `${build}pnpm exec next start -H 127.0.0.1 -p ${WEB_PORT}`,
      cwd: APP_DIR,
      url: `http://localhost:${WEB_PORT}/contact`,
      reuseExistingServer,
      timeout: 900_000,
      env: isolatedEnv(process.env, {
        ...VISUAL_ENV, // placeholder build env, never live secrets
        NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${STORE_PORT}`,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: FAKE_KEY,
        SUPABASE_SERVICE_ROLE_KEY: FAKE_KEY,
        CARD_ENQUIRY_RECEIPT_ENABLED: '1',
      }),
    },
  ],
})
