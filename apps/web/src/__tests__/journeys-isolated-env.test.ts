// The journey tests send real forms. The server they start must not see this machine's keys, or a test could email a
// real person (UNI-4175).
import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { isolatedEnv } from '../../e2e/journeys/isolated-env'

describe('isolatedEnv', () => {
  const host = { PATH: '/bin', HOME: '/home/x', SOME_MAIL_KEY: 'a', ANY_FUTURE_SERVICE: 'b', NEXT_PUBLIC_APP_URL: 'https://real.example' }

  it('blanks every host value that is not needed to start Node', () => {
    const env = isolatedEnv(host, {})
    expect(env.SOME_MAIL_KEY).toBe('')
    expect(env.ANY_FUTURE_SERVICE).toBe('')
    expect(env.NEXT_PUBLIC_APP_URL).toBe('')
    expect(env.PATH).toBe('/bin')
    expect(env.HOME).toBe('/home/x')
  })

  it('uses the test value where one is given', () => {
    expect(isolatedEnv(host, { NEXT_PUBLIC_APP_URL: 'https://verification.invalid' }).NEXT_PUBLIC_APP_URL).toBe('https://verification.invalid')
  })

  it('is what the web server gets, and only this machine can reach it', () => {
    const config = readFileSync('e2e/journeys/playwright.config.ts', 'utf8')
    expect(config).toContain('env: isolatedEnv(process.env, {')
    expect(config).toContain('next start -H 127.0.0.1')
    expect(config).toContain('refuseEnvFiles(APP_DIR)')
  })
})
