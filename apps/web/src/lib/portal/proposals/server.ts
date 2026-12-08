import 'server-only'

import { hasPrivateAccess } from '@/lib/auth/private-access'
import { createClient, getUser } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'

import { decidePortalAccess, type PortalAccess } from '../changes/access'
import { getPortalOwner } from '../owner'

import type { ProposalsDb } from './service'

// The generated types do not know the proposal tables yet (the migration is a file only), so each client is narrowed to
// the structural slice service.ts uses.

/** The client side: her own session, so the row rules apply. Never the service-role client. */
export async function clientProposalContext(): Promise<{ access: PortalAccess; db: ProposalsDb }> {
  const access = decidePortalAccess(await getPortalOwner())
  const supabase = await createClient()
  return { access, db: supabase as unknown as ProposalsDb }
}

/**
 * The founder side: the founder's user id, checked against the private-access allow-list here as well as in the proxy
 * (a server action is a POST endpoint of its own), then the service-role client. Null when the caller is not the founder.
 */
export async function founderProposalContext(): Promise<{ founderId: string; db: ProposalsDb } | null> {
  const user = await getUser()
  if (!user || !hasPrivateAccess(user)) return null
  return { founderId: user.id, db: createServiceClient() as unknown as ProposalsDb }
}
