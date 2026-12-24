/**
 * Review queues and the decisions an admin can make in each. public.review_move_allowed
 * (supabase/migrations/20261224050000_admin_review.sql) enforces the same moves; test/db/admin-review.test.ts
 * keeps the two in step.
 */
export const DECISION_QUEUES = ['suggestions', 'records', 'matches', 'reports', 'tag', 'bill_summary', 'stated_reason'] as const
export type DecisionQueue = typeof DECISION_QUEUES[number]

export interface ReviewMove {
  to: string
  /** Button label. */
  label: string
  /** What the toast says once it is done. */
  done: string
  icon: string
  /** The move that settles the item the way the pipeline proposes; drawn as the main button. */
  main?: boolean
  /** Takes a decision back. */
  undo?: boolean
}

const reopen = (to: string): ReviewMove => ({ to, label: 'Put back in the queue', done: 'Put back in the queue', icon: 'i-lucide-undo-2', undo: true })

const POSITION_MOVES: Record<string, ReviewMove[]> = {
  pending: [
    { to: 'approved', label: 'Approve and publish', done: 'Approved and published', icon: 'i-lucide-check', main: true },
    { to: 'rejected', label: 'Reject', done: 'Rejected', icon: 'i-lucide-x' }
  ],
  approved: [{ to: 'retired', label: 'Retire', done: 'Retired', icon: 'i-lucide-archive' }],
  rejected: [reopen('pending')],
  retired: [reopen('pending')]
}

const REPORT_REOPEN: Record<string, ReviewMove[]> = { declined: [reopen('new')], duplicate: [reopen('new')] }

export const REVIEW_MOVES: Record<DecisionQueue, Record<string, ReviewMove[]>> = {
  suggestions: {
    new: [
      { to: 'accepted', label: 'Accept', done: 'Accepted', icon: 'i-lucide-check', main: true },
      { to: 'declined', label: 'Decline', done: 'Declined', icon: 'i-lucide-x' },
      { to: 'duplicate', label: 'Duplicate', done: 'Marked duplicate', icon: 'i-lucide-copy' }
    ],
    accepted: [reopen('new')],
    ...REPORT_REOPEN
  },
  records: {
    open: [
      { to: 'confirmed', label: 'Same person', done: 'Link confirmed', icon: 'i-lucide-check', main: true },
      { to: 'wrong', label: 'Different person', done: 'Link marked wrong', icon: 'i-lucide-x' }
    ],
    confirmed: [reopen('open')],
    wrong: [reopen('open')]
  },
  matches: {
    proposed: [
      { to: 'active', label: 'Merge', done: 'Records merged', icon: 'i-lucide-merge', main: true },
      { to: 'rejected', label: 'Keep apart', done: 'Records kept apart', icon: 'i-lucide-split' }
    ],
    active: [{ to: 'reverted', label: 'Undo merge', done: 'Merge undone', icon: 'i-lucide-split' }],
    rejected: [reopen('proposed'), { to: 'active', label: 'Merge', done: 'Records merged', icon: 'i-lucide-merge' }],
    reverted: [reopen('proposed'), { to: 'active', label: 'Merge again', done: 'Records merged', icon: 'i-lucide-merge' }]
  },
  reports: {
    new: [
      { to: 'declined', label: 'Decline report', done: 'Report declined', icon: 'i-lucide-x' },
      { to: 'duplicate', label: 'Duplicate', done: 'Marked duplicate', icon: 'i-lucide-copy' }
    ],
    ...REPORT_REOPEN
  },
  tag: POSITION_MOVES,
  bill_summary: POSITION_MOVES,
  stated_reason: POSITION_MOVES
}

export const movesFrom = (queue: DecisionQueue, status: string): ReviewMove[] => REVIEW_MOVES[queue][status] ?? []

/** The move that takes `to` back to `from`, for the Undo button on the toast; null when there is none. */
export function undoMove(queue: DecisionQueue, from: string, to: string): ReviewMove | null {
  return movesFrom(queue, to).find(m => m.to === from) ?? null
}

export const isDecisionQueue = (v: unknown): v is DecisionQueue => DECISION_QUEUES.includes(v as DecisionQueue)

// Lists -------------------------------------------------------------------------

export const ADMIN_PAGE_SIZE = 25
export const MAX_ADMIN_OFFSET = 100_000
export const MAX_NOTE_LENGTH = 2000
export const MAX_ADMIN_QUERY_LENGTH = 80
export const MATCH_VIEWS = ['proposed', 'reported', 'merged', 'decided'] as const
export type MatchView = typeof MATCH_VIEWS[number]

const one = (v: unknown) => (Array.isArray(v) ? v[0] : v)
const text = (v: unknown) => String(one(v) ?? '').trim()

/** A filter value from the URL: a plain word or slug, or null. */
export function filterParam(v: unknown): string | null {
  const s = text(v)
  return /^[a-z][a-z0-9_-]{0,40}$/.test(s) ? s : null
}

export function offsetParam(v: unknown): number {
  const n = Number(one(v))
  return Number.isInteger(n) && n > 0 ? Math.min(n, MAX_ADMIN_OFFSET) : 0
}

export function matchView(v: unknown): MatchView {
  return MATCH_VIEWS.find(x => x === text(v)) ?? 'proposed'
}

export const nameParam = (v: unknown): string | null => text(v).slice(0, MAX_ADMIN_QUERY_LENGTH) || null
export const stateParam = (v: unknown): string | null => (/^[a-z]{2}$/.test(text(v)) ? text(v) : null)

/** Queues open on what has waited longest; lists of what was decided open on the newest. */
export function newestFirst(sort: unknown, byDefault: boolean): boolean {
  const s = text(sort)
  return s === 'new' ? true : s === 'old' ? false : byDefault
}
