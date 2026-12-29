/**
 * Bill page data (/bills/[congress]/[bill]). Design draft: see docs/design-drafts/bills.md.
 *
 * Kinds of numbers on this page are kept apart and never added together:
 *  - roll-call vote counts (House Clerk, Senate LIS)
 *  - lobbying filings that name the bill or an earlier version (LDA LD-1/LD-2), in three groups
 *    (LobbyingVersion) that are never added together, with each filing's reported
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
  /** The member's campaign money from PACs this cycle: all PAC money, not tied to this bill. Null when not loaded. */
  pac_money: MemberPacMoney | null
}

/**
 * Contributions from PACs and other committees to a member's campaign in one cycle, as the
 * campaign reported them (FEC candidate summary, the "reported receipts" line on record pages).
 */
export interface MemberPacMoney {
  cycle: number
  from_pacs: number
  /** Coverage end date of the campaign's latest report. */
  as_of: string
  /** e.g. "FEC file weball26, candidate S4AZ00139" */
  source: string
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
  kind: 'crs_report' | 'cbo_estimate' | 'bill_text' | 'public_law'
  title: string
  published_on: string | null
  url: string
}

/**
 * The Congressional Research Service summary of the latest summarized version, shown as
 * published (PLAN.md, Bill summaries). pac-track writes no summary of its own.
 */
export interface BillOfficialSummary {
  /** The bill version the summary describes, e.g. "Public Law". */
  version: string
  /** Congress.gov summary version code, e.g. "49". */
  version_code: string
  /** Date of the action that version belongs to. */
  action_on: string
  /** When Congress.gov last updated the summary. */
  as_of: string
  url: string
  /** As Congress.gov publishes it. Rendered as plain text blocks (parseSummaryHtml), never as HTML. */
  text_html: string
}

/** One dated step from the bill status file, shown on the timeline. */
export interface BillAction {
  on: string
  label: string
  kind: 'introduced' | 'committee' | 'vote' | 'passed' | 'law' | 'other'
  chamber: BillChamber | null
  /** Roll call number when a recorded vote decided this step. */
  roll_number: number | null
  /** Key of that roll call when its member votes are loaded (opens it in Votes). */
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
  /** Which tab the filing belongs to (LobbyingVersion). */
  version: LobbyingVersion
}

/**
 * Lobbying on a bill falls in three groups, shown as tabs and never added across them
 * (maintainer's call, Dec 22, 2026):
 *  - after: the filing period starts after the bill became law, or the filer's words name the
 *    public law, its implementation or rulemaking under it (enforcement and upkeep)
 *  - current: otherwise, the filer's words name this bill's number
 *  - earlier: otherwise, they name only an earlier bill under the same name, or the period ended
 *    before this bill was introduced
 */
export type LobbyingVersion = 'current' | 'earlier' | 'after'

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
  /** The filings that name the bill or an earlier version (the full list once loaded from the database). */
  list: LobbyingFiling[]
  /** How the counts were taken, shown in the ⓘ. */
  method: string
  as_of: string
  source: string
}

/**
 * Sections of the bill page, in the order to show them. Stored with the bill so the ingest or a
 * research job can change which sections show and where, with no change to the page.
 */
export type BillSectionKey = 'overview' | 'figures' | 'timeline' | 'votes' | 'lobbyist_money' | 'voter_pac_money' | 'lobbying' | 'sources'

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
  summary: BillOfficialSummary | null
  actions: BillAction[]
  roll_calls: RollCall[]
  lobbying: LobbyingSummary
  contributions: LobbyistContribution[]
  /** Organizations whose LD-203 reports are loaded, with their report IDs. */
  contribution_reports: { organization: string, filing_uuid: string, period: string, as_of: string }[]
  documents: BillDocument[]
  /** Sections to show, in order. */
  sections: BillSectionKey[]
  source_url: string
  /** The bill status file the actions come from (Congress.gov / govinfo BILLSTATUS). */
  status_url: string
  as_of: string
}

/** What the bills index (/bills) shows of a bill. */
export const BILL_LIST_FIELDS = ['jurisdiction', 'congress', 'slug', 'label', 'short_title', 'title', 'status'] as const satisfies readonly (keyof BillPage)[]

export type BillListItem = Pick<BillPage, typeof BILL_LIST_FIELDS[number]>
