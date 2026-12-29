/**
 * Compare page (/compare) view state, read from and written to the URL (PLAN.md, Routes):
 * type, a, b, filings, kind, sort. A link with these values opens the same comparison for anyone.
 */

export const COMPARE_TYPES = ['officials', 'donors'] as const
export type CompareType = typeof COMPARE_TYPES[number]

/** Kinds of money two donors' candidates can be listed by. One kind at a time, never added together. */
export const SHARED_KINDS = ['direct', 'supports', 'opposes'] as const
export type SharedKind = typeof SHARED_KINDS[number]

/** Order of the "gave to both" lists. */
export const SHARED_SORTS = ['largest', 'a', 'b', 'name'] as const
export type SharedSort = typeof SHARED_SORTS[number]

export interface CompareQuery {
  type: CompareType
  /** Slugs of the two sides, or null where none is chosen yet. */
  a: string | null
  b: string | null
  /** Whose filings are shown when more than one agency has some ("us" or a state code), or null for the default. */
  filings: string | null
  kind: SharedKind
  sort: SharedSort
}

export const DEFAULT_COMPARE_QUERY: Readonly<CompareQuery> = Object.freeze({
  type: 'officials',
  a: null,
  b: null,
  filings: null,
  kind: 'direct',
  sort: 'largest'
})

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/i
const JURISDICTION = /^[a-z]{2}$/

const first = (v: unknown): string | undefined => {
  const x = Array.isArray(v) ? v[0] : v
  return typeof x === 'string' ? x : undefined
}
const matching = (pattern: RegExp, v: unknown): string | null => {
  const x = first(v)
  return x !== undefined && pattern.test(x) ? x : null
}
const oneOf = <T extends string>(list: readonly T[], v: unknown, fallback: T): T =>
  list.find(x => x === first(v)) ?? fallback

/** Reads the comparison from a route query. Unknown or malformed values fall back to the defaults. */
export function parseCompareQuery(query: Record<string, unknown>): CompareQuery {
  const d = DEFAULT_COMPARE_QUERY
  return {
    type: oneOf(COMPARE_TYPES, query.type, d.type),
    a: matching(SLUG, query.a),
    b: matching(SLUG, query.b),
    filings: matching(JURISDICTION, query.filings),
    kind: oneOf(SHARED_KINDS, query.kind, d.kind),
    sort: oneOf(SHARED_SORTS, query.sort, d.sort)
  }
}

/** Query values for a comparison. Defaults are left out, so a plain comparison has a short link. */
export function compareQueryToRoute(q: CompareQuery): Record<string, string> {
  const out: Record<string, string> = {}
  for (const key of ['type', 'a', 'b', 'filings', 'kind', 'sort'] as const) {
    const value = q[key]
    if (value !== null && value !== DEFAULT_COMPARE_QUERY[key]) out[key] = value
  }
  return out
}
