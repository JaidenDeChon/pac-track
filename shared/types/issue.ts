/*
 * Issue page shapes. While tags and roll calls are not loaded, the page reads a fixture of this
 * shape (app/utils/issue-fixtures); the database read will return the same shape.
 */

export type IssueStance = 'supports' | 'opposes'
/** A group's side on the anchor bill: the bill the money split is keyed to. */
export type Side = 'favor' | 'opposed'
export type VoteCast = 'yea' | 'nay' | 'not_voting'

export interface IssueSource {
  label: string
  url: string
  /** Publication date of the source, when it gives one. */
  date?: string | null
}

/** An organization with a documented position, and the FEC committees connected to it. */
export interface IssueGroup {
  key: string
  name: string
  committees: { committeeId: string, name: string }[]
}

/** A position with evidence (PLAN.md, Tag pipeline). Only tags that match their source reach readers. */
export interface IssueTag {
  group: string
  bill: string
  stance: IssueStance
  source: IssueSource
  /** Verbatim words from the source. */
  excerpt?: string | null
  /** Date the source was last checked against the claim. */
  checkedOn: string
  verification: 'confirmed' | 'source_changed' | 'source_gone'
  /** Copy of the source kept by pac-track, when one is on file. */
  archivedUrl?: string | null
}

export interface IssueVote {
  chamber: 'senate' | 'house'
  date: string
  yea: number
  nay: number
  notVoting?: number
  rollCall: string
  source: IssueSource
}

export interface IssueBill {
  key: string
  /** e.g. "S. 2938" */
  number: string
  congress: number
  title: string
  /** e.g. "Signed into law June 25, 2022 (Public Law 117-159)" */
  status: string
  doesLine: string
  costLine: string | null
  sources: IssueSource[]
  votes: IssueVote[]
  /** Which chamber's members the money-next-votes boxes cover. */
  moneyChamber?: 'senate' | 'house'
}

export interface IssueCommitteeMoney {
  committeeId: string
  direct: number
  supporting: number
  opposing: number
  /** Candidates who received direct contributions. */
  recipients: number
  lastDate: string | null
  filing: string | null
  /**
   * The PAC's own direct contributions this cycle to members serving now, by how they voted on
   * the anchor bill's roll call. Its own giving, kept apart from the group's statement.
   */
  toMembersByVote?: Record<VoteCast, { amount: number, members: number }>
}

export interface IssueRecipient {
  candidateId: string
  name: string
  party: string
  office: string
  state: string
  district: string
  amount: number
  count: number
}

export interface IssueOutsideRow extends Omit<IssueRecipient, 'count'> {
  committeeId: string
  kind: 'supporting' | 'opposing'
}

export interface IssueMember {
  bioguide: string
  name: string
  state: string
  party: string
  vote: VoteCast
  /** Direct contributions this cycle from PACs of groups in favor of the anchor bill. */
  fromFavor: number
  fromOpposed: number
}

/** The generated money part of a fixture. */
export interface IssueFixtureData {
  committees: IssueCommitteeMoney[]
  recipients: Record<Side, IssueRecipient[]>
  recipientCounts: Record<Side, number>
  byState: { side: Side, state: string, amount: number }[]
  outside: IssueOutsideRow[]
  senators: IssueMember[]
}

export interface IssuePage {
  slug: string
  name: string
  /** Plain description of which bills are filed under the issue, and how. */
  scope: string
  scopeSource: IssueSource
  cycle: number
  /** Data date and file of the FEC money figures. */
  moneyAsOf: string
  moneyFile: string
  anchorBill: string
  groups: IssueGroup[]
  bills: IssueBill[]
  tags: IssueTag[]
  data: IssueFixtureData
}
