import { founder, load, record } from '@/lib/portal/cycle/pilot'
import { revalidatePath } from 'next/cache'
import { CycleScreen } from './CycleScreen'

export const dynamic = 'force-dynamic'
async function submit(form: FormData) {
  'use server'
  await record(form)
  revalidatePath('/founder/client-cycle')
}
export default async function Page() {
  const owner = await founder()
  const row = await load(owner)
  return <CycleScreen cycle={row.payload} revision={row.revision} submit={submit} />
}
