/** Results of public.search_all, grouped as the header search shows them. */

export interface PersonHit {
  slug: string
  name: string
  photo_path: string | null
  /** 'office': in office now; 'candidate': on a current or coming ballot; 'former': neither. */
  status: 'office' | 'candidate' | 'former'
  /** FEC party code, e.g. DEM, REP, IND. */
  party: string | null
  jurisdiction: string | null
  chamber: 'lower' | 'upper' | null
  state: string | null
  /** '07', 'at-large', or null for the Senate. */
  district: string | null
  race_year: number | null
}

export interface DonorHit {
  slug: string
  name: string
  kind: 'organization'
  city: string | null
  state: string | null
}

export interface CommitteeHit {
  /** Slug of the committee's donor page (/donors/[slug]). */
  slug: string
  name: string
  fec_id: string | null
  /** FEC committee type letter, e.g. Q, N, H, S. */
  committee_type: string | null
  designation: string | null
  party: string | null
  state: string | null
  jurisdiction: string
}

export interface BillHit {
  slug: string
  jurisdiction: string
  session: string
  bill_type: string
  number: number
  title: string
  introduced_on: string | null
}

export interface SearchGroups {
  people: PersonHit[]
  donors: DonorHit[]
  committees: CommitteeHit[]
  bills: BillHit[]
}

/** A seat: a state and, for the House, a district. */
export interface Seat {
  state: string
  district: string
}

/** A seat found for one Congress's district map. */
export interface MappedSeat extends Seat {
  congress: number
}

export interface PlaceOfficial {
  slug: string
  name: string
  photo_path: string | null
  party: string | null
  chamber: 'lower' | 'upper'
  state: string
  district: string | null
  start_date: string
}

export interface PlaceRace {
  state: string
  office_slug: string
  year: number
  election_type: string
  chamber: 'lower' | 'upper'
  district: string | null
  election_date: string | null
  candidates: number
}

/** Result of public.lookup_seats. */
export interface SeatLookup {
  congress: number
  cycle: number
  race_congress: number
  districts: Seat[]
  officials: PlaceOfficial[]
  races: PlaceRace[]
  /** States whose districts for this cycle's races are not known yet. */
  unmapped_states: string[]
}

/** What /api/place returns for a ZIP code or an address. */
export interface PlaceResult extends SeatLookup {
  kind: 'zip' | 'address'
  /** The ZIP code, or the address as the Census Geocoder matched it. */
  label: string
  /** False when the ZIP code or address matched no district. */
  found: boolean
  /** States that redrew for the Congress in session and whose new map is not loaded, so no House member is shown. */
  states_without_district: string[]
  /** For a ZIP code: each known district's share of the ZIP code's land. */
  shares: (Seat & { land_share: number })[]
  /** Data date and source of the district match. */
  as_of: string
  source: string
  source_url: string
}
