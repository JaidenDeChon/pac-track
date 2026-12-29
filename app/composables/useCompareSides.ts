import type { DonorProfileResult } from '#shared/types/donor'
import type { OfficialRecordResult } from '#shared/types/official'
import type { CompareType } from '#shared/utils/compare'
import type { ComparedDonor, ComparedOfficial } from '~/utils/compare'

/** One side of the comparison as loaded: not chosen yet, not found, not reachable, or ready. */
export type CompareSideState
  = | { state: 'empty' | 'missing' | 'failed' }
    | { state: 'ready', type: 'officials', record: ComparedOfficial }
    | { state: 'ready', type: 'donors', profile: ComparedDonor }

const NOT_FOUND = 404

/** Follows an outside ID (FEC or Bioguide) to the slug it belongs to. */
async function fetchFollowing<T extends object>(path: string, slug: string, cycle: number | null): Promise<Exclude<T, { redirect: string }>> {
  const query = { cycle: cycle ?? 'career' }
  const found = await $fetch<T | { redirect: string }>(`${path}/${slug}`, { query })
  const record = 'redirect' in found ? await $fetch<T>(`${path}/${found.redirect}`, { query }) : found
  return record as Exclude<T, { redirect: string }>
}

/** Only what the comparison shows is kept, so named individual donors never reach the page's payload. */
async function loadSide(type: CompareType, slug: string | null, cycle: number | null): Promise<CompareSideState> {
  if (!slug) return { state: 'empty' }
  try {
    if (type === 'donors') {
      const { committee, cycle: period, cycles, totals, recipients } = await fetchFollowing<NonNullable<DonorProfileResult>>('/api/donors', slug, cycle)
      return { state: 'ready', type, profile: { committee, cycle: period, cycles, totals, recipients } }
    }
    const r = await fetchFollowing<NonNullable<OfficialRecordResult>>('/api/officials', slug, cycle)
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
    return { state: (error as { statusCode?: number }).statusCode === NOT_FOUND ? 'missing' : 'failed' }
  }
}

/**
 * Loads both sides of the comparison in the URL (/compare?a=…&b=…), through the same routes as the
 * record and donor pages. A side that cannot load leaves the other one on the page.
 */
export async function useCompareSides(query: Readonly<Ref<{ type: CompareType, a: string | null, b: string | null }>>, cycle: Readonly<Ref<number | null>>) {
  const load = (side: 'a' | 'b') => useAsyncData(
    () => ['compare', side, query.value.type, query.value[side] ?? '', cycle.value ?? 'career'].join(':'),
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
