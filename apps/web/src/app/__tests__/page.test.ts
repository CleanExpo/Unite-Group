import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@supabase/ssr', () => ({
  createServerClient: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
}));

vi.mock('../../lib/supabase/server', () => ({
  getUser: vi.fn(),
}));

vi.mock('@/lib/auth/private-access', () => ({
  hasPrivateAccess: vi.fn((user: { id?: string }) => user?.id === 'founder-123'),
}));

import { redirect } from 'next/navigation';
import { getUser } from '../../lib/supabase/server';
import RootPage from '../page';

describe('root page always shows the landing page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  // Phill 25/10/2026: signed-out visitors see the public Nexus landing page (landing.test.tsx covers its content)
  it('shows unauthenticated users the public landing page instead of redirecting', async () => {
    vi.mocked(getUser).mockResolvedValue(null);

    await expect(RootPage()).resolves.toBeTruthy();
    expect(redirect).not.toHaveBeenCalled();
  });

  // UNI-3756 (Phill 03/12/2026): opening the site address must never drop a visitor into the console.
  // The console keeps its own address (/founder/command-centre) behind sign-in; / is always the landing page.
  it('shows a signed-in founder the public landing page, not the command centre', async () => {
    vi.mocked(getUser).mockResolvedValue({ id: 'founder-123' } as any);

    await expect(RootPage()).resolves.toBeTruthy();
    expect(redirect).not.toHaveBeenCalled();
  });

  it('shows a signed-in business owner the public landing page, not the portal', async () => {
    vi.mocked(getUser).mockResolvedValue({ id: 'owner-456' } as any);

    await expect(RootPage()).resolves.toBeTruthy();
    expect(redirect).not.toHaveBeenCalled();
  });
});
