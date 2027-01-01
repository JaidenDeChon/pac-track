import type { PlaceResult, SeatLookup } from '#shared/types/search'
import { isoToday } from '#shared/utils/day'
import { CURRENT_CYCLE } from '#shared/utils/period'
import { GEOCODER_SOURCE, geocoderUrl, parseGeocoderResponse } from '#shared/utils/census'
import { parseQuery } from '#shared/utils/search'

interface ZipLookup extends SeatLookup {
  zcta_districts: { congress: number, state: string, district: string, land_share: number }[]
  as_of: string | null
  source_url: string | null
}

/**
 * Officials and races for a place. Query: q, a 5-digit ZIP code or a street
 * address. A ZIP code is matched to districts through the Census Bureau's ZCTA
 * relationship files (public.lookup_zip); an address through the Census
 * Geocoder (public.lookup_seats). Anything else is a 400.
 */
export default defineEventHandler(async (event): Promise<PlaceResult> => {
  const raw = getQuery(event).q
  const parsed = parseQuery(typeof raw === 'string' ? raw : '')

  if (parsed.kind === 'zip') {
    const r = await rpc<ZipLookup>(event, 'lookup_zip', { p_zip: parsed.zip, p_cycle: CURRENT_CYCLE })
    const missing = statesWithoutDistrict(r.zcta_districts, r.districts)
    setResponseHeader(event, 'Cache-Control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400')
    return {
      ...r,
      kind: 'zip',
      label: parsed.zip,
      found: r.zcta_districts.length > 0,
      states_without_district: missing,
      shares: r.zcta_districts.filter(d => !missing.includes(d.state)).map(({ state, district, land_share }) => ({ state, district, land_share: Number(land_share) })),
      as_of: r.as_of ?? isoToday(),
      source: 'Census Bureau files of ZIP code areas and congressional districts',
      source_url: r.source_url ?? 'https://www.census.gov/geographies/reference-files/time-series/geo/relationship-files.2020.html'
    }
  }

  if (parsed.kind !== 'address') {
    throw createError({ statusCode: 400, statusMessage: 'Enter a 5-digit ZIP code or a street address' })
  }

  let body: unknown
  try {
    body = await $fetch(geocoderUrl(parsed.address), { timeout: 10_000, retry: 1 })
  } catch {
    throw createError({ statusCode: 502, statusMessage: 'The Census Geocoder did not answer' })
  }
  const match = parseGeocoderResponse(body)
  const seats = match?.seats ?? []
  const r = await rpc<SeatLookup>(event, 'lookup_seats', { p_seats: { seats }, p_cycle: CURRENT_CYCLE })
  // Same address, same districts: cache for a day.
  setResponseHeader(event, 'Cache-Control', 'public, max-age=3600, s-maxage=86400')
  return {
    ...r,
    kind: 'address',
    label: match?.matchedAddress || parsed.address,
    found: seats.length > 0,
    states_without_district: statesWithoutDistrict(seats, r.districts),
    shares: [],
    as_of: isoToday(),
    source: GEOCODER_SOURCE,
    source_url: 'https://geocoding.geo.census.gov/geocoder/'
  }
})
