import type { DonorProfile } from '#shared/types/donor'
import type { OfficialRecord } from '#shared/types/official'
import type { CompareType } from '#shared/utils/compare'
import { cycleParam } from '#shared/utils/period'
import type { ComparedDonor, ComparedOfficial } from '~/utils/compare'

/** One side of the comparison as loaded: not chosen yet, not found, not reachable, or ready. */
export type CompareSideState
  = | { state: 'empty' | 'missing' | 'failed' }
    | { state: 'ready', type: 'officials', record: ComparedOfficial }
    | { state: 'ready', type: 'donors', profile: ComparedDonor }

const NOT_FOUND = 404

const isNotFound = (error: unknown) => error instanceof Error && 'statusCode' in error && error.statusCode === NOT_FOUND

const isRedirect = (found: object): found is { redirect: string } => 'redirect' in found

/** Follows an outside ID (FEC or Bioguide) to the slug it belongs to. */
async function fetchFollowing<T extends object>(path: string, slug: string, cycle: number | null): Promise<T> {
  const query = { cycle: cycleParam(cycle) }
  const found = await $fetch<T | { redirect: string }>(`${path}/${slug}`, { query })
  return isRedirect(found) ? await $fetch<T>(`${path}/${found.redirect}`, { query }) : found
}

/** Only what the comparison shows is kept, so named individual donors never reach the page's payload. */
async function loadSide(type: CompareType, slug: string | null, cycle: number | null): Promise<CompareSideState> {
  if (!slug) return { state: 'empty' }
  try {
    if (type === 'donors') {
      const { committee, cycle: period, cycles, totals, recipients } = await fetchFollowing<DonorProfile>('/api/donors', slug, cycle)
      return { state: 'ready', type, profile: { committee, cycle: period, cycles, totals, recipients } }
    }
    const r = await fetchFollowing<OfficialRecord>('/api/officials', slug, cycle)
    return {
      state: 'ready',
      type,
      record: {
        person: r.person,
        cycle: r.cycle,
        cycles: r.cycles,
        terms: r.terms,
        candidacies: r.candidacies,
        doubts: r.doubts,
        summaries: r.summaries,
        money: r.money.map(({ jurisdiction, totals, pacs, states }) => ({ jurisdiction, totals, pacs, states }))
      }
    }
  } catch (error) {
    return { state: isNotFound(error) ? 'missing' : 'failed' }
  }
}

/**
 * Loads both sides of the comparison in the URL (/compare?a=…&b=…), through the same routes as the
 * record and donor pages. A side that cannot load leaves the other one on the page.
 */
export async function useCompareSides(query: Readonly<Ref<{ type: CompareType, a: string | null, b: string | null }>>, cycle: Readonly<Ref<number | null>>) {
  const load = (side: 'a' | 'b') => useAsyncData(
    () => ['compare', side, query.value.type, query.value[side] ?? '', cycleParam(cycle.value)].join(':'),
    () => loadSide(query.value.type, query.value[side], cycle.value)
  )
  const [a, b] = await Promise.all([load('a'), load('b')])
  const side = (loaded: typeof a) => computed<CompareSideState>(() => loaded.data.value ?? { state: 'empty' })
  return {
    a: side(a),
    b: side(b),
    pending: computed(() => a.status.value === 'pending' || b.status.value === 'pending'),
    refresh: () => Promise.all([a.refresh(), b.refresh()])
  }
}
