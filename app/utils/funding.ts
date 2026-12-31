/*
 * Helpers for "Funded by" on donor pages. Contributions, contributions through conduits and transfers
 * in are separate figures; a figure adds givers of one kind of money, never two kinds of money.
 */
import type { DonorFunding, FunderRow, FundingGiver, FundingList, FundingMoney } from '#shared/types/donor'
import { formatDate, formatUsd } from './format'
import { employerLabel, sumUsd } from './money'
import { titleCaseName } from './record'

/** Rows drawn as bars; the table holds every row stored. */
export const FUNDING_BARS = 10

export const GIVERS: Record<FundingGiver, { label: string, one: string, unit: string, column: string, note: string }> = {
  individual: {
    label: 'Individuals', one: 'donor', unit: 'donors', column: 'Donor',
    note: 'Individuals who gave this committee $1,000 or more in a cycle, by name, with the occupation and employer on their latest contribution. Gifts from everyone else are under Employers.'
  },
  employer: {
    label: 'Employers', one: 'employer', unit: 'employers', column: 'Employer',
    note: 'Itemized contributions from individuals who gave this committee less than $1,000 in a cycle, grouped by the employer each reported, which shows where donors work, not gifts from the companies. These donors are not named.'
  },
  organization: {
    label: 'Organizations', one: 'organization', unit: 'organizations', column: 'Organization',
    note: 'Contributions from corporations, unions, tribes and other organizations that are not FEC committees, by name.'
  },
  committee: {
    label: 'Committees', one: 'committee', unit: 'committees', column: 'Committee',
    note: 'Money from other FEC committees. Some filings give a committee\'s name without its FEC ID; the name is linked when exactly one committee has it.'
  }
}

export const MONEY: Record<FundingMoney, { label: string, noun: string }> = {
  direct: { label: 'Contributions', noun: 'Contributions' },
  earmarked: { label: 'Via conduits', noun: 'Contributions through conduits' },
  transfer: { label: 'Transfers in', noun: 'Transfers' }
}

const NAME_NUMERAL = /^(II|III|IV)$/

/** A person's name as filed, in mixed case. People have no acronyms, so WYNN becomes Wynn. */
const personName = (name: string) => (name === name.toUpperCase()
  ? name.replace(/[A-Z]+/g, word => (NAME_NUMERAL.test(word) ? word : word[0] + word.slice(1).toLowerCase()))
  : name)

export function funderName(row: FunderRow, giver: FundingGiver): string {
  if (giver === 'individual') return personName(row.name)
  return titleCaseName(giver === 'employer' ? employerLabel(row.name) : row.name)
}

/** "Physician, Adelson Drug Clinic". Filers often repeat one word in both fields ("Retired"). */
export function funderJob({ occupation, employer }: FunderRow): string {
  return [...new Set([occupation, employer].filter((s): s is string => Boolean(s)).map(titleCaseName))].join(', ')
}

export interface FundingFigure {
  key: string
  label: string
  note: string
  /** Null when nothing of the kind is on file. */
  amount: number | null
  gifts: number
  asOf: string | null
  filing: string | null
}

const FIGURES: { key: string, label: string, note: string, money: FundingMoney, givers: FundingGiver[] }[] = [
  {
    key: 'individuals', label: 'From individuals', money: 'direct', givers: ['individual', 'employer'],
    note: 'Itemized contributions individuals gave the committee, net of refunds.'
  },
  {
    key: 'conduits', label: 'Via conduits', money: 'earmarked', givers: ['individual', 'employer', 'organization', 'committee'],
    note: 'Contributions passed through a conduit such as ActBlue or WinRed, from the committee\'s own report, net of refunds.'
  },
  {
    key: 'organizations', label: 'From organizations', money: 'direct', givers: ['organization'],
    note: 'Contributions from corporations, unions, tribes and other organizations that are not FEC committees, net of refunds.'
  },
  {
    key: 'committees', label: 'From committees', money: 'direct', givers: ['committee'],
    note: 'Contributions from PACs, party committees and campaigns, net of refunds.'
  },
  {
    key: 'transfers', label: 'Transfers in', money: 'transfer', givers: ['committee'],
    note: 'Transfers from affiliated committees and joint fundraising committees.'
  }
]

const newestFiling = (lists: FundingList[]) =>
  lists.map(l => l.filing_id).filter((id): id is string => id !== null).sort((a, b) => Number(b) - Number(a))[0] ?? null

export function fundingFigures(lists: FundingList[]): FundingFigure[] {
  return FIGURES.map(({ key, label, note, money, givers }) => {
    const parts = lists.filter(l => l.money === money && givers.includes(l.giver))
    return {
      key,
      label,
      note,
      amount: parts.length ? sumUsd(parts.map(l => l.amount)) : null,
      gifts: parts.reduce((n, l) => n + l.gifts, 0),
      asOf: parts.map(l => l.as_of).sort()[0] ?? null,
      filing: newestFiling(parts)
    }
  })
}

/** Lists with at least one giver to show. */
export const shownLists = (lists: FundingList[]) => lists.filter(l => l.rows.length > 0)

/** The list a reader sees first: the one with the most money. */
export const largestList = (lists: FundingList[]): FundingList | null =>
  shownLists(lists).reduce<FundingList | null>((top, l) => (!top || l.amount > top.amount ? l : top), null)

/** FEC committee types that report spending or communications, not a committee's receipts (Form 5, 7 and 9 filers). */
const SPENDING_ONLY_TYPES = ['C', 'E', 'I']

/**
 * What the section says in place of lists: why there is nothing to show, never a zero.
 * Null when there are lists. `candidate` sends readers to the page that has the money.
 */
export function fundingGap(funding: DonorFunding | null, committeeType: string | null, period: string): { text: string, candidate?: DonorFunding['candidate'] } | null {
  if (!funding) return { text: 'Unavailable: the funding data for this committee could not be loaded.' }
  if (shownLists(funding.lists).length) return null
  if (funding.candidate) {
    return { text: `This is a campaign committee of ${funding.candidate.full_name}. Money it received is on the candidate's record.`, candidate: funding.candidate }
  }
  if (funding.jurisdiction !== 'us') return { text: 'Unavailable: state filings are loaded for candidates\' committees only.' }
  if (!funding.loaded_as_of) return { text: `Unavailable: the FEC receipts for ${period} are not loaded yet.` }
  if (committeeType && SPENDING_ONLY_TYPES.includes(committeeType)) {
    return { text: 'Unavailable: this filer reports its spending to the FEC, not all of its receipts, and the FEC files list no contributions to it.' }
  }
  if (!funding.reported) return { text: `Unavailable: the FEC files hold no report of receipts from this committee for ${period}.` }
  if (funding.reported.receipts === 0) return { text: `This committee reported no receipts${coverage(funding)}.` }
  return { text: `No itemized contributions are on file for ${period}. The committee reported ${formatUsd(funding.reported.receipts)} in total receipts${coverage(funding)}, which can include gifts of $200 or less, loans and other receipts.` }
}

const coverage = (funding: DonorFunding) =>
  funding.reported?.coverage_end_on ? ` through ${formatDate(funding.reported.coverage_end_on)}` : ''
