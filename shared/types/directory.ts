/**
 * Shapes returned by public.officials_directory (supabase/migrations/20261220040000_officials_directory.sql).
 * Each figure keeps its own data date and filing; none is a sum of two kinds of money.
 * A null figure means that kind of money has not been loaded for the person.
 */

export interface DirectoryRow {
  slug: string
  full_name: string
  first_name: string | null
  last_name: string
  status: 'incumbent' | 'challenger' | 'former'
  /** Two-letter code, lower case. */
  state: string
  state_name: string
  /** Matching people in this state, for the state group header. */
  state_count: number
  chamber: 'house' | 'senate'
  /** '07', 'at-large', or null for the Senate. */
  district: string | null
  /** FEC party code, e.g. DEM, REP, IND. */
  party: string | null
  party_group: 'dem' | 'rep' | 'oth'
  on_ballot: boolean
  first_term_on: string | null

  /** Direct PAC and party contributions. */
  from_pacs: number | null
  /** Itemized direct contributions from individuals, without conduit earmarks. */
  from_individuals: number | null
  direct_as_of: string | null
  direct_filing_id: string | null

  outside_support: number | null
  outside_oppose: number | null
  outside_as_of: string | null
  outside_filing_id: string | null

  votes_cast: number | null
  votes_with_party: number | null
  /** Party whose majority the votes were compared with. */
  votes_compared_party: string | null
  /** True when an independent was compared with the party they caucus with. */
  votes_by_caucus: boolean
  votes_as_of: string | null
}

export interface DirectoryResult {
  total: number
  rows: DirectoryRow[]
}
