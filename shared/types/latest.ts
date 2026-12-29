/** The home page of a reader who saved a ZIP code: districts for the ZIP, and the newest activity of the officials for it. */

import type { VotePosition } from './bill'
import type { MappedSeat, PlaceOfficial, Seat } from './search'

/** A district a ZIP code reaches into, on one Congress's map, and its share of the ZIP code's land. */
export interface ZipSeat extends MappedSeat {
  land_share: number
}

/** Districts for every ZIP code that shares its first digits (/api/zips/[prefix]). */
export interface ZipDistricts {
  zips: Record<string, ZipSeat[]>
  /** Data date and address of the newest Census file used. Null when no ZIP code starts with these digits. */
  as_of: string | null
  source_url: string | null
}

export interface LatestVote {
  position: VotePosition
  chamber: 'lower' | 'upper'
  /** Congress and session, e.g. '119-2'. */
  session: string
  roll_number: number
  voted_on: string
  question: string | null
  result: string | null
  yea: number | null
  nay: number | null
  source_url: string
  as_of: string
  bill: { bill_type: string, number: number, title: string } | null
}

/** The group behind a contribution or outside spending. */
export interface LatestCommittee {
  /** Slug of its page, /donors/[slug]. */
  slug: string
  name: string
  committee_type: string | null
  designation: string | null
  jurisdiction: string
  state: string | null
}

/** One contribution from a PAC, party or other committee, as filed. A refund is negative. */
export interface LatestContribution {
  id: number
  amount: number
  contributed_on: string | null
  filing_id: string
  as_of: string
  from: LatestCommittee
}

/** One independent expenditure, as filed. */
export interface LatestOutsideSpending {
  id: number
  amount: number
  stance: 'supports' | 'opposes'
  /** The date spent, or the date the message went out when no other is filed. */
  spent_on: string | null
  purpose: string | null
  filing_id: string
  as_of: string
  by: LatestCommittee
}

/** Newest rows of one kind. Kinds are never added together, and neither are the rows. */
export interface LatestList<T> {
  /** Null when the rows could not be read. */
  rows: T[] | null
  /** Data date of the source, for a list with no rows. Null when unknown. */
  as_of: string | null
}

export interface LatestOfficial extends PlaceOfficial {
  votes: LatestList<LatestVote>
  contributions: LatestList<LatestContribution>
  outside: LatestList<LatestOutsideSpending>
}

/** What /api/officials/latest returns for a reader's seats. */
export interface LatestResult {
  /** House districts in the Congress in session. A state that redrew its map since the ZIP file has none. */
  districts: Seat[]
  officials: LatestOfficial[]
}
