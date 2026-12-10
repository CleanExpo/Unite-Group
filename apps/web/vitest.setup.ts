import '@testing-library/jest-dom';
import { vi } from 'vitest';

// Public pages load Instrument Sans via next/font; Vitest has no next/font transform.
vi.mock('next/font/google', () => ({
  Fraunces: () => ({ variable: '--font-fraunces', className: 'font-fraunces-mock' }),
  Manrope: () => ({ variable: '--font-manrope', className: 'font-manrope-mock' }),
  JetBrains_Mono: () => ({ variable: '--font-jetbrains-mono', className: 'font-jetbrains-mono-mock' }),
}));

// UNI-3871: the public fonts are self-hosted (src/app/public-display-fonts.ts) and load through
// next/font/local, which Vitest cannot transform either. Echo each call's CSS variable back.
vi.mock('next/font/local', () => ({
  default: (options: { variable?: string }) => ({
    variable: options?.variable ?? '',
    className: 'font-local-mock',
    style: { fontFamily: 'font-local-mock' },
  }),
}));

// Voice mission provenance is an HMAC keyed on a server-side secret, and
// verification fails closed when the key is absent — a mission that cannot be
// proved authentic is never admitted to an execution lane. Tests therefore need
// a key present, or every voice mission would be refused for the wrong reason
// and the suites would stop testing what they claim to test.
//
// A fixed, obviously-fake test key. It must never match a real one: the whole
// point of the secret is that only the application environment holds it.
// mission-provenance-forgery.test.ts deliberately unsets it to prove the closed
// direction still holds.
process.env.MISSION_PROVENANCE_SECRET ??= 'test-mission-provenance-key-not-a-real-secret';
