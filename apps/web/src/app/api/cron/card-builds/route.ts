import { NextRequest, NextResponse } from 'next/server'

import { repairUnbuiltCards } from '@/lib/cards/card-build'
import { assertCronAuth } from '@/lib/cron-auth'
import { createServiceClient } from '@/lib/supabase/service'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

/** Every 15 minutes: build the CRM client and draft card for any paid order whose intake is stored but whose card is not. */
export async function GET(request: NextRequest) {
  const denied = assertCronAuth(request)
  if (denied) return denied
  try {
    return NextResponse.json(await repairUnbuiltCards(createServiceClient()))
  } catch (err) {
    console.error('[cron/card-builds]', err instanceof Error ? err.message : err)
    return NextResponse.json({ error: 'Card build run failed' }, { status: 500 })
  }
}
