import type { BillChamber, BillPage, RollCall, VotePosition } from '#shared/types/bill'
import { formatDate } from './format'

/** "Senate" or "House" for a federal roll call; state chambers name their own later. */
export function chamberName(chamber: BillChamber, jurisdiction = 'us'): string {
  if (jurisdiction !== 'us') return chamber === 'upper' ? 'Senate' : 'House'
  return chamber === 'upper' ? 'Senate' : 'House'
}

/** "Senate bill · 119th Congress" */
export function billEyebrow(bill: Pick<BillPage, 'bill_type' | 'congress' | 'jurisdiction'>): string {
  const kinds: Record<string, string> = {
    s: 'Senate bill', hr: 'House bill', sres: 'Senate resolution', hres: 'House resolution',
    sjres: 'Senate joint resolution', hjres: 'House joint resolution', sconres: 'Senate concurrent resolution', hconres: 'House concurrent resolution'
  }
  return `${kinds[bill.bill_type] ?? 'Bill'} · ${ordinal(bill.congress)} Congress`
}

export function ordinal(n: number): string {
  const v = n % 100
  const suffix = v >= 11 && v <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'
  return `${n}${suffix}`
}

export const STATUS_LABEL: Record<BillPage['status'], string> = {
  introduced: 'Introduced',
  passed_one: 'Passed one chamber',
  passed_both: 'Passed both chambers',
  enacted: 'Became law',
  vetoed: 'Vetoed',
  failed: 'Failed'
}

export const POSITION_LABEL: Record<VotePosition, string> = {
  yea: 'Yea',
  nay: 'Nay',
  present: 'Present',
  not_voting: 'Not voting'
}

/** Chart colors for vote positions. Never party or status colors (DESIGN.md, Color roles). */
export const POSITION_COLOR: Record<VotePosition, string> = {
  yea: 'var(--pt-chart-1)',
  nay: 'var(--pt-chart-2)',
  present: 'var(--pt-chart-4)',
  not_voting: 'transparent'
}

export const POSITIONS: VotePosition[] = ['yea', 'nay', 'present', 'not_voting']

/** "Senate roll call 318, Jun 17, 2025" */
export function rollCallLabel(rc: RollCall): string {
  return `${chamberName(rc.chamber)} roll call ${rc.roll_number}, ${formatDate(rc.voted_on)}`
}

/** Stamp source for a roll call, e.g. "Senate vote 119-1-318" or "House roll call 2025-200". */
export function rollCallSource(rc: RollCall): string {
  return rc.chamber === 'upper' ? `Senate vote ${rc.session}-${rc.roll_number}` : `House roll call ${rc.voted_on.slice(0, 4)}-${rc.roll_number}`
}

/** Short tally: "68–30". */
export function tally(rc: Pick<RollCall, 'yea' | 'nay'>): string {
  return `${rc.yea}–${rc.nay}`
}

/** "Q3 2025" */
export function quarterLabel(year: number, quarter: number): string {
  return `Q${quarter} ${year}`
}

/** LDA filing type in words: Q2 report, Q2 amendment, Q3 termination, registration. */
export function ldaTypeLabel(code: string): string {
  if (code === 'RR') return 'Registration'
  if (code === 'RA') return 'Registration amendment'
  const m = /^([1-4])([ATY]?)$|^Q([1-4])$/.exec(code)
  if (!m) return code
  const q = m[1] ?? m[3]
  if (m[2] === 'A') return `Q${q} amendment`
  if (m[2] === 'T') return `Q${q} termination`
  return `Q${q} report`
}

/** Days between two ISO dates (b minus a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)
}

/** LDA general issue area codes used on bill pages. */
export const LDA_ISSUES: Record<string, string> = {
  BAN: 'Banking',
  FIN: 'Financial institutions, investments, securities',
  CDT: 'Commodities',
  SCI: 'Science and technology',
  TAX: 'Taxation',
  CPI: 'Computer industry',
  CPT: 'Copyright, patent, trademark'
}
