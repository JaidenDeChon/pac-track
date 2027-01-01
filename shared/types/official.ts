/**
 * Shapes returned by public.official_record (supabase/migrations/20261220010000_official_record.sql).
 * Every amount keeps its own data date (as_of) and filing; none of them is a sum of two kinds of money.
 */

export type Jurisdiction = string
export type Chamber = 'lower' | 'upper'

export interface OfficialTerm {
  jurisdiction: Jurisdiction
  chamber: Chamber
  state: string
  district: string | null
  party: string | null
  caucus: string | null
  start: string
  end: string | null
  website: string | null
}

export interface OfficialCandidacy {
  year: number
  jurisdiction: Jurisdiction
  state: string
  chamber: Chamber
  district: string | null
  office_slug: string
  election_type: 'general' | 'special' | 'primary' | 'runoff'
  election_date: string | null
  party: string | null
  status: 'incumbent' | 'challenger' | 'open_seat'
  on_ballot: boolean
  withdrew_on: string | null
  result: 'won' | 'lost' | null
}

export interface PersonId {
  scheme: string
  value: string
}

export interface OfficialCommittee {
  cycle: number
  designation: string
  name: string
  slug: string
  fec_id: string | null
  jurisdiction: Jurisdiction
  state_filer_id: string | null
}

/** The campaign's own report totals for a two-year period (FEC candidate summary file). */
export interface CampaignSummary {
  cycle: number
  fec_candidate_id: string
  coverage_end_on: string | null
  receipts: number
  individual_contributions: number
  committee_contributions: number
  party_contributions: number
  candidate_contributions: number
  candidate_loans: number
  other_loans: number
  transfers_from_authorized: number
  individual_refunds: number
  committee_refunds: number
  disbursements: number
  cash_start: number
  cash_end: number
  debts: number
  as_of: string
  source_file: string
}

/** A campaign summary as the site's API returns it. */
export interface LinkedCampaignSummary extends CampaignSummary {
  /**
   * Campaign committees the FEC links to this candidate ID in the cycle. Empty when it links none. Set only for a
   * person with more than one report in a cycle (server/utils/campaignCommittees.ts).
   */
  committee_ids?: string[]
}

/** One jurisdiction's per-kind figures. A null *_as_of means that kind is not loaded. */
export interface MoneyTotals {
  direct_individual: number
  direct_individual_count: number
  direct_pac: number
  direct_pac_count: number
  direct_party: number
  direct_party_count: number
  direct_as_of: string | null
  direct_filing_id: string | null
  earmarked: number
  earmarked_count: number
  earmarked_as_of: string | null
  earmarked_filing_id: string | null
  outside_support: number
  outside_support_count: number
  outside_oppose: number
  outside_oppose_count: number
  outside_as_of: string | null
  outside_filing_id: string | null
  candidate_contributions: number
  candidate_contributions_count: number
  candidate_loans: number
  candidate_loans_count: number
  candidate_loan_repayments: number
  candidate_loan_repayments_count: number
  self_as_of: string | null
  self_filing_id: string | null
  jfc_transfers: number
  jfc_transfers_count: number
  jfc_as_of: string | null
  jfc_filing_id: string | null
  coordinated_party: number
  coordinated_party_count: number
  coordinated_as_of: string | null
  coordinated_filing_id: string | null
  /** From the candidate's own other campaign committees: not PAC money, never added to it. */
  own_committee_transfers: number
  own_committee_transfers_count: number
  own_transfers_as_of: string | null
  own_transfers_filing_id: string | null
}

interface Stamped {
  as_of: string
  filing_id: string
}

export interface CommitteeDonor extends Stamped {
  slug: string
  name: string
  fec_id: string | null
  committee_type: string | null
  designation: string | null
  org_type: string | null
  connected_org: string | null
  state: string | null
  is_party: boolean
  direct: number
  direct_count: number
  jfc: number
  jfc_count: number
  earmarked: number
  earmarked_count: number
  first_on: string | null
  last_on: string | null
}

export interface IndividualDonor extends Stamped {
  slug: string
  name: string
  employer: string | null
  occupation: string | null
  city: string | null
  state: string | null
  direct: number
  direct_count: number
  earmarked: number
  earmarked_count: number
  first_on: string | null
  last_on: string | null
}

export interface EmployerTotal extends Stamped {
  /** Employer as filed; an empty string means none was listed. */
  employer: string
  direct: number
  direct_count: number
  earmarked: number
  earmarked_count: number
}

export interface StateTotal extends Stamped {
  /** Lowercase state code; an empty string means no state was filed. */
  state: string
  direct: number
  direct_count: number
  earmarked: number
  earmarked_count: number
}

export interface OutsideSpender extends Stamped {
  slug: string
  name: string
  fec_id: string | null
  committee_type: string | null
  state: string | null
  supports: number
  supports_count: number
  opposes: number
  opposes_count: number
}

export interface JurisdictionMoney {
  jurisdiction: Jurisdiction
  totals: MoneyTotals
  pacs: CommitteeDonor[]
  individuals: IndividualDonor[]
  individual_stats: { count: number, direct: number, direct_donors: number, earmarked: number, earmarked_donors: number }
  employers: EmployerTotal[]
  employer_stats: { count: number, direct: number, earmarked: number, as_of: string | null }
  states: StateTotal[]
  spenders: OutsideSpender[]
  spender_stats: { supporting: number, opposing: number }
}

export interface LinkDoubtRow {
  scheme: string
  value: string
  reason: 'party_differs' | 'listed_on_thin_evidence'
  note: string
  as_of: string
}

export interface OfficialRecord {
  person: {
    slug: string
    full_name: string
    first_name: string | null
    last_name: string
    suffix: string | null
    nickname: string | null
    photo_path: string | null
    photo_credit: string | null
    photo_source_url: string | null
  }
  /** The period shown: a cycle year, or null for career. */
  cycle: number | null
  cycles: number[]
  terms: OfficialTerm[]
  candidacies: OfficialCandidacy[]
  ids: PersonId[]
  doubts: LinkDoubtRow[]
  committees: OfficialCommittee[]
  summaries: LinkedCampaignSummary[]
  money: JurisdictionMoney[]
}

export type OfficialRecordResult = OfficialRecord | { redirect: string } | null
