// src/lib/navigation/founder-nav.ts
//
// UNI-2341 — single nav manifest for the founder shell. SidebarNav renders the
// grouped form; CommandBar (global ⌘K) derives its jump list from the same
// data, so the two can never drift again (CommandBar was missing 12 of 26
// destinations when they were maintained as separate hardcoded arrays).

import type { LucideIcon } from 'lucide-react'
import { BookOpen, Columns2, Lock, FileText, ClipboardCheck, Scale, Share2, FlaskConical, Users, Settings, Receipt, Mail, CalendarDays, Brain, Sparkles, BarChart2, Megaphone, ScrollText, Building2, Library, Command, Bot, NotebookText, GitPullRequest, TrendingUp, Clapperboard, Radar, Timer, SquareKanban, MessagesSquare, FolderOpen, Inbox, CreditCard } from 'lucide-react'

export interface FounderNavItem {
  href: string
  label: string
  icon: LucideIcon
}

export interface FounderNavGroup {
  collapsible?: boolean
  label: string | null
  items: readonly FounderNavItem[]
}

export const FOUNDER_NAV_GROUPS = [
  {
    label: null,
    items: [
      { href: '/founder/command-centre', label: 'Mission Control',  icon: Command },
      { href: '/founder/inbox',          label: 'Inbox',           icon: Inbox },
      { href: '/founder/agents',         label: 'Agents',          icon: Radar },
      { href: '/founder/chat',           label: 'Chat',            icon: MessagesSquare },
      { href: '/founder/nexus',          label: 'PR Approvals',    icon: GitPullRequest },
    ],
  },
  {
    label: 'Weekly Tasks',
    collapsible: true,
    items: [
      { href: '/founder/weekly-tasks/margot', label: 'Margot campaign review', icon: CalendarDays },
    ],
  },
  {
    label: 'Money',
    collapsible: true,
    items: [
      { href: '/founder/bookkeeper', label: 'Bookkeeper', icon: BookOpen },
      { href: '/founder/xero',       label: 'Xero',       icon: Receipt },
      { href: '/founder/invoices',   label: 'Invoices',   icon: ScrollText },
      { href: '/founder/approvals',  label: 'Approvals',  icon: ClipboardCheck },
    ],
  },
  {
    label: 'Pipeline',
    collapsible: true,
    items: [
      { href: '/founder/kanban',        label: 'Kanban',        icon: Columns2 },
      { href: '/founder/kanban/own',    label: 'My Board',      icon: SquareKanban },
      { href: '/founder/opportunities', label: 'Opportunities', icon: TrendingUp },
      { href: '/founder/contacts',      label: 'Contacts',      icon: Users },
      { href: '/founder/card-orders',   label: 'Card orders',   icon: CreditCard },
      { href: '/founder/email',    label: 'Email',    icon: Mail },
      { href: '/founder/calendar', label: 'Calendar', icon: CalendarDays },
    ],
  },
  {
    label: 'Growth',
    collapsible: true,
    items: [
      { href: '/founder/social',      label: 'Social',      icon: Share2 },
      { href: '/founder/campaigns',   label: 'Campaigns',   icon: Megaphone },
      { href: '/founder/brand-video', label: 'Brand Video', icon: Clapperboard },
      { href: '/founder/analytics',   label: 'Analytics',   icon: BarChart2 },
      { href: '/founder/site-analytics', label: 'Site Analytics', icon: BarChart2 },
      { href: '/founder/experiments', label: 'Experiments', icon: FlaskConical },
    ],
  },
  {
    label: 'Advisory',
    collapsible: true,
    items: [
      { href: '/founder/advisory',  label: 'Advisory',  icon: Scale },
      { href: '/founder/strategy',  label: 'Strategy',  icon: Brain },
      { href: '/founder/boardroom', label: 'Boardroom', icon: Building2 },
    ],
  },
  {
    label: 'Knowledge',
    collapsible: true,
    items: [
      { href: '/founder/notes',             label: 'Notes',             icon: FileText },
      { href: '/founder/content',           label: 'Content',           icon: FolderOpen },
      { href: '/founder/knowledge-console', label: 'Knowledge Console', icon: Library },
      { href: '/founder/wiki',              label: 'Wiki',              icon: NotebookText },
      { href: '/founder/pi',                label: 'Pi',                icon: Bot },
      { href: '/founder/skills',            label: 'Skills',            icon: Sparkles },
    ],
  },
  {
    label: 'System',
    collapsible: true,
    items: [
      { href: '/founder/schedule', label: 'Schedule', icon: Timer },
      { href: '/founder/vault',    label: 'Vault',    icon: Lock },
      { href: '/founder/settings', label: 'Settings', icon: Settings },
    ],
  },
] as const

/** Flat ordered list of every founder nav destination. */
export const FOUNDER_NAV_ITEMS: readonly FounderNavItem[] = FOUNDER_NAV_GROUPS.flatMap((g) => [...g.items])

/** Prefer a nested destination over its parent, and never match a partial segment. */
export function getActiveFounderNavHref(pathname: string): string | undefined {
  return FOUNDER_NAV_ITEMS.reduce<string | undefined>((active, item) => {
    const matches = pathname === item.href || pathname.startsWith(`${item.href}/`)
    return matches && (!active || item.href.length > active.length) ? item.href : active
  }, undefined)
}
