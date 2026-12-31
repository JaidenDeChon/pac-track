/**
 * Shapes returned by public.donor_profile and public.donor_directory
 * (supabase/migrations/20261223224500_donor_pages.sql), and by public.donor_funding
 * (20261229190000_committee_funding.sql). Pages are for committees only; individual donors are
 * named in a committee's funding at $1,000 or more. Every amount keeps its own data date and filing;
 * none of them is a sum of two kinds of money.
 */
import type { Chamber } from './official'

/** How the directory groups committees (public.donor_committee_kind). */
export type DonorKind = 'pac' | 'leadership' | 'super' | 'party' | 'campaign' | 'other'

export interface DonorCommittee {
  slug: string
  name: string
  fec_id: string | null
  jurisdiction: string
  state_filer_id: string | null
  committee_type: string | null
  designation: string | null
  org_type: string | null
  connected_org: string | null
  party: string | null
  state: string | null
  website: string | null
  kind: DonorKind
  /** Data date of the committee's registration (FEC committee master file). */
  as_of: string
  source_filing_id: string | null
  logo_path: string | null
}

/** Per-kind figures for the period. A null *_as_of means nothing of that kind was found. */
export interface DonorTotals {
  direct: number
  direct_count: number
  direct_recipients: number
  direct_as_of: string | null
  direct_filing_id: string | null
  jfc: number
  jfc_count: number
  jfc_recipients: number
  jfc_as_of: string | null
  jfc_filing_id: string | null
  supports: number
  supports_count: number
  supports_recipients: number
  opposes: number
  opposes_count: number
  opposes_recipients: number
  outside_as_of: string | null
  outside_filing_id: string | null
}

/** A candidate the committee gave to or spent on, with each kind of money in its own field. */
export interface DonorRecipient {
  slug: string
  full_name: string
  first_name: string | null
  last_name: string
  party: string | null
  jurisdiction: string | null
  chamber: Chamber | null
  state: string | null
  district: string | null
  in_office: boolean
  direct: number
  direct_count: number
  jfc: number
  jfc_count: number
  first_on: string | null
  last_on: string | null
  gift_as_of: string | null
  gift_filing_id: string | null
  supports: number
  supports_count: number
  opposes: number
  opposes_count: number
  spend_as_of: string | null
  spend_filing_id: string | null
}

export interface GiftMonth {
  /** YYYY-MM */
  month: string
  amount: number
  count: number
  as_of: string
  filing_id: string
}

export interface SpendMonth {
  month: string
  supports: number
  opposes: number
  count: number
  as_of: string
  filing_id: string
}

export interface DonorProfile {
  committee: DonorCommittee
  /** The period shown: a cycle year, or null for career. */
  cycle: number | null
  cycles: number[]
  totals: DonorTotals
  recipients: DonorRecipient[]
  gift_months: GiftMonth[]
  spend_months: SpendMonth[]
}

/** Who gave to a committee (public.donor_funding). Employers stand for people below the naming threshold. */
export type FundingGiver = 'individual' | 'employer' | 'organization' | 'committee'
/** Contributions, contributions passed on by a conduit, and transfers in. Never added together. */
export type FundingMoney = 'direct' | 'earmarked' | 'transfer'

export interface FunderRow {
  name: string
  /** Committees only: the page and ID of the giving committee, when it is on file. */
  slug?: string
  fec_id?: string
  /** The filing gave the committee's name and no FEC ID; exactly one committee has that name. */
  linked_by_name?: true
  /** Individuals only: as filed on their latest contribution. */
  employer?: string
  occupation?: string
  amount: number
  gifts: number
  first_on?: string
  last_on?: string
  filing_id?: string
}

/** One kind of money from one kind of giver: its total over every giver, and the largest rows. */
export interface FundingList {
  giver: FundingGiver
  money: FundingMoney
  amount: number
  gifts: number
  /** Null for career, where a giver can be in more than one cycle. */
  funders: number | null
  last_on: string | null
  as_of: string
  filing_id: string | null
  rows: FunderRow[]
}

export interface DonorFunding {
  cycle: number | null
  jurisdiction: string
  /** Data date of the newest load for the period; null when none has run. */
  loaded_as_of: string | null
  /** Set for a House or Senate campaign committee, whose receipts are on the candidate's own page. */
  candidate: { slug: string, full_name: string } | null
  /** Total receipts from the committee's own reports, its own figure. */
  reported: { receipts: number, coverage_end_on: string | null, as_of: string, source_file: string } | null
  lists: FundingList[]
}

export type DonorProfileResult = DonorProfile | { redirect: string } | null

export interface DonorDirectoryRow {
  slug: string
  name: string
  fec_id: string | null
  committee_type: string | null
  designation: string | null
  connected_org: string | null
  state: string | null
  party: string | null
  kind: DonorKind
  direct: number
  direct_count: number
  recipients: number
  /** Direct gifts by the recipient's party. Shares of `direct`; never another kind of money. */
  to_dem: number
  to_rep: number
  to_other: number
  direct_as_of: string | null
  direct_filing_id: string | null
  supports: number
  supports_count: number
  opposes: number
  opposes_count: number
  outside_as_of: string | null
  outside_filing_id: string | null
}

export interface DonorDirectoryResult {
  cycle: number | null
  total: number
  as_of: string | null
  /** Committees in the period by kind, before filters. */
  kinds: Partial<Record<DonorKind, number>>
  rows: DonorDirectoryRow[]
}
