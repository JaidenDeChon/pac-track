/**
 * Lobbying pages (/lobbying, /lobbying/[slug], /lobbying/firms/[slug]). Design draft: see
 * docs/design-drafts/lobbying.md.
 *
 * Three kinds of money appear here and are never added together:
 *  - an organization's own lobbying expenses (LD-2, filed by the organization)
 *  - a lobbying firm's income from one client (LD-2, filed by the firm)
 *  - contributions listed on LD-203 reports, themselves kept apart by type
 * An organization's own expenses can already include what it pays firms, so the first two overlap.
 * Every amount covers a whole report, so none is split by issue, bill or office.
 */

/** One lobbying activity (issue area) on a report. */
export interface LobbyActivity {
  /** LDA general issue area code, e.g. TAX. */
  issue_code: string
  /** The filer's own words, cut with an ellipsis when long. */
  words: string | null
  /** Offices contacted, as lda.gov names them. */
  offices: string[]
  /** Bill numbers in the filer's words, e.g. "S.1582". */
  bills: string[]
}

export interface LobbyistListing {
  name: string
  /** Earlier government positions, as disclosed. */
  position: string | null
}

/** One LD-1 registration or LD-2 quarterly report. */
export interface LobbyReport {
  filing_uuid: string
  /** LDA type code: Q1..Q4, 1A..4A (amendments), 1T..4T (terminations), a trailing Y (no activity), RR and RA (registrations). */
  filing_type: string
  year: number
  quarter: number
  registrant_id: number
  client_id: number
  client_name: string
  /** Slug of the organization this client is, when it is matched to one. */
  organization: string | null
  income: number | null
  expenses: number | null
  posted_on: string
  issue_codes: string[]
  /** Null when the report's activities are not loaded. */
  activities: LobbyActivity[] | null
  lobbyists: LobbyistListing[] | null
}

/** A report with the filing that replaces it, if one does. */
export interface LobbyReportInEffect extends LobbyReport {
  superseded_by: string | null
}

export interface LobbyOrganization {
  slug: string
  name: string
  state: string | null
  /** LDA registrant ID of the organization's own reports; null when only firms report for it. */
  registrant_id: number | null
  /** PAC the organization names on its LD-203 report, with its donor page when there is one. */
  pac: { name: string, slug: string | null } | null
  /** False when the stored issue areas of its own report are cut short. */
  issues_complete: boolean
}

export interface LobbyPeriod {
  /** e.g. "2026-q3", as in the URL. */
  key: string
  year: number
  quarter: number
}

/** What a sample covers, shown in stamps while the pages read one. */
export interface LobbySample {
  label: string
  note: string
}

/** One amount from one report, or from several of the same kind. */
export interface LobbyAmount {
  /** Null when no report gives an amount (under $5,000, or left blank). */
  amount: number | null
  /** Reports the amount comes from. */
  reports: number
  as_of: string
  /** The newest of those reports. */
  filing_uuid: string
}

/** An organization's own expenses, with what an amendment replaced. */
export interface LobbyOwnAmount extends LobbyAmount {
  /** Amount on the report this one replaced, when it is different. */
  replaced: { amount: number | null, filing_uuid: string, as_of: string } | null
}

export interface LobbyOrgRow {
  slug: string
  name: string
  state: string | null
  own: LobbyOwnAmount | null
  firms_paid: LobbyAmount | null
  firms: number
  issue_codes: string[]
  issues_complete: boolean
}

export interface LobbyFirmRow {
  registrant_id: number
  name: string
  /** Slug of the firm's page, when all of its reports for the quarter are loaded. */
  slug: string | null
  income: LobbyAmount | null
  clients: number
  issue_codes: string[]
}

export interface LobbyDirectoryResult {
  view: 'organizations' | 'firms'
  period: LobbyPeriod
  periods: LobbyPeriod[]
  total: number
  /** Issue areas on file for the quarter, with how many rows list each. */
  issues: { code: string, count: number }[]
  organizations: LobbyOrgRow[]
  firms: LobbyFirmRow[]
  as_of: string
  sample: LobbySample | null
}

/** One client and firm pair for a quarter. */
export interface LobbyEngagement {
  key: string
  /** The other side: the firm on an organization's page, the client on a firm's page. */
  name: string
  /** Page of the other side, when there is one. */
  path: string | null
  /** The client's name as filed, when it differs from the page's name. */
  filed_as: string | null
  income: LobbyAmount
  issue_codes: string[]
  /** "new": registered this quarter. "ended": the report says the engagement ended. */
  change: 'new' | 'ended' | null
  /** The firm reported no lobbying activity. */
  no_activity: boolean
}

export interface LobbyQuarter extends LobbyPeriod {
  own: LobbyAmount | null
  firms_paid: LobbyAmount | null
  firms: number
}

export interface LobbyIssue {
  code: string
  /** Reports that list the area. */
  reports: number
  /** True when the organization's own report lists it. */
  own: boolean
  words: { filed_by: string, self: boolean, words: string, filing_uuid: string, posted_on: string }[]
}

export interface LobbyBill {
  /** e.g. "S.1582" */
  key: string
  /** Reports that name it. */
  reports: number
  issue_codes: string[]
  filed_by: string[]
  filing_uuid: string
  posted_on: string
}

export interface LobbyOffice {
  name: string
  reports: number
}

export interface LobbyLobbyist {
  key: string
  name: string
  filed_by: string
  self: boolean
  position: string | null
  /** The report that disclosed the position (this quarter's, else the newest that lists one). */
  position_filing: string | null
  position_as_of: string | null
}

/** An organization's own LD-203 report. Lobbyists' personal reports are left out. */
export interface LobbyContributionReport {
  filing_uuid: string
  period_label: string
  as_of: string
  /** Null when the items are not loaded. */
  items: LobbyContributionItem[] | null
}

export interface LobbyContributionItem {
  /** feca (campaign contribution), he (honorary expenses), me (meeting expenses), ple, pic. */
  type: string
  payee: string
  honoree: string
  amount: number
  contributed_on: string
}

export interface LobbyFilingRow {
  filing_uuid: string
  filing_type: string
  year: number
  quarter: number
  filed_by: string
  self: boolean
  client: string
  income: number | null
  expenses: number | null
  posted_on: string
  superseded: boolean
}

export interface LobbyOrgProfile {
  organization: LobbyOrganization
  /** Every client name the reports use for it. */
  names: string[]
  period: LobbyPeriod
  periods: LobbyPeriod[]
  own: LobbyOwnAmount | null
  firms_paid: LobbyAmount | null
  firms: LobbyEngagement[]
  /** Firms working through another firm ("X on behalf of Y"); their income is not in firms_paid. */
  through: LobbyEngagement[]
  quarters: LobbyQuarter[]
  issues: LobbyIssue[]
  bills: LobbyBill[]
  offices: LobbyOffice[]
  lobbyists: LobbyLobbyist[]
  contributions: LobbyContributionReport | null
  filings: LobbyFilingRow[]
  as_of: string
  sample: LobbySample | null
}

export interface LobbyFirmProfile {
  firm: { registrant_id: number, slug: string, name: string }
  period: LobbyPeriod
  periods: LobbyPeriod[]
  income: LobbyAmount | null
  clients: LobbyEngagement[]
  issues: { code: string, clients: number }[]
  filings: LobbyFilingRow[]
  as_of: string
  sample: LobbySample | null
}
