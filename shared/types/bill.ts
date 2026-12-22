/**
 * Bill page data (/bills/[congress]/[bill]). Design draft: see docs/design-drafts/bills.md.
 *
 * Kinds of numbers on this page are kept apart and never added together:
 *  - roll-call vote counts (House Clerk, Senate LIS)
 *  - lobbying filings that name the bill (LDA LD-1/LD-2), with each filing's reported
 *    income or expenses, which cover all of that filing's issues, not this bill alone
 *  - contributions reported on LD-203 by organizations that lobbied on the bill
 * Every number carries its data date (as_of) and its source (roll call or filing ID).
 */

export type VotePosition = 'yea' | 'nay' | 'present' | 'not_voting'
export type BillChamber = 'lower' | 'upper'

export interface BillMember {
  /** Stable key within the roll call. */
  key: string
  /** Name as the chamber prints it on the roll call. */
  name: string
  /** Party at the time of the vote, FEC-style code (DEM, REP, IND). Null when not joined yet. */
  party: string | null
  state: string | null
  /** Record page slug, when the member is matched to a person. */
  slug: string | null
  position: VotePosition
}

export interface RollCall {
  /** e.g. 'senate-119-1-318' */
  key: string
  chamber: BillChamber
  /** Congress and session, e.g. '119-1'. */
  session: string
  roll_number: number
  voted_on: string
  question: string
  result: string
  /** Final passage in this chamber; the page opens on the latest passage vote. */
  passage: boolean
  yea: number
  nay: number
  present: number
  not_voting: number
  /** Counts by party, from the chamber's own totals. */
  by_party: { party: string, yea: number, nay: number, present: number, not_voting: number }[]
  /** Every member's position. Empty when member records are not loaded for this roll call. */
  members: BillMember[]
  source_url: string
  as_of: string
}

export interface BillDocument {
  kind: 'crs_summary' | 'cbo_estimate' | 'bill_text' | 'public_law'
  title: string
  published_on: string | null
  url: string
}

/** Two reviewed lines (PLAN.md, Bill summaries). */
export interface BillSummary {
  does_line: string
  cost_line: string | null
  /** Sources the lines were written from: CRS summary, CBO estimate, bill text. */
  sources: BillDocument[]
  approved_on: string | null
}

export interface BillAction {
  on: string
  label: string
  /** Roll call this step was decided by, if any. */
  roll_call_key: string | null
}

/** One LDA filing whose activity text names the bill. */
export interface LobbyingFiling {
  filing_uuid: string
  /** LDA type code: Q1..Q4, 1A..4A (amendments), 1T..4T (terminations), RR (registration), RA. */
  filing_type: string
  filing_year: number
  /** 1..4; registrations carry the quarter they were filed in. */
  quarter: number
  registrant: string
  client: string
  /** Lobbying firm income for the client, or an organization's own expenses. Covers every issue in the filing. */
  income: number | null
  expenses: number | null
  issue_codes: string[]
  /** The filer's own words naming the bill. Null when not stored. */
  description: string | null
  posted_on: string
  /** True when a later filing for the same registrant, client and period replaces this one. */
  superseded: boolean
}

/** Filings naming the bill, per quarter. */
export interface LobbyingQuarter {
  year: number
  quarter: number
  filings: number
}

/** One LD-203 contribution item from an organization that lobbied on the bill, to a member who voted. */
export interface LobbyistContribution {
  key: string
  /** The organization that filed the LD-203 and lobbied on the bill. */
  organization: string
  /** Contributor as listed, usually the organization's PAC. */
  contributor: string
  payee: string
  /** The member the contribution honored. */
  member_key: string
  amount: number
  contributed_on: string
  filing_uuid: string
  as_of: string
}

export interface LobbyingSummary {
  /** Filings naming the bill, all quarters. */
  filings: number
  clients: number
  registrants: number
  by_quarter: LobbyingQuarter[]
  /** The filings themselves (the full list once loaded from the database). */
  list: LobbyingFiling[]
  /** How the counts were taken, shown in the ⓘ. */
  method: string
  as_of: string
  source: string
}

export interface BillPage {
  jurisdiction: string
  congress: number
  bill_type: string
  number: number
  slug: string
  /** e.g. "S. 1582" */
  label: string
  short_title: string | null
  title: string
  status: 'introduced' | 'passed_one' | 'passed_both' | 'enacted' | 'vetoed' | 'failed'
  public_law: string | null
  introduced_on: string
  sponsor: { name: string, party: string, state: string, slug: string | null }
  /** Earlier numbers the same text was introduced under, which filings may name. */
  related_numbers: string[]
  issues: { slug: string, label: string }[]
  summary: BillSummary | null
  actions: BillAction[]
  roll_calls: RollCall[]
  lobbying: LobbyingSummary
  contributions: LobbyistContribution[]
  /** Organizations whose LD-203 reports are loaded, with their report IDs. */
  contribution_reports: { organization: string, filing_uuid: string, period: string, as_of: string }[]
  documents: BillDocument[]
  source_url: string
  as_of: string
}
