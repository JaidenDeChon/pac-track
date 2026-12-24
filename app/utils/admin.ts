import type { AdminActivity, AdminOverview, PositionKind } from '#shared/types/admin'
import { formatDate } from './format'

export interface AdminTab {
  key: keyof AdminOverview | 'overview' | 'activity'
  label: string
  to: string
}

/** Tabs of the admin pages. Shown only once signed in; nothing in the reader's navigation links here. */
export const ADMIN_TABS: AdminTab[] = [
  { key: 'overview', label: 'Overview', to: '/admin' },
  { key: 'suggestions', label: 'Suggestions', to: '/admin/suggestions' },
  { key: 'records', label: 'Records', to: '/admin/records' },
  { key: 'matches', label: 'Donor matches', to: '/admin/matches' },
  { key: 'positions', label: 'Positions', to: '/admin/positions' },
  { key: 'activity', label: 'Activity', to: '/admin/activity' }
]

export const QUEUE_LABELS: Record<AdminActivity['queue'], string> = {
  suggestions: 'Suggestions',
  records: 'Records under review',
  matches: 'Donor matches',
  reports: 'Reports of a bad merge',
  positions: 'Positions and summaries'
}

/** What waits on a tab: donor matches also holds the reports about them. */
export function tabCount(overview: AdminOverview | null, key: AdminTab['key']): number {
  if (!overview || key === 'overview' || key === 'activity') return 0
  return overview[key].waiting + (key === 'matches' ? overview.reports.waiting : 0)
}

export const SUGGESTION_KIND_LABELS: Record<string, string> = {
  tag: 'Position',
  error: 'Error report',
  bad_merge: 'Bad merge',
  wrong_person: 'Wrong person',
  logo: 'Logo removal',
  response: 'Response from an official or campaign'
}
export const DOUBT_REASON_LABELS: Record<string, string> = {
  party_differs: 'Party differs',
  listed_on_thin_evidence: 'Limited evidence'
}
export const POSITION_KIND_LABELS: Record<PositionKind, string> = {
  tag: 'Position',
  bill_summary: 'Bill summary',
  stated_reason: 'Stated reason'
}
export const SOURCE_KIND_LABELS: Record<string, string> = {
  crs_summary: 'CRS summary',
  cbo_estimate: 'CBO estimate'
}
const STATUS_WORDS: Record<string, string> = {
  new: 'Waiting',
  open: 'Waiting',
  proposed: 'Waiting',
  pending: 'Waiting',
  active: 'Merged',
  rejected: 'Rejected',
  reverted: 'Merge undone',
  confirmed: 'Same person',
  wrong: 'Different person',
  reopened: 'Put back in the queue',
  agent_confirmed: 'Confirmed by the source check',
  agent_not_found: 'Not found by the source check'
}

/** "press_release" -> "Press release", for values with no label of their own. */
export function plainLabel(value: string): string {
  const words = value.replace(/_/g, ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export const statusLabel = (status: string) => STATUS_WORDS[status] ?? plainLabel(status)

const WAITING = new Set(['new', 'open', 'proposed', 'pending'])

/** What a decision did, for the activity list: going back to a waiting status reads as such, and "rejected" keeps donor records apart. */
export function decisionLabel(a: Pick<AdminActivity, 'queue' | 'to'>): string {
  if (WAITING.has(a.to)) return 'Put back in the queue'
  if (a.queue === 'matches' && a.to === 'rejected') return 'Kept apart'
  return statusLabel(a.to)
}

/** A link from a reader or a source, or null when it is not a web address. */
export function webUrl(url: string | null | undefined): string | null {
  if (!url) return null
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : null
  } catch {
    return null
  }
}

/** A page on this site, such as "/officials/x"; not "//host", which is another site. */
export const isSitePath = (url: string) => /^\/(?![/\\])/.test(url)

const ISO_DAY_LENGTH = 10
/** A timestamp or date as a day: "Dec 20, 2026". */
export const formatDay = (iso: string) => formatDate(iso.slice(0, ISO_DAY_LENGTH))

/** A matching rule's weight with its sign: "+0.20", "−0.10". */
export const signedWeight = (weight: number) => `${weight < 0 ? '−' : '+'}${Math.abs(weight).toFixed(2)}`
