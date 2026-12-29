import type { LatestList, LatestOutsideSpending, LatestVote } from '#shared/types/latest'
import { billCode } from '#shared/utils/search'
import { chamberName, tally } from './bill'
import { formatDate, formatUsd } from './format'

/** Whole dollars. An amount under a dollar says so, because it would round to $0. */
export function formatAmount(amount: number): string {
  if (amount !== 0 && Math.abs(amount) < 1) return 'Under $1'
  return formatUsd(amount)
}

/** What was voted on: the bill, or the question when the vote was not on a bill. */
export function voteSubject(vote: LatestVote): string {
  if (vote.bill) return `${billCode({ jurisdiction: 'us', ...vote.bill })} · ${vote.bill.title}`
  return vote.question ?? 'Question unavailable'
}

/** The count and outcome, then the question when the subject is a bill: "218–214 · Passed · On Passage". */
export function voteOutcome(vote: LatestVote): string {
  const count = vote.yea !== null && vote.nay !== null ? tally({ yea: vote.yea, nay: vote.nay }) : null
  return [count, vote.result ?? 'Result unavailable', vote.bill && vote.question].filter(Boolean).join(' · ')
}

/** "House roll call 383, 119-2" */
export function voteSource(vote: Pick<LatestVote, 'chamber' | 'roll_number' | 'session'>): string {
  return `${chamberName(vote.chamber)} roll call ${vote.roll_number}, ${vote.session}`
}

export const STANCE_LABEL: Record<LatestOutsideSpending['stance'], string> = {
  supports: 'Supporting',
  opposes: 'Opposing'
}

/** Why a list has no rows, or null when it has some. Missing data is never shown as zero. */
export function emptyReason(list: LatestList<unknown>): string | null {
  if (list.rows?.length) return null
  if (!list.rows || !list.as_of) return 'Unavailable'
  return `None on file as of ${formatDate(list.as_of)}`
}

/** How current a list is: its source's data date, or its newest row's when that is unknown. Each row has its own in its ⓘ. */
export function listDate(list: LatestList<{ as_of: string }>): string | null {
  return list.as_of ?? list.rows?.[0]?.as_of ?? null
}
