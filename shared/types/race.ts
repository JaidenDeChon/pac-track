/**
 * Shapes returned by public.race_record and public.race_list
 * (supabase/migrations/20261222031500_race_record.sql).
 * Every amount keeps its own data date and filing; none is a sum of two kinds of money,
 * and nothing adds candidates together.
 */
import type { Chamber, Jurisdiction, LinkedCampaignSummary, MoneyTotals } from './official'

export interface Race {
  jurisdiction: Jurisdiction
  state: string
  chamber: Chamber
  district: string | null
  year: number
  election_type: 'general' | 'special' | 'primary' | 'runoff'
  election_date: string | null
  office_slug: string
}

/** Itemized individual money from donors in the race's state, next to the candidate's total of the same kind. */
export interface InStateMoney {
  direct: number
  direct_count: number
  earmarked: number
  earmarked_count: number
  /** Same kind, every state, including gifts with no state filed. */
  all_direct: number
  all_earmarked: number
  /** Gifts whose filing listed no state. */
  unknown_direct: number
  unknown_earmarked: number
  as_of: string | null
  filing_id: string | null
}

/** Unofficial general-election result (public.race_results). result is set only for a confirmed call. */
export interface RaceCall {
  source: 'civicapi'
  source_race_id: string
  votes: number | null
  pct: number | null
  percent_reporting: number | null
  winner: boolean
  confirmed: boolean
  result: 'won' | 'lost' | null
  confirm_source_url: string | null
  confirm_as_of: string | null
  as_of: string
  unofficial: boolean
}

export interface RaceCandidate {
  slug: string
  full_name: string
  first_name: string | null
  last_name: string
  suffix: string | null
  photo_path: string | null
  party: string | null
  status: 'incumbent' | 'challenger' | 'open_seat'
  /** Null when not known. */
  on_ballot: boolean | null
  withdrew_on: string | null
  result: 'won' | 'lost' | null
  /** Holds this seat today. */
  holds_seat: boolean
  /** Null when no money of any kind is on file for the race's year. */
  totals: MoneyTotals | null
  summaries: LinkedCampaignSummary[]
  in_state: InStateMoney | null
  /** Null when no result is on file. */
  call: RaceCall | null
}

export interface SeatHolder {
  slug: string
  full_name: string
  party: string | null
  since: string
  term_ends: string | null
}

interface Stamped {
  as_of: string
  filing_id: string
}

export interface SpenderCandidateRow extends Stamped {
  /** Candidate slug. */
  slug: string
  supports: number
  supports_count: number
  opposes: number
  opposes_count: number
}

export interface RaceSpender {
  slug: string
  name: string
  fec_id: string | null
  committee_type: string | null
  rows: SpenderCandidateRow[]
}

export interface SharedPacRow extends Stamped {
  slug: string
  direct: number
  direct_count: number
}

export interface SharedPac {
  slug: string
  name: string
  fec_id: string | null
  committee_type: string | null
  is_party: boolean
  rows: SharedPacRow[]
}

export interface RaceRecord {
  race: Race
  /** Years this seat has a race on file, newest first. */
  years: number[]
  /** Who holds a House seat today (Senate seats: see each candidate's holds_seat). */
  holders: SeatHolder[]
  candidates: RaceCandidate[]
  spenders: RaceSpender[]
  shared_pacs: SharedPac[]
}

export interface RaceListItem {
  jurisdiction: Jurisdiction
  state: string
  chamber: Chamber
  district: string | null
  year: number
  election_type: Race['election_type']
  office_slug: string
  candidates: number
  incumbents: { slug: string, full_name: string, party: string | null }[]
}
