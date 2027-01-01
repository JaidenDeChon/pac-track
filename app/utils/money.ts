import type { CampaignSummary, CommitteeDonor, LinkedCampaignSummary } from '#shared/types/official'
import { formatUsd } from './format'

/** Short money for big figures so they fit narrow cells: $4.84M, $503K, $9,000. */
export function compactUsd(amount: number): string {
  const sign = amount < 0 ? '−' : ''
  const n = Math.abs(amount)
  if (n >= 1e9) return `${sign}$${(n / 1e9).toFixed(2)}B`
  if (n >= 1e6) return `${sign}$${(n / 1e6).toFixed(2)}M`
  if (n >= 1e4) return `${sign}$${Math.round(n / 1e3)}K`
  return `${sign}${formatUsd(n)}`
}

/** Whole dollars, with a minus sign for refunds: "−$1,000". */
export function signedUsd(amount: number): string {
  return amount < 0 ? `−${formatUsd(-amount)}` : formatUsd(amount)
}

/** Share of a whole, one decimal: "12.3%". A zero whole gives "0.0%". */
export function formatShare(part: number, whole: number): string {
  return `${(whole ? (part / whole) * 100 : 0).toFixed(1)}%`
}

/** Sums dollar amounts in whole cents so totals stay exact. Use only on amounts of one kind. */
export function sumUsd(amounts: number[]): number {
  return amounts.reduce((s, a) => s + Math.round(a * 100), 0) / 100
}

// PAC donut: federal limits keep any one PAC's share small, so the top givers get
// their own slice and everyone else is grouped in $1,000 ranges (locked design, Dec 18).
/** The five categorical chart colours, in order, for charts with one colour per item. */
export const CHART_PALETTE = ['var(--pt-chart-1)', 'var(--pt-chart-2)', 'var(--pt-chart-3)', 'var(--pt-chart-4)', 'var(--pt-chart-5)'] as const

export const SOLO_MIN = 10_000
export const SOLO_MAX_SLICES = 12
export const RANGE_STEP = 1_000
/** Ranges below this are merged into one "Under $2,000" group, too thin to point at otherwise. */
export const RANGE_FLOOR = 2_000

export interface PacBand {
  key: string
  label: string
  /** Inclusive lower bound in dollars; 0 for the bottom group. */
  low: number
  members: CommitteeDonor[]
  amount: number
}

export interface PacSlices {
  solo: CommitteeDonor[]
  bands: PacBand[]
  /** Sum of the positive rows drawn in the chart. */
  given: number
  /** Committees whose net for the period is below zero (refunds), listed in the table only. */
  refunds: CommitteeDonor[]
}

/** Direct PAC money only: party committees are their own figure, and JFC shares are never direct money. */
export function directPacs(pacs: CommitteeDonor[]): CommitteeDonor[] {
  return pacs.filter(p => !p.is_party && p.direct !== 0)
}

function bandKey(amount: number): number {
  return amount < RANGE_FLOOR ? 0 : Math.floor(amount / RANGE_STEP) * RANGE_STEP
}

/** Splits direct PAC gifts into own slices (top givers of $10,000 or more) and $1,000 ranges. */
export function pacSlices(pacs: CommitteeDonor[]): PacSlices {
  const positive = directPacs(pacs).filter(p => p.direct > 0).sort((a, b) => b.direct - a.direct || a.name.localeCompare(b.name))
  const solo = positive.filter(p => p.direct >= SOLO_MIN).slice(0, SOLO_MAX_SLICES)
  const soloSet = new Set(solo)
  const groups = new Map<number, CommitteeDonor[]>()
  for (const p of positive) {
    if (soloSet.has(p)) continue
    const k = p.direct >= SOLO_MIN ? SOLO_MIN : bandKey(p.direct)
    groups.set(k, [...(groups.get(k) ?? []), p])
  }
  const bands = [...groups.entries()].sort((a, b) => b[0] - a[0]).map(([low, members]) => ({
    key: `r${low}`,
    low,
    label: low === SOLO_MIN
      ? `${formatUsd(SOLO_MIN)} or more`
      : low === 0 ? `Under ${formatUsd(RANGE_FLOOR)}` : `${formatUsd(low)} to ${formatUsd(low + RANGE_STEP - 1)}`,
    members,
    amount: sumUsd(members.map(m => m.direct))
  }))
  return {
    solo,
    bands,
    given: sumUsd(positive.map(p => p.direct)),
    refunds: directPacs(pacs).filter(p => p.direct < 0)
  }
}

/** Direct PAC givers grouped by size: $10,000 or more together, then $1,000 ranges, then under $2,000. */
export function pacSizeGroups(pacs: CommitteeDonor[]): { key: string, label: string, amount: number, count: number }[] {
  const groups = new Map<number, number[]>()
  for (const p of directPacs(pacs).filter(p => p.direct > 0)) {
    const k = p.direct >= SOLO_MIN ? SOLO_MIN : bandKey(p.direct)
    groups.set(k, [...(groups.get(k) ?? []), p.direct])
  }
  return [...groups.entries()].sort((a, b) => b[0] - a[0]).map(([low, amounts]) => ({
    key: `r${low}`,
    label: low === SOLO_MIN ? `${formatUsd(SOLO_MIN)} or more` : low === 0 ? `Under ${formatUsd(RANGE_FLOOR)}` : `${formatUsd(low)} to ${formatUsd(low + RANGE_STEP - 1)}`,
    amount: sumUsd(amounts),
    count: amounts.length
  }))
}

/** The campaign's own report totals for the period shown (FEC candidate summary file). */
export interface CampaignReport {
  receipts: number
  parts: { key: string, label: string, amount: number }[]
  disbursements: number
  cashEnd: number
  debts: number
  coverageEnd: string | null
  asOf: string
  sources: string[]
  candidateIds: string[]
}

const REPORT_PARTS: { key: keyof CampaignSummary, label: string }[] = [
  { key: 'individual_contributions', label: 'Individuals' },
  { key: 'committee_contributions', label: 'PACs and other committees' },
  { key: 'party_contributions', label: 'Party committees' },
  { key: 'candidate_contributions', label: 'Candidate\'s own money' },
  { key: 'candidate_loans', label: 'Loans from the candidate' },
  { key: 'other_loans', label: 'Other loans' },
  { key: 'transfers_from_authorized', label: 'Transfers from other committees of the candidate' }
]

/** Figures that two separate campaigns would not both report, to the cent, in one cycle. */
const CAMPAIGN_FIGURES = ['receipts', 'individual_contributions', 'committee_contributions', 'cash_start', 'cash_end'] as const

const sharesFigure = (a: CampaignSummary, b: CampaignSummary) =>
  CAMPAIGN_FIGURES.some(k => Number(a[k]) !== 0 && Number(a[k]) === Number(b[k]))

/**
 * Two reports are one campaign's when the FEC links a campaign committee to both candidate IDs. It often drops
 * the link of an ID the person no longer runs under and still lists the report there, so when either ID has no
 * committee the reports' amounts decide.
 */
export function isSameCampaign(a: LinkedCampaignSummary, b: LinkedCampaignSummary): boolean {
  if (a.cycle !== b.cycle) return false
  const committees = a.committee_ids
  const others = b.committee_ids
  if (!committees?.length || !others?.length) return sharesFigure(a, b)
  return committees.some(id => others.includes(id))
}

/**
 * Each campaign once. The FEC file has one row per candidate ID, so a person with two IDs (a House and a
 * Senate one) and one campaign committee gets that committee's money under both. The row with the most
 * receipts is kept: when the two differ, it is the one that also covers the candidate's other committees.
 */
function distinctCampaigns(summaries: LinkedCampaignSummary[]): LinkedCampaignSummary[] {
  const kept: LinkedCampaignSummary[] = []
  for (const s of [...summaries].sort((a, b) => Number(b.receipts) - Number(a.receipts))) {
    if (!kept.some(k => isSameCampaign(k, s))) kept.push(s)
  }
  return kept
}

/**
 * One report figure set for the period: the rows for the cycle shown, or every cycle for career.
 * Flows (receipts, spending and their parts) add across campaigns and cycles; cash and debts are the newest report's.
 * "Other receipts" is the part of the campaign's own receipts total that its listed lines do not cover
 * (offsets, interest, refunds received), shown only when above zero.
 */
export function campaignReport(summaries: LinkedCampaignSummary[]): CampaignReport | null {
  if (!summaries.length) return null
  const campaigns = distinctCampaigns(summaries)
  const newest = [...campaigns].sort((a, b) => (b.coverage_end_on ?? '').localeCompare(a.coverage_end_on ?? '') || b.cycle - a.cycle)[0]!
  const sum = (k: keyof CampaignSummary) => sumUsd(campaigns.map(s => Number(s[k]) || 0))
  const receipts = sum('receipts')
  const parts = REPORT_PARTS.map(p => ({ key: String(p.key), label: p.label, amount: sum(p.key) }))
  const other = sumUsd([receipts, ...parts.map(p => -p.amount)])
  if (other >= 1) parts.push({ key: 'other', label: 'Other receipts', amount: other })
  return {
    receipts,
    parts,
    disbursements: sum('disbursements'),
    cashEnd: Number(newest.cash_end) || 0,
    debts: Number(newest.debts) || 0,
    coverageEnd: newest.coverage_end_on,
    asOf: summaries.map(s => s.as_of).sort().at(-1)!,
    sources: [...new Set(summaries.map(s => s.source_file))],
    candidateIds: [...new Set(summaries.map(s => s.fec_candidate_id))]
  }
}

/** SVG path for a donut slice from angle a0 to a1 (radians, clockwise from 12 o'clock). */
export function arcPath(a0: number, a1: number, outer: number, inner: number): string {
  const p = (a: number, r: number) => `${(Math.sin(a) * r).toFixed(2)} ${(-Math.cos(a) * r).toFixed(2)}`
  const large = a1 - a0 > Math.PI ? 1 : 0
  return `M${p(a0, outer)}A${outer} ${outer} 0 ${large} 1 ${p(a1, outer)}L${p(a1, inner)}A${inner} ${inner} 0 ${large} 0 ${p(a0, inner)}Z`
}

/** Slice paths for positive amounts, in order. A single slice is drawn as a full ring. */
export function donutPaths(amounts: number[], outer = 92, inner = 58): (string | null)[] {
  const total = amounts.reduce((s, a) => s + (a > 0 ? a : 0), 0)
  const drawn = amounts.filter(a => a > 0).length
  let angle = 0
  return amounts.map((a) => {
    if (a <= 0 || !total) return null
    if (drawn === 1) return `${arcPath(0, Math.PI, outer, inner)}${arcPath(Math.PI, Math.PI * 2 - 1e-6, outer, inner)}`
    const a0 = angle
    angle += (a / total) * Math.PI * 2
    return arcPath(a0, angle, outer, inner)
  })
}

function niceCeil(n: number): number {
  if (n <= 0) return 0
  const p = 10 ** Math.floor(Math.log10(n))
  const m = n / p
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p
}

/** Four rising map thresholds from the largest value, rounded to readable amounts. */
export function mapThresholds(values: number[]): number[] {
  const max = Math.max(0, ...values)
  if (!max) return []
  const t = [0.05, 0.15, 0.35, 0.65].map(f => niceCeil(max * f))
  return t.filter((v, i) => i === 0 || v > t[i - 1]!)
}

/** Shade step for a value: 0 for nothing, then 1 to thresholds.length + 1. */
export function mapBin(value: number, thresholds: number[]): number {
  if (value <= 0) return 0
  return 1 + thresholds.filter(t => value >= t).length
}

/** FEC committee types (Form 1), as readers see them. */
const COMMITTEE_TYPES: Record<string, string> = {
  C: 'Communication cost filer', D: 'Delegate committee', E: 'Electioneering communication filer',
  H: 'House campaign', I: 'Independent expenditure filer', N: 'PAC (nonqualified)', O: 'Super PAC',
  P: 'Presidential campaign', Q: 'PAC (qualified)', S: 'Senate campaign', U: 'Single-candidate independent expenditure',
  V: 'Hybrid PAC (nonqualified)', W: 'Hybrid PAC (qualified)', X: 'Party (nonqualified)', Y: 'Party (qualified)',
  Z: 'National party nonfederal account'
}

export function committeeTypeLabel(code: string | null | undefined): string {
  return (code && COMMITTEE_TYPES[code]) || 'Type not listed'
}

/** Employer as filed, for reading: an empty value means the filing listed none. */
export function employerLabel(employer: string): string {
  return employer.trim() ? employer : 'No employer listed'
}

/** Amounts by key, summed per key (one kind of money per call). */
export function totalsBy<T>(rows: T[], key: (row: T) => string, amount: (row: T) => number): Record<string, number> {
  const out: Record<string, number> = {}
  for (const r of rows) {
    const k = key(r)
    out[k] = Math.round(((out[k] ?? 0) + amount(r)) * 100) / 100
  }
  return out
}
