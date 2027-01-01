/**
 * Officials directory (/officials) view state, read from and written to the URL
 * (PLAN.md, Routes: state, party, chamber, status, ballot, sort, dir).
 */
import { CURRENT_CYCLE } from './period'

export const DIRECTORY_SORTS = [
  'state', 'name', 'pacs', 'individuals', 'outside-for', 'outside-against', 'votes-with-party', 'years'
] as const
export type DirectorySort = typeof DIRECTORY_SORTS[number]

export const PARTY_GROUPS = ['dem', 'rep', 'oth'] as const
export type PartyGroup = typeof PARTY_GROUPS[number]

export const DIRECTORY_CHAMBERS = ['house', 'senate'] as const
export type DirectoryChamber = typeof DIRECTORY_CHAMBERS[number]

export const DIRECTORY_STATUSES = ['incumbent', 'challenger', 'former'] as const
export type DirectoryStatus = typeof DIRECTORY_STATUSES[number]

/** Rows fetched per page ("Loads 50 rows at a time", DESIGN.md). */
export const DIRECTORY_PAGE_SIZE = 50

export interface DirectoryQuery {
  /** Two-letter state code, lower case, or null for all states. */
  state: string | null
  /** Party groups shown; empty means all. */
  party: PartyGroup[]
  chamber: DirectoryChamber | null
  status: DirectoryStatus | null
  /** Only people on the current cycle's ballot. */
  ballot: boolean
  sort: DirectorySort
  desc: boolean
}

export const DEFAULT_DIRECTORY_QUERY: Readonly<DirectoryQuery> = Object.freeze({
  state: null,
  party: [],
  chamber: null,
  status: null,
  ballot: false,
  sort: 'state',
  desc: false
})

/** Figures sort high to low first; state and name sort A to Z first. */
export function defaultDesc(sort: DirectorySort): boolean {
  return sort !== 'state' && sort !== 'name'
}

const first = (v: unknown): string | undefined => {
  const x = Array.isArray(v) ? v[0] : v
  return typeof x === 'string' ? x : undefined
}

const oneOf = <T extends string>(list: readonly T[], v: string | undefined): T | null =>
  v !== undefined && (list as readonly string[]).includes(v) ? v as T : null

/** Reads the directory's state from a route query. Unknown or malformed values fall back to the defaults. */
export function parseDirectoryQuery(query: Record<string, unknown>): DirectoryQuery {
  const state = first(query.state)?.toLowerCase()
  const parties = new Set((first(query.party) ?? '').toLowerCase().split(','))
  const ballot = first(query.ballot)
  const sort = oneOf(DIRECTORY_SORTS, first(query.sort)) ?? 'state'
  const dir = first(query.dir)
  return {
    state: state && /^[a-z]{2}$/.test(state) ? state : null,
    party: PARTY_GROUPS.filter(p => parties.has(p)),
    chamber: oneOf(DIRECTORY_CHAMBERS, first(query.chamber)),
    status: oneOf(DIRECTORY_STATUSES, first(query.status)),
    ballot: ballot === String(CURRENT_CYCLE) || ballot === 'true',
    sort,
    desc: dir === 'desc' ? true : dir === 'asc' ? false : defaultDesc(sort)
  }
}

/** The query that reproduces `q`, leaving out every default so links stay short. */
export function directoryQueryToRoute(q: DirectoryQuery): Record<string, string> {
  const out: Record<string, string> = {}
  if (q.state) out.state = q.state
  if (q.party.length) out.party = PARTY_GROUPS.filter(p => q.party.includes(p)).join(',')
  if (q.chamber) out.chamber = q.chamber
  if (q.status) out.status = q.status
  if (q.ballot) out.ballot = String(CURRENT_CYCLE)
  if (q.sort !== 'state') out.sort = q.sort
  if (q.desc !== defaultDesc(q.sort)) out.dir = q.desc ? 'desc' : 'asc'
  return out
}

/** True when any filter is on (sorting is not a filter). */
export function hasDirectoryFilters(q: DirectoryQuery): boolean {
  return Boolean(q.state || q.party.length || q.chamber || q.status || q.ballot)
}

/** Arguments for public.officials_directory. `cycle` is a cycle year, or null for career. */
export function directoryRpcArgs(q: DirectoryQuery, cycle: number | null, offset = 0, limit = DIRECTORY_PAGE_SIZE): Record<string, unknown> {
  return {
    p_cycle: cycle,
    p_state: q.state,
    p_parties: q.party.length ? q.party : null,
    p_chamber: q.chamber,
    p_status: q.status,
    p_ballot: q.ballot,
    p_sort: q.sort,
    p_desc: q.desc,
    p_limit: limit,
    p_offset: Math.max(0, Math.floor(offset)),
    p_current_cycle: CURRENT_CYCLE
  }
}
