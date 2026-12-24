import type { PlaceResult, SearchGroups } from '#shared/types/search'
import { parseQuery, type ParsedQuery } from '#shared/utils/search'

const EMPTY: SearchGroups = { people: [], donors: [], committees: [], bills: [] }

/**
 * Search as the reader types: grouped results from /api/search and, for a ZIP
 * code or a street address, the place from /api/place. Waits `delay` ms after
 * the last keystroke; a slower answer to an older query is dropped. With
 * `places: false` nothing is looked up as a place, so no text goes to the
 * Census Geocoder.
 */
export function useSearch(query: Readonly<Ref<string>>, options: { limit?: number, delay?: number, places?: boolean } = {}) {
  const limit = options.limit ?? 5
  const delay = options.delay ?? 200
  const places = options.places ?? true

  const parsed = computed<ParsedQuery>(() => parseQuery(query.value))
  const groups = ref<SearchGroups>(EMPTY)
  const place = ref<PlaceResult | null>(null)
  const placeError = ref<string | null>(null)
  const pending = ref(false)
  const error = ref(false)

  let seq = 0
  let timer: ReturnType<typeof setTimeout> | undefined

  async function run(p: ParsedQuery, id: number) {
    const q = p.kind === 'zip' ? p.zip : p.kind === 'address' ? p.address : p.kind === 'text' ? p.text : ''
    const wantsText = p.kind === 'text' || p.kind === 'address'
    const wantsPlace = places && (p.kind === 'zip' || p.kind === 'address')
    const [g, pl] = await Promise.allSettled([
      wantsText ? $fetch<SearchGroups>('/api/search', { query: { q, limit } }) : Promise.resolve(EMPTY),
      wantsPlace ? $fetch<PlaceResult>('/api/place', { query: { q } }) : Promise.resolve(null)
    ])
    if (id !== seq) return
    groups.value = g.status === 'fulfilled' ? g.value : EMPTY
    place.value = pl.status === 'fulfilled' ? pl.value : null
    placeError.value = pl.status === 'rejected' ? placeMessage(pl.reason) : null
    error.value = g.status === 'rejected'
    pending.value = false
  }

  watch(parsed, (p) => {
    clearTimeout(timer)
    const id = ++seq
    if (p.kind === 'empty' || (p.kind === 'text' && p.text.length < 2)) {
      groups.value = EMPTY
      place.value = null
      placeError.value = null
      error.value = false
      pending.value = false
      return
    }
    pending.value = true
    // Results are fetched in the browser only: pages with search are prerendered or cached.
    if (import.meta.client) timer = setTimeout(() => run(p, id), delay)
  }, { immediate: true })

  onScopeDispose(() => clearTimeout(timer))

  const empty = computed(() => !pending.value && !place.value && !placeError.value
    && !groups.value.people.length && !groups.value.donors.length
    && !groups.value.committees.length && !groups.value.bills.length)

  return { parsed, groups, place, placeError, pending, error, empty }
}

function placeMessage(reason: unknown): string {
  const status = (reason as { statusCode?: number } | null)?.statusCode
  if (status === 502) return 'The Census Geocoder did not answer. Try again, or enter a ZIP code.'
  return 'Districts for this place could not be loaded.'
}
