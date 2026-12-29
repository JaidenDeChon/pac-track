import type { ZipDistricts } from '#shared/types/latest'
import { isoToday } from '#shared/utils/day'
import { ZIP_PREFIX_LENGTH } from '#shared/utils/seats'
import { DEFAULT_SHAPE, HOME_PLACE_KEY, needsRecheck, parseHomePlace, type HomePlace, type HomeShape } from '../utils/homePlace'

export type SaveZipResult = 'saved' | 'unknown' | 'failed'

/**
 * The reader's own place, saved in the browser only (utils/homePlace.ts). The ZIP code is never sent:
 * the districts of every ZIP code with the same first three digits are fetched, and matched here.
 */
export function useHomePlace() {
  const place = useState<HomePlace | null>('pt-home-place', () => null)
  const loaded = useState('pt-home-place-loaded', () => false)

  if (import.meta.client && !loaded.value) {
    loaded.value = true
    try {
      place.value = parseHomePlace(localStorage.getItem(HOME_PLACE_KEY))
    } catch {
      // Storage can be unavailable (private mode, blocked site data). The page opens as on a first visit.
    }
  }

  function store(next: HomePlace | null) {
    place.value = next
    try {
      if (next) localStorage.setItem(HOME_PLACE_KEY, JSON.stringify(next))
      else localStorage.removeItem(HOME_PLACE_KEY)
    } catch {
      // See above. The place holds until the page is closed.
    }
  }

  /** Looks up a ZIP code's districts. Null when the Census file has no such ZIP code. */
  async function lookUp(zip: string): Promise<Pick<HomePlace, 'seats' | 'seats_as_of' | 'seats_source_url' | 'checked_on'> | null> {
    const { zips, as_of, source_url } = await $fetch<ZipDistricts>(`/api/zips/${zip.slice(0, ZIP_PREFIX_LENGTH)}`)
    const seats = zips[zip]
    return seats ? { seats, seats_as_of: as_of, seats_source_url: source_url, checked_on: isoToday() } : null
  }

  async function save(zip: string): Promise<SaveZipResult> {
    try {
      const found = await lookUp(zip)
      if (!found) return 'unknown'
      store({ zip, picked: null, shape: DEFAULT_SHAPE, ...found })
      return 'saved'
    } catch {
      return 'failed'
    }
  }

  /** Looks the saved ZIP code up again when it is due. The saved districts stay when that fails. */
  async function recheck() {
    const current = place.value
    if (!current || !needsRecheck(current, new Date())) return
    const found = await lookUp(current.zip).catch(() => null)
    if (found && place.value?.zip === current.zip) store({ ...place.value, ...found })
  }

  function update(next: Partial<Pick<HomePlace, 'picked' | 'shape'>>) {
    if (place.value) store({ ...place.value, ...next })
  }

  return {
    place: readonly(place) as Readonly<Ref<HomePlace | null>>,
    save,
    recheck,
    pick: (key: string | null) => update({ picked: key }),
    setShape: (shape: HomeShape) => update({ shape }),
    clear: () => store(null)
  }
}
