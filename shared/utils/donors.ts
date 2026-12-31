import type { DonorKind } from '../types/donor'

/** Donors directory query (/donors). Every choice lives in the URL. */
export type DonorSort = 'direct' | 'supports' | 'opposes' | 'recipients' | 'name'

export interface DonorQuery {
  kind: DonorKind | null
  state: string | null
  q: string
  sort: DonorSort
  desc: boolean
}

export const DONOR_KINDS: DonorKind[] = ['pac', 'super', 'leadership', 'party', 'campaign', 'other']
export const DONOR_SORTS: DonorSort[] = ['direct', 'supports', 'opposes', 'recipients', 'name']
export const DONOR_PAGE_SIZE = 50
export const DEFAULT_DONOR_QUERY: DonorQuery = { kind: null, state: null, q: '', sort: 'direct', desc: true }

/** Names sort A to Z first; amounts and counts largest first. */
export const defaultDonorDesc = (sort: DonorSort) => sort !== 'name'

const one = (v: unknown) => (Array.isArray(v) ? v[0] : v)

export function parseDonorQuery(query: Record<string, unknown>): DonorQuery {
  const kind = String(one(query.kind) ?? '')
  const state = String(one(query.state) ?? '').toLowerCase()
  const sort = String(one(query.sort) ?? '') as DonorSort
  const s: DonorSort = DONOR_SORTS.includes(sort) ? sort : 'direct'
  const dir = String(one(query.dir) ?? '')
  return {
    kind: DONOR_KINDS.includes(kind as DonorKind) ? kind as DonorKind : null,
    state: /^[a-z]{2}$/.test(state) ? state : null,
    q: String(one(query.q) ?? '').trim().slice(0, 80),
    sort: s,
    desc: dir === 'asc' ? false : dir === 'desc' ? true : defaultDonorDesc(s)
  }
}

/** Only the choices that differ from the defaults go in the URL. */
export function donorQueryToRoute(q: DonorQuery): Record<string, string> {
  const out: Record<string, string> = {}
  if (q.kind) out.kind = q.kind
  if (q.state) out.state = q.state
  if (q.q) out.q = q.q
  if (q.sort !== 'direct') out.sort = q.sort
  if (q.desc !== defaultDonorDesc(q.sort)) out.dir = q.desc ? 'desc' : 'asc'
  return out
}

export const hasDonorFilters = (q: DonorQuery) => Boolean(q.kind || q.state || q.q)
