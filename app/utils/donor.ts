/*
 * Helpers for the donor pages (/donors, /donors/[slug]). One kind of money per helper:
 * direct gifts, joint fundraising shares and outside spending are never added together.
 */
import type { DonorKind, DonorRecipient, GiftMonth, SpendMonth } from '#shared/types/donor'
import { formatUsd } from './format'
import { RANGE_FLOOR, RANGE_STEP, SOLO_MAX_SLICES, SOLO_MIN, sumUsd } from './money'
import { districtLabel, partyInfo } from './record'
import { stateName } from './states'

/** Directory groups, as readers see them. */
export const DONOR_KIND_LABELS: Record<DonorKind, string> = {
  pac: 'PACs',
  super: 'Super PACs and outside spenders',
  leadership: 'Leadership PACs',
  party: 'Party committees',
  campaign: 'Campaign committees',
  other: 'Other committees'
}

/** One committee's kind, for the profile eyebrow. */
export const DONOR_KIND_SINGULAR: Record<DonorKind, string> = {
  pac: 'Political action committee',
  super: 'Super PAC',
  leadership: 'Leadership PAC',
  party: 'Party committee',
  campaign: 'Campaign committee',
  other: 'Committee'
}

/** FEC Form 1 interest group category of a connected organization (org_type). */
const ORG_TYPES: Record<string, string> = {
  C: 'Corporation', L: 'Labor organization', M: 'Membership organization', T: 'Trade association',
  V: 'Cooperative', W: 'Corporation without capital stock'
}
export function orgTypeLabel(code: string | null | undefined): string | null {
  return (code && ORG_TYPES[code]) || null
}

/** FEC filing frequency and designation (Form 1), as readers see them. */
const DESIGNATIONS: Record<string, string> = {
  A: 'Authorized by a candidate', B: 'Lobbyist or registrant PAC', D: 'Leadership PAC',
  J: 'Joint fundraising committee', P: 'Principal campaign committee', U: 'Unauthorized'
}
export function designationLabel(code: string | null | undefined): string | null {
  return (code && DESIGNATIONS[code]) || null
}

/** Short seat label for a recipient: "Senate · AZ", "House · AZ-07", "AZ State Senate". */
export function seatLabel(r: Pick<DonorRecipient, 'jurisdiction' | 'chamber' | 'state' | 'district'>): string {
  if (!r.state || !r.chamber) return 'Office not listed'
  if (r.jurisdiction && r.jurisdiction !== 'us') return `${r.state.toUpperCase()} State ${r.chamber === 'upper' ? 'Senate' : 'House'}`
  if (r.chamber === 'upper') return `Senate · ${r.state.toUpperCase()}`
  return `House · ${districtLabel(r.state, r.district) ?? `${r.state.toUpperCase()} at large`}`
}

export type PartyGroup = 'dem' | 'rep' | 'oth'
export const partyGroup = (party: string | null | undefined): PartyGroup => {
  const cls = partyInfo(party).cls
  return cls === 'p-dem' ? 'dem' : cls === 'p-rep' ? 'rep' : 'oth'
}
export const PARTY_GROUP_LABELS: Record<PartyGroup, string> = { dem: 'Democratic', rep: 'Republican', oth: 'Other and independent' }

/** Amounts of one kind (picked by `amount`) grouped by recipient party. Rows below zero are left out. */
export function byParty(recipients: DonorRecipient[], amount: (r: DonorRecipient) => number): Record<PartyGroup, { amount: number, count: number }> {
  const out: Record<PartyGroup, { amount: number, count: number }> = { dem: { amount: 0, count: 0 }, rep: { amount: 0, count: 0 }, oth: { amount: 0, count: 0 } }
  for (const r of recipients) {
    const a = amount(r)
    if (a <= 0) continue
    const g = out[partyGroup(r.party)]
    g.amount = sumUsd([g.amount, a])
    g.count++
  }
  return out
}

/** Amounts of one kind by office: Senate, House, then state offices. */
export function byChamber(recipients: DonorRecipient[], amount: (r: DonorRecipient) => number): { key: string, label: string, amount: number, count: number }[] {
  const groups = [
    { key: 'senate', label: 'U.S. Senate', test: (r: DonorRecipient) => r.jurisdiction === 'us' && r.chamber === 'upper' },
    { key: 'house', label: 'U.S. House', test: (r: DonorRecipient) => r.jurisdiction === 'us' && r.chamber === 'lower' },
    { key: 'state', label: 'State offices', test: (r: DonorRecipient) => !!r.jurisdiction && r.jurisdiction !== 'us' },
    { key: 'none', label: 'Office not listed', test: (r: DonorRecipient) => !r.jurisdiction || !r.chamber }
  ]
  return groups.map((g) => {
    const rows = recipients.filter(r => g.test(r) && amount(r) > 0)
    return { key: g.key, label: g.label, amount: sumUsd(rows.map(amount)), count: rows.length }
  })
}

/** Amounts of one kind by the recipient's state. */
export function byState(recipients: DonorRecipient[], amount: (r: DonorRecipient) => number): Record<string, number> {
  const out: Record<string, number> = {}
  for (const r of recipients) {
    const a = amount(r)
    if (a <= 0 || !r.state) continue
    out[r.state] = sumUsd([out[r.state] ?? 0, a])
  }
  return out
}

export interface RecipientBand {
  key: string
  label: string
  low: number
  members: DonorRecipient[]
  amount: number
}

/**
 * The committee's direct gifts as the PAC donut on the record page draws them, turned around:
 * recipients given $10,000 or more get their own slice (up to 12), everyone else is grouped
 * in $1,000 ranges, with ranges under $2,000 merged.
 */
export function recipientSlices(recipients: DonorRecipient[]): { solo: DonorRecipient[], bands: RecipientBand[], given: number, refunds: DonorRecipient[] } {
  const positive = recipients.filter(r => r.direct > 0).sort((a, b) => b.direct - a.direct || a.full_name.localeCompare(b.full_name))
  const solo = positive.filter(r => r.direct >= SOLO_MIN).slice(0, SOLO_MAX_SLICES)
  const soloSet = new Set(solo)
  const groups = new Map<number, DonorRecipient[]>()
  for (const r of positive) {
    if (soloSet.has(r)) continue
    const k = r.direct >= SOLO_MIN ? SOLO_MIN : r.direct < RANGE_FLOOR ? 0 : Math.floor(r.direct / RANGE_STEP) * RANGE_STEP
    groups.set(k, [...(groups.get(k) ?? []), r])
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
  return { solo, bands, given: sumUsd(positive.map(r => r.direct)), refunds: recipients.filter(r => r.direct < 0) }
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export interface SeriesBar {
  key: string
  /** Full label, e.g. "Mar 2026" or "Q1 2026". */
  label: string
  /** Axis label, shown on ticks only. */
  tick: string | null
  value: number
  count: number
  asOf: string | null
  filing: string | null
}

function monthsBetween(first: string, last: string): string[] {
  const out: string[] = []
  let [y, m] = first.split('-').map(Number) as [number, number]
  const [ly, lm] = last.split('-').map(Number) as [number, number]
  while (y < ly || (y === ly && m <= lm)) {
    out.push(`${y}-${String(m).padStart(2, '0')}`)
    m++
    if (m > 12) {
      m = 1
      y++
    }
  }
  return out
}

interface MonthValue { month: string, value: number, count: number, as_of: string | null, filing_id: string | null }

/**
 * Bars for a "Giving over time" chart: monthly for one cycle (its two years), quarterly for career.
 * Empty months between the first and last get a zero bar so the gaps show.
 */
export function timeSeries(months: MonthValue[], cycle: number | null): SeriesBar[] {
  const keys = months.map(m => m.month).sort()
  if (!keys.length && cycle === null) return []
  // A cycle shows its two years in full, plus any month outside them that has data.
  const first = cycle !== null && (!keys[0] || `${cycle - 1}-01` < keys[0]) ? `${cycle - 1}-01` : keys[0]!
  const last = cycle !== null && (!keys.at(-1) || `${cycle}-12` > keys.at(-1)!) ? `${cycle}-12` : keys.at(-1)!
  const byMonth = new Map(months.map(m => [m.month, m]))
  const all = monthsBetween(first, last)
  if (cycle !== null) {
    return all.map((k) => {
      const m = byMonth.get(k)
      const [y, mm] = k.split('-').map(Number) as [number, number]
      return {
        key: k,
        label: `${MONTHS[mm - 1]} ${y}`,
        tick: mm === 1 ? `Jan ${y}` : mm % 3 === 1 ? MONTHS[mm - 1]! : null,
        value: m?.value ?? 0,
        count: m?.count ?? 0,
        asOf: m?.as_of ?? null,
        filing: m?.filing_id ?? null
      }
    })
  }
  const quarters = new Map<string, SeriesBar>()
  for (const k of all) {
    const [y, mm] = k.split('-').map(Number) as [number, number]
    const q = Math.ceil(mm / 3)
    const key = `${y}-Q${q}`
    const bar = quarters.get(key) ?? { key, label: `Q${q} ${y}`, tick: q === 1 ? String(y) : null, value: 0, count: 0, asOf: null, filing: null }
    const m = byMonth.get(k)
    if (m) {
      bar.value = sumUsd([bar.value, m.value])
      bar.count += m.count
      if (!bar.asOf || (m.as_of && m.as_of > bar.asOf)) bar.asOf = m.as_of
      bar.filing = m.filing_id ?? bar.filing
    }
    quarters.set(key, bar)
  }
  return [...quarters.values()]
}

export const giftSeries = (months: GiftMonth[], cycle: number | null) =>
  timeSeries(months.map(m => ({ month: m.month, value: m.amount, count: m.count, as_of: m.as_of, filing_id: m.filing_id })), cycle)

export const spendSeries = (months: SpendMonth[], stance: 'supports' | 'opposes', cycle: number | null) =>
  timeSeries(months.filter(m => m[stance] !== 0).map(m => ({ month: m.month, value: m[stance], count: m.count, as_of: m.as_of, filing_id: m.filing_id })), cycle)

/** A rounded axis top and step for bars up to `max`, with four or fewer gridlines. */
export function axisSteps(max: number): number[] {
  if (max <= 0) return []
  const p = 10 ** Math.floor(Math.log10(max))
  const step = [1, 2, 2.5, 5, 10].map(m => m * p / 4).find(s => max / s <= 4) ?? p
  const out: number[] = []
  for (let v = step; v < max + step; v += step) out.push(v)
  return out
}

/** "Registered in Illinois" for the header, or null when the filing lists no state. */
export function registeredIn(state: string | null): string | null {
  return state ? `Registered in ${stateName(state)}` : null
}
