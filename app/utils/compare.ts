/*
 * Figures for the compare page (/compare). Two officials or two donors, side by side.
 * Each row is one kind of money with each side's own amount. No function here adds two kinds
 * together, and none adds the two sides together.
 */
import type { DonorProfile, DonorRecipient } from '#shared/types/donor'
import type { CommitteeDonor, JurisdictionMoney, OfficialRecord } from '#shared/types/official'
import type { SharedKind, SharedSort } from '#shared/utils/compare'
import { byParty, PARTY_GROUP_LABELS, seatLabel, type PartyGroup } from './donor'
import { formatCount, formatDate } from './format'
import { campaignReport, committeeTypeLabel, compactUsd, directPacs, formatShare, signedUsd, sumUsd } from './money'
import { COMPARE_KINDS, reportSource, totalsValue, type CompareKind } from './race'
import { filingSource, titleCaseName } from './record'
import { stateName } from './states'

/** The parts of a record page the comparison uses. Named individual donors are not among them. */
export type ComparedOfficial = Pick<OfficialRecord, 'person' | 'cycle' | 'cycles' | 'terms' | 'candidacies' | 'doubts' | 'summaries'> & {
  money: Pick<JurisdictionMoney, 'jurisdiction' | 'totals' | 'pacs' | 'states'>[]
}
export type ComparedDonor = Pick<DonorProfile, 'committee' | 'cycle' | 'cycles' | 'totals' | 'recipients'>

/** One side's figure in a row. */
export interface SideValue {
  /** The number the bar draws and the table sorts by. */
  amount: number
  /** Short text beside the bar, and the exact figure for the table. */
  text: string
  exact: string
  /** Second line under the figure. */
  note?: string
  asOf: string | null
  source: string | null
}

/** One line of the comparison. A null side has nothing on file for it: shown in words, never as zero. */
export interface CompareRow {
  key: string
  label: string
  /** What the figure is, for the ⓘ. */
  about?: string
  /** Second line under the label. */
  sub?: string
  /** Page the label links to. */
  to?: string
  /** Party of the person the row is about; undefined when the row is not about a person. */
  party?: string | null
  a: SideValue | null
  b: SideValue | null
}

/** Words for a side with nothing on file. An official's figure may only not be loaded; a donor's was not found. */
export const MISSING_OFFICIAL = 'Unavailable'
export const MISSING_DONOR = 'None on file'

export interface CompareGroup {
  key: string
  title?: string
  /** What each side's figures in the group cover, e.g. "Through Sep 30, 2026". */
  covers?: { a: string, b: string }
  rows: CompareRow[]
}

/** A pair of values, one for each side. */
export interface Pair<T> { a: T, b: T }
const both = <T, R>(pair: Pair<T>, fn: (side: T) => R): Pair<R> => ({ a: fn(pair.a), b: fn(pair.b) })

const usd = (amount: number, asOf: string | null, source: string | null, note?: string): SideValue =>
  ({ amount, text: compactUsd(amount), exact: signedUsd(amount), note, asOf, source })

/** Gifts from one donor to one person are small enough to show in full. */
const gift = (amount: number, asOf: string | null, source: string | null): SideValue =>
  ({ ...usd(amount, asOf, source), text: signedUsd(amount) })

const PERCENT = 100
const share = (part: number, whole: number, note: string, asOf: string | null, source: string | null): SideValue =>
  ({ amount: (part / whole) * PERCENT, text: formatShare(part, whole), exact: `${formatShare(part, whole)} (${signedUsd(part)})`, note, asOf, source })

/** Bars of shares are drawn on a scale from 0 to this. */
export const SHARE_SCALE = PERCENT

// Officials ----------------------------------------------------------------------

/** Kinds on the record page that the race page does not compare. Listed only when a side has some. */
const MORE_KINDS: CompareKind[] = [
  {
    key: 'party',
    label: 'From party committees',
    note: 'Direct contributions from party committees, net of refunds.',
    value: (c, j) => totalsValue(c, j, 'direct_party', 'direct_party_count', 'direct_as_of', 'direct_filing_id')
  },
  {
    key: 'repay',
    label: 'Loan repayments to the candidate',
    note: 'Repayments of the candidate\'s loans by the campaign.',
    value: (c, j) => totalsValue(c, j, 'candidate_loan_repayments', 'candidate_loan_repayments_count', 'self_as_of', 'self_filing_id')
  },
  {
    key: 'jfc',
    label: 'Joint fundraising transfers',
    note: 'Transfers in from joint fundraising committees, as the campaign reported them.',
    value: (c, j) => totalsValue(c, j, 'jfc_transfers', 'jfc_transfers_count', 'jfc_as_of', 'jfc_filing_id')
  },
  {
    key: 'own',
    label: 'From the candidate\'s other campaigns',
    note: 'Money from the candidate\'s own other campaign committees. It moves within the candidate\'s campaigns, so it is not counted as PAC money.',
    value: (c, j) => totalsValue(c, j, 'own_committee_transfers', 'own_committee_transfers_count', 'own_transfers_as_of', 'own_transfers_filing_id')
  },
  {
    key: 'coord',
    label: 'Coordinated party spending',
    note: 'Spent by a party committee in coordination with the campaign, not received by it.',
    value: (c, j) => totalsValue(c, j, 'coordinated_party', 'coordinated_party_count', 'coordinated_as_of', 'coordinated_filing_id')
  }
]

const REPORT_GROUP = 'reports'
/** The kinds in reading order, in groups that keep the campaign's own totals apart from itemized money. */
const OFFICIAL_GROUPS: { key: string, title: string, kinds: string[], optional?: boolean }[] = [
  { key: REPORT_GROUP, title: 'Campaign reports', kinds: ['raised', 'spent', 'cash'] },
  { key: 'gifts', title: 'Itemized contributions', kinds: ['pac', 'ind', 'conduit'] },
  { key: 'outside', title: 'Outside spending', kinds: ['ofor', 'oagainst'] },
  { key: 'other', title: 'Other money', kinds: ['party', 'self', 'loans', 'repay', 'jfc', 'own', 'coord'], optional: true }
]
const KINDS = new Map([...COMPARE_KINDS, ...MORE_KINDS].map(k => [k.key, k]))

export const personName = (o: ComparedOfficial) => o.person.full_name
export const moneyIn = (o: ComparedOfficial, jurisdiction: string) => o.money.find(m => m.jurisdiction === jurisdiction) ?? null

const FEDERAL = 'us'

/** Agencies with filings for either person: federal first, then states. */
export function filingOptions(sides: Pair<ComparedOfficial>): string[] {
  const found = [...new Set([...sides.a.money, ...sides.b.money].map(m => m.jurisdiction))].sort()
  return found.includes(FEDERAL) ? [FEDERAL, ...found.filter(j => j !== FEDERAL)] : found
}

/** The filings to compare: the reader's choice, else an agency both people filed with, else the first. */
export function chosenFilings(sides: Pair<ComparedOfficial>, wanted: string | null): string {
  const options = filingOptions(sides)
  if (wanted && options.includes(wanted)) return wanted
  return options.find(j => moneyIn(sides.a, j) && moneyIn(sides.b, j)) ?? options[0] ?? FEDERAL
}

/** The campaign's own reports go with federal filings only. */
const reportsIn = (o: ComparedOfficial, jurisdiction: string) => (jurisdiction === FEDERAL ? o.summaries : [])

function throughLabel(o: ComparedOfficial, jurisdiction: string): string {
  const end = campaignReport(reportsIn(o, jurisdiction))?.coverageEnd
  return end ? `Through ${formatDate(end)}` : ''
}

export function officialGroups(sides: Pair<ComparedOfficial>, jurisdiction: string): CompareGroup[] {
  const value = (o: ComparedOfficial, kind: CompareKind): SideValue | null => {
    const subject = { totals: moneyIn(o, jurisdiction)?.totals ?? null, summaries: reportsIn(o, jurisdiction) }
    const v = kind.value(subject, jurisdiction)
    return v && usd(v.amount, v.asOf, v.source)
  }
  return OFFICIAL_GROUPS.map(group => ({
    key: group.key,
    title: group.title,
    covers: group.key === REPORT_GROUP ? both(sides, o => throughLabel(o, jurisdiction)) : undefined,
    rows: group.kinds.map(k => KINDS.get(k)!)
      .map(kind => ({ key: kind.key, label: kind.label, about: kind.note, ...both(sides, o => value(o, kind)) }))
      .filter(row => !group.optional || row.a?.amount || row.b?.amount)
  })).filter(group => group.rows.length)
}

/** Each campaign's reported receipts by report line, as shares of its own receipts. */
export function receiptRows(sides: Pair<ComparedOfficial>, jurisdiction: string): CompareRow[] {
  const reports = both(sides, o => campaignReport(reportsIn(o, jurisdiction)))
  const lines = new Map([reports.a, reports.b].flatMap(r => r?.parts ?? []).filter(p => p.amount !== 0).map(p => [p.key, p.label]))
  const value = (report: typeof reports.a, key: string): SideValue | null => {
    if (!report || report.receipts <= 0) return null
    const amount = report.parts.find(p => p.key === key)?.amount ?? 0
    return share(amount, report.receipts, compactUsd(amount), report.asOf, reportSource(report))
  }
  return [...lines].map(([key, label]) => ({ key, label, a: value(reports.a, key), b: value(reports.b, key) }))
}

/** Share of itemized individual money from donors in each person's own state, one kind to a row. */
export function homeStateRows(sides: Pair<ComparedOfficial>, homes: Pair<string | null>, jurisdiction: string): CompareRow[] {
  const value = (o: ComparedOfficial, home: string | null, kind: 'direct' | 'earmarked'): SideValue | null => {
    const money = moneyIn(o, jurisdiction)
    if (!money || !home) return null
    const whole = sumUsd(money.states.map(s => s[kind]))
    if (whole <= 0) return null
    const inState = sumUsd(money.states.filter(s => s.state === home).map(s => s[kind]))
    const t = money.totals
    const [asOf, filing] = kind === 'direct' ? [t.direct_as_of, t.direct_filing_id] : [t.earmarked_as_of, t.earmarked_filing_id]
    return share(inState, whole, `${stateName(home)}, of ${compactUsd(whole)}`, asOf, filingSource(jurisdiction, filing))
  }
  const kinds = [
    { kind: 'direct' as const, label: 'Direct', about: 'Itemized contributions individuals gave the campaign directly, by the state on the donor\'s filing.' },
    { kind: 'earmarked' as const, label: 'Via conduits', about: 'Individual contributions passed through a conduit such as ActBlue or WinRed, by the state on the donor\'s filing.' }
  ]
  return kinds.map(({ kind, label, about }) => ({
    key: kind, label, about, a: value(sides.a, homes.a, kind), b: value(sides.b, homes.b, kind)
  })).filter(row => row.a || row.b)
}

/** What two sides have in common, and how many are on one side only. */
export interface Shared {
  rows: CompareRow[]
  onlyA: number
  onlyB: number
}

function sharedOf<T extends { slug: string }>(sides: Pair<T[]>, row: (a: T, b: T) => CompareRow): Shared {
  const inB = new Map(sides.b.map(x => [x.slug, x]))
  const rows = sides.a.flatMap((x) => {
    const match = inB.get(x.slug)
    return match ? [row(x, match)] : []
  })
  return { rows, onlyA: sides.a.length - rows.length, onlyB: sides.b.length - rows.length }
}

/** PACs with direct contributions to both people, after refunds. */
export function sharedPacs(sides: Pair<ComparedOfficial>, jurisdiction: string): Shared {
  const givers = both(sides, o => directPacs(moneyIn(o, jurisdiction)?.pacs ?? []).filter(p => p.direct > 0))
  const value = (p: CommitteeDonor) => gift(p.direct, p.as_of, filingSource(jurisdiction, p.filing_id))
  return sharedOf(givers, (a, b) => ({
    key: a.slug, label: titleCaseName(a.name), sub: committeeTypeLabel(a.committee_type), to: `/donors/${a.slug}`, a: value(a), b: value(b)
  }))
}

// Donors -------------------------------------------------------------------------

export const donorName = (d: ComparedDonor) => titleCaseName(d.committee.name)

/** The kinds candidates in common are listed by. */
export const SHARED_KIND_TEXT: Record<SharedKind, { label: string, about: string }> = {
  direct: { label: 'To candidates', about: 'Candidates both gave to directly, net of refunds.' },
  supports: { label: 'Spent supporting', about: 'Candidates both made independent expenditures for.' },
  opposes: { label: 'Spent opposing', about: 'Candidates both made independent expenditures against.' }
}

const people = (n: number) => `${formatCount(n)} ${n === 1 ? 'candidate' : 'candidates'}`

export function donorGroups(sides: Pair<ComparedDonor>): CompareGroup[] {
  const row = (key: string, label: string, about: string, pick: (d: ComparedDonor) => { amount: number, count: number, asOf: string | null, filing: string | null }): CompareRow => ({
    key,
    label,
    about,
    ...both(sides, (d) => {
      const v = pick(d)
      return v.asOf ? usd(v.amount, v.asOf, filingSource(d.committee.jurisdiction, v.filing), people(v.count)) : null
    })
  })
  const gifts = [
    row('direct', SHARED_KIND_TEXT.direct.label, 'Direct contributions to candidates\' committees, net of refunds. Transfers to the committee\'s own candidate are not included.',
      ({ totals: t }) => ({ amount: t.direct, count: t.direct_recipients, asOf: t.direct_as_of, filing: t.direct_filing_id })),
    row('jfc', 'Through joint fundraising', 'The committee\'s share of its gifts to joint fundraising committees that reached candidates. Kept apart from direct contributions.',
      ({ totals: t }) => ({ amount: t.jfc, count: t.jfc_recipients, asOf: t.jfc_as_of, filing: t.jfc_filing_id }))
  ]
  const outside = [
    row('supports', SHARED_KIND_TEXT.supports.label, 'Independent expenditures supporting candidates. Spent by the committee, not given to the campaigns.',
      ({ totals: t }) => ({ amount: t.supports, count: t.supports_recipients, asOf: t.outside_as_of, filing: t.outside_filing_id })),
    row('opposes', SHARED_KIND_TEXT.opposes.label, 'Independent expenditures opposing candidates.',
      ({ totals: t }) => ({ amount: t.opposes, count: t.opposes_recipients, asOf: t.outside_as_of, filing: t.outside_filing_id }))
  ]
  return [
    { key: 'gifts', title: 'Contributions', rows: gifts.filter(r => r.key === 'direct' || r.a || r.b) },
    { key: 'outside', title: 'Outside spending', rows: outside }
  ]
}

const PARTY_ORDER: PartyGroup[] = ['dem', 'rep', 'oth']

/** Share of each donor's own direct contributions that went to each party's candidates. */
export function partyRows(sides: Pair<ComparedDonor>): CompareRow[] {
  const groups = both(sides, d => byParty(d.recipients, r => r.direct))
  const value = (d: ComparedDonor, parties: ReturnType<typeof byParty>, party: PartyGroup): SideValue | null => {
    const whole = sumUsd(PARTY_ORDER.map(p => parties[p].amount))
    if (whole <= 0) return null
    const { amount, count } = parties[party]
    return share(amount, whole, `${compactUsd(amount)} to ${people(count)}`, d.totals.direct_as_of, filingSource(d.committee.jurisdiction, d.totals.direct_filing_id))
  }
  return PARTY_ORDER.map(party => ({
    key: party, label: PARTY_GROUP_LABELS[party], a: value(sides.a, groups.a, party), b: value(sides.b, groups.b, party)
  })).filter(row => row.a || row.b)
}

/** Candidates both donors gave to, spent supporting or spent opposing: one kind at a time. */
export function sharedRecipients(sides: Pair<ComparedDonor>, kind: SharedKind): Shared {
  const jurisdiction = both(sides, d => d.committee.jurisdiction)
  const value = (r: DonorRecipient, j: string) => kind === 'direct'
    ? gift(r.direct, r.gift_as_of, filingSource(j, r.gift_filing_id))
    : usd(r[kind], r.spend_as_of, filingSource(j, r.spend_filing_id))
  return sharedOf(both(sides, d => d.recipients.filter(r => r[kind] > 0)), (a, b) => ({
    key: a.slug, label: a.full_name, sub: seatLabel(a), to: `/officials/${a.slug}`, party: a.party,
    a: value(a, jurisdiction.a), b: value(b, jurisdiction.b)
  }))
}

// Both ---------------------------------------------------------------------------

export function sortShared(rows: CompareRow[], sort: SharedSort): CompareRow[] {
  const byName = (x: CompareRow, y: CompareRow) => x.label.localeCompare(y.label)
  if (sort === 'name') return rows.toSorted(byName)
  const size = (r: CompareRow) => {
    const [a, b] = [r.a?.amount ?? 0, r.b?.amount ?? 0]
    return sort === 'a' ? a : sort === 'b' ? b : Math.max(a, b)
  }
  return rows.toSorted((x, y) => size(y) - size(x) || byName(x, y))
}

/** Bar length as a percent of `scale`. A small amount keeps a sliver, so it does not read as none. */
const MIN_BAR = 1
export function barWidth(value: SideValue | null, scale: number): number {
  if (!value || value.amount <= 0 || scale <= 0) return 0
  return Math.max(MIN_BAR, (value.amount / scale) * PERCENT)
}

/** The largest amount in the rows, for bars that share one scale. */
export const scaleOf = (rows: CompareRow[]): number => Math.max(0, ...rows.flatMap(r => [r.a?.amount ?? 0, r.b?.amount ?? 0]))

const CYCLE_YEARS = 2
/** "2026", "2018 to 2026", or each cycle by name when some between are missing. */
export function cyclesLabel(cycles: number[]): string {
  const sorted = cycles.toSorted((x, y) => x - y)
  const [oldest, newest] = [sorted[0], sorted.at(-1)]
  if (oldest === undefined || newest === undefined) return 'none on file'
  if (oldest === newest) return String(oldest)
  const unbroken = sorted.every((c, i) => c === oldest + i * CYCLE_YEARS)
  return unbroken ? `${oldest} to ${newest}` : sorted.join(', ')
}

interface Covered {
  name: string
  cycles: number[]
  /** False when the side has no money of any kind on file for the period. */
  onFile: boolean
  /** Data date of the side's contributions. */
  giftsAsOf: string | null
}

/** Ways the two sides cover different periods, one plain sentence each. Empty when they match. */
function sharedPeriodNotes(sides: Pair<Covered>, cycle: number | null, nothing: string): string[] {
  const { a, b } = sides
  const notes = [a, b].filter(s => !s.onFile).map(s => `No ${nothing} on file for ${s.name} for ${cycle ?? 'any year'}.`)
  if (notes.length) return notes
  if (cycle === null && cyclesLabel(a.cycles) !== cyclesLabel(b.cycles)) {
    notes.push(`Career covers the years on file: ${a.name}, ${cyclesLabel(a.cycles)}; ${b.name}, ${cyclesLabel(b.cycles)}.`)
  }
  if (a.giftsAsOf && b.giftsAsOf && a.giftsAsOf !== b.giftsAsOf) {
    notes.push(`Contributions have different data dates: ${a.name}, ${formatDate(a.giftsAsOf)}; ${b.name}, ${formatDate(b.giftsAsOf)}.`)
  }
  return notes
}

export function officialPeriodNotes(sides: Pair<ComparedOfficial>, cycle: number | null, jurisdiction: string): string[] {
  const covered = (o: ComparedOfficial): Covered => ({
    name: personName(o),
    cycles: o.cycles,
    onFile: Boolean(moneyIn(o, jurisdiction)) || reportsIn(o, jurisdiction).length > 0,
    giftsAsOf: moneyIn(o, jurisdiction)?.totals.direct_as_of ?? null
  })
  const notes = sharedPeriodNotes(both(sides, covered), cycle, 'campaign finance filings')
  const reports = both(sides, o => campaignReport(reportsIn(o, jurisdiction)))
  const [endA, endB] = [reports.a?.coverageEnd, reports.b?.coverageEnd]
  if (endA && endB && endA !== endB) {
    notes.push(`The campaigns' own reports end on different dates: ${personName(sides.a)}, ${formatDate(endA)}; ${personName(sides.b)}, ${formatDate(endB)}. Raised, spent and cash on hand cover different lengths of time.`)
  }
  return notes
}

export function donorPeriodNotes(sides: Pair<ComparedDonor>, cycle: number | null): string[] {
  const covered = (d: ComparedDonor): Covered => ({
    name: donorName(d),
    cycles: d.cycles,
    onFile: Boolean(d.totals.direct_as_of || d.totals.jfc_as_of || d.totals.outside_as_of),
    giftsAsOf: d.totals.direct_as_of
  })
  return sharedPeriodNotes(both(sides, covered), cycle, 'contributions to candidates or outside spending')
}
