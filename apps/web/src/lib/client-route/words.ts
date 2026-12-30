// Every word the client route sends to a client. Fixed text only: no request text, no AI text and no team notes ever
// reach Slack, so nothing private can leak there and nothing a client typed can ping a channel. Each message says one
// thing, says whether the client has to do anything, and links back to the portal, the only place a decision is made.

export const MESSAGE_KINDS = ['received', 'question', 'agreed', 'review', 'live', 'review_ask', 'referral'] as const
export type MessageKind = (typeof MESSAGE_KINDS)[number]

export interface MessageFacts {
  kind: MessageKind
  requestedAt: string | null
  siteUrl: string
  /** Where the client can leave a review. No address set: the message is not sent. */
  reviewUrl: string | null
  referralCode: string
}

const DATE = new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'long', timeZone: 'Australia/Brisbane' })

function requestName(at: string | null): string {
  const time = at ? Date.parse(at) : NaN
  return Number.isFinite(time) ? `the request you sent on ${DATE.format(time)}` : 'your request'
}

export interface ClientMessage { text: string; button: { label: string; url: string } }

export function clientMessage(f: MessageFacts): ClientMessage | null {
  const portal = { label: 'Open your portal', url: `${f.siteUrl}/portal/project` }
  const request = requestName(f.requestedAt)
  switch (f.kind) {
    case 'received':
      return { text: `We have ${request}. We are working out a plan. You do not need to do anything yet.`, button: portal }
    case 'question':
      return { text: `We have a question about ${request}. Please answer it in your portal so we can keep going.`, button: { ...portal, label: 'Answer in your portal' } }
    case 'agreed':
      return { text: `The plan for ${request} is agreed and is with our team. You do not need to do anything.`, button: portal }
    case 'review':
      return { text: `${request.charAt(0).toUpperCase()}${request.slice(1)} is ready for you to check. Please look at it, then accept it or ask for changes. Nothing goes live until you have accepted it.`, button: { ...portal, label: 'Check it in your portal' } }
    case 'live':
      return { text: `${request.charAt(0).toUpperCase()}${request.slice(1)} is live, and we have checked it is working.`, button: { ...portal, label: 'See what changed' } }
    case 'review_ask':
      // Same words for every client, no reward, and no hint about what to say (consumer law and Google's review rules).
      return f.reviewUrl
        ? { text: 'Your work is finished. Would you leave an honest review of working with us, good or bad? It is up to you, and it changes nothing about your service. If you would rather not be asked, tell us in your portal.', button: { label: 'Leave a review', url: f.reviewUrl } }
        : null
    case 'referral':
      return { text: 'If you know another business owner we could help, this is your own link to share. Only share it with people who would want it. From Unite-Group. To stop messages like this, tell us in your portal.', button: { label: 'Your link to share', url: `${f.siteUrl}/grow?ref=${encodeURIComponent(f.referralCode)}` } }
  }
}
