import { mailtrapFromEmail, sendEmail } from '@/lib/integrations/mailtrap'
import { createInvite } from '@/lib/portal/invites/founder'
import { SITE_URL } from '@/lib/public-site'
import type { createServiceClient } from '@/lib/supabase/service'

import type { WelcomeClaim } from './tick'

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

/** The buyer's welcome: what happens next, and the one code that opens their portal. Tied to their own email address. */
export function welcomeEmail(businessName: string, code: string): { subject: string; text: string; html: string } {
  const paragraphs = [
    `Thank you. We have your payment for ${businessName}, and your portal is ready.`,
    `Open ${SITE_URL}/portal/join and enter this code: ${code}`,
    'The code works once, for this email address, and lasts 14 days. We will never ask for your passwords.',
    'In your portal you can tell us what you need, see where the work is up to, and check everything before it goes live.',
    'Your package renews each month. To cancel it, or if you get stuck, reply to this email.',
  ]
  return { subject: 'Your Unite-Group portal is ready', text: paragraphs.join('\n\n'), html: paragraphs.map((p) => `<p>${escape(p)}</p>`).join('') }
}

/** 'stopped' when the route was switched off first: nothing was sent. mayAct is asked immediately before the email goes. */
export async function sendWelcome(
  db: ReturnType<typeof createServiceClient>, founderId: string, c: WelcomeClaim, mayAct: () => Promise<boolean>,
): Promise<'sent' | 'stopped'> {
  if (!process.env.MAILTRAP_API_KEY?.trim()) throw new Error('email is not connected')
  const invite = await createInvite(db, { tenantSlug: c.tenantSlug, boundEmail: c.email, expiryDays: 14 }, founderId)
  if (!invite.ok) throw new Error('could not make the invite')
  const mail = welcomeEmail(c.businessName, invite.code)
  if (!(await mayAct())) return 'stopped'
  // An error is thrown when the email was not taken. No receipt number is not an error: it was taken.
  await sendEmail({ to: { email: c.email }, from: { email: mailtrapFromEmail(), name: 'Unite-Group' }, ...mail, categories: ['client-welcome'] })
  return 'sent'
}
