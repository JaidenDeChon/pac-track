/**
 * Census Geocoder: a street address to congressional districts.
 * https://geocoding.geo.census.gov/geocoder/Geocoding_Services_API.html
 *
 * The geocoder sends no CORS headers, so it is called from the server
 * (server/api/place.get.ts). Its default layers for `geographies` include
 * states and congressional districts; each district layer is keyed by its
 * Congress, e.g. "119th Congressional Districts".
 */
import { districtFromCensus, FIPS_TO_STATE } from './fips'
import type { MappedSeat } from '../types/search'

export const GEOCODER_URL = 'https://geocoding.geo.census.gov/geocoder/geographies/onelineaddress'
export const GEOCODER_SOURCE = 'Census Geocoder'

export function geocoderUrl(address: string): string {
  const u = new URL(GEOCODER_URL)
  u.searchParams.set('address', address)
  u.searchParams.set('benchmark', 'Public_AR_Current')
  u.searchParams.set('vintage', 'Current_Current')
  u.searchParams.set('format', 'json')
  return u.toString()
}

export interface GeocodedAddress {
  /** The address as the geocoder matched it, e.g. "1700 W WASHINGTON ST, PHOENIX, AZ, 85007". */
  matchedAddress: string
  seats: MappedSeat[]
}

type Rec = Record<string, unknown>
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '')

/**
 * The first address match and its congressional districts, from a geocoder
 * JSON response. Null when the address matched nothing.
 */
export function parseGeocoderResponse(body: unknown): GeocodedAddress | null {
  const result = isRec(body) && isRec(body.result) ? body.result : null
  const matches = result && Array.isArray(result.addressMatches) ? result.addressMatches : []
  const match = matches.find(isRec)
  if (!match) return null

  const geographies = isRec(match.geographies) ? match.geographies : {}
  const seats: MappedSeat[] = []
  const seen = new Set<string>()
  for (const [layer, records] of Object.entries(geographies)) {
    const m = /^(\d+)(?:st|nd|rd|th) Congressional Districts?$/i.exec(layer)
    if (!m || !Array.isArray(records)) continue
    const congress = Number(m[1])
    for (const rec of records.filter(isRec)) {
      // GEOID is the state FIPS code and the district code: '0407'.
      const geoid = str(rec.GEOID)
      const fips = /^\d{4}$/.test(geoid) ? geoid.slice(0, 2) : str(rec.STATE).padStart(2, '0')
      const code = /^\d{4}$/.test(geoid) ? geoid.slice(2) : str(rec[`CD${congress}`])
      const state = FIPS_TO_STATE[fips]
      const district = districtFromCensus(code)
      if (!state || !district) continue
      const key = `${congress}-${state}-${district}`
      if (seen.has(key)) continue
      seen.add(key)
      seats.push({ congress, state, district })
    }
  }
  return { matchedAddress: str(match.matchedAddress), seats }
}
