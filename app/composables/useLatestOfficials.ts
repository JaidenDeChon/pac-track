import type { LatestResult } from '#shared/types/latest'
import { mappedSeatKey } from '#shared/utils/seats'

/** The newest votes and money of the officials for a saved place. Asks by district; the ZIP code is not sent. */
export function useLatestOfficials(place: Readonly<Ref<HomePlace | null>>) {
  const seats = computed(() => (place.value?.seats ?? []).map(mappedSeatKey).sort().join(','))
  const request = useLazyFetch<LatestResult>('/api/officials/latest', {
    key: 'latest-officials',
    query: { seats },
    server: false,
    immediate: Boolean(seats.value),
    watch: false
  })
  watch(seats, (list) => {
    // The last place's officials are not shown while the new ones load. A removed ZIP code has none to ask for.
    request.data.value = undefined
    if (list) request.refresh()
  })
  return request
}
