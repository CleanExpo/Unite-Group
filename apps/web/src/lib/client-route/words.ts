// Every word the client route sends to a client. Fixed text only: no request text, no AI text and no team notes ever
// reach Slack, so nothing private can leak there and nothing a client typed can ping a channel. Each message says one
// thing, says whether the client has to do anything, and links back to the portal, the only place a decision is made.

import { projectPath } from '@/lib/portal/paths'

export const MESSAGE_KINDS = ['received', 'question', 'agreed', 'review', 'live'] as const
export type MessageKind = (typeof MESSAGE_KINDS)[number]

export interface MessageFacts {
  kind: MessageKind
  /** True only for the client's own portal request. Work our team or a tool added is never called "the request you sent". */
  sentByClient: boolean
  addedAt: string
  siteUrl: string
  projectSlug: string
}

const DATE = new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'long', timeZone: 'Australia/Brisbane' })

function nameOf(f: MessageFacts): string {
  const time = Date.parse(f.addedAt)
  const on = Number.isFinite(time) ? ` on ${DATE.format(time)}` : ''
  return f.sentByClient ? `the request you sent${on}` : `the item added to your project${on}`
}

export interface ClientMessage { text: string; button: { label: string; url: string } }

export function clientMessage(f: MessageFacts): ClientMessage {
  const url = `${f.siteUrl}${projectPath(f.projectSlug)}`
  const it = nameOf(f)
  const It = it.charAt(0).toUpperCase() + it.slice(1)
  switch (f.kind) {
    case 'received':
      return { text: `We have your message about ${it}. A person will look at it. You do not need to do anything yet.`, button: { label: 'Open your portal', url } }
    case 'question':
      return { text: `We have a question about ${it}. Please answer it in your portal so we can keep going.`, button: { label: 'Answer in your portal', url } }
    case 'agreed':
      return { text: `${It} is agreed and is with our team. You do not need to do anything.`, button: { label: 'Open your portal', url } }
    case 'review':
      return { text: `${It} is ready for you to check. Please look at it, then accept it or ask for changes.`, button: { label: 'Check it in your portal', url } }
    case 'live':
      return { text: `${It} is live, and we have checked it.`, button: { label: 'See what changed', url } }
  }
}
