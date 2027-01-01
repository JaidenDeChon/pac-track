import type { Race, RaceCandidate, RaceRecord } from '#shared/types/race'
import { campaignReport, type CampaignReport } from './money'
import { filingSource } from './record'
import { stateName } from './states'

function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'
  return `${n}${s}`
}

function districtNumber(district: string | null): number | null {
  const n = Number(district)
  return district && Number.isInteger(n) && n > 0 ? n : null
}

/** Page title for a race: "Arizona's 6th District", "U.S. Senate in Arizona", "Alaska at large". */
export function raceTitle(race: Pick<Race, 'jurisdiction' | 'state' | 'chamber' | 'district' | 'election_type'>): string {
  const state = stateName(race.state)
  const special = race.election_type === 'special' ? ', special election' : ''
  if (race.jurisdiction === 'us') {
    if (race.chamber === 'upper') return `U.S. Senate in ${state}${special}`
    const n = districtNumber(race.district)
    return `${n ? `${state}'s ${ordinal(n)} District` : `${state} at large`}${special}`
  }
  const house = race.chamber === 'upper' ? 'State Senate' : 'State House'
  return `${state} ${house}${race.district ? ` District ${Number(race.district) || race.district}` : ''}${special}`
}

/** Eyebrow over the title: "U.S. House · AZ-06 · 2026". */
export function raceEyebrow(race: Race): string {
  const parts: string[] = []
  if (race.jurisdiction === 'us') {
    parts.push(race.chamber === 'upper' ? 'U.S. Senate' : 'U.S. House')
    const n = districtNumber(race.district)
    if (race.chamber === 'lower') parts.push(n ? `${race.state.toUpperCase()}-${String(n).padStart(2, '0')}` : `${race.state.toUpperCase()} at large`)
    else parts.push(race.state.toUpperCase())
  } else {
    parts.push(`${stateName(race.state)} ${race.chamber === 'upper' ? 'Senate' : 'House'}`)
  }
  parts.push(String(race.year))
  return parts.join(' · ')
}

/** The FEC's own page for a federal race, e.g. https://www.fec.gov/data/elections/house/AZ/06/2026/. */
export function fecRaceUrl(race: Race): string | null {
  if (race.jurisdiction !== 'us') return null
  const st = race.state.toUpperCase()
  if (race.chamber === 'upper') return `https://www.fec.gov/data/elections/senate/${st}/${race.year}/`
  const n = districtNumber(race.district)
  return `https://www.fec.gov/data/elections/house/${st}/${n ? String(n).padStart(2, '0') : '00'}/${race.year}/`
}

/** The parts of a candidate the money kinds read: their totals and their campaign's reports. */
export type MoneySubject = Pick<RaceCandidate, 'totals' | 'summaries'>

/** The campaign's own report totals for the race's year, or null when it filed none. */
export function candidateReport(c: MoneySubject): CampaignReport | null {
  return campaignReport(c.summaries)
}

/** Raised, per the campaign's own reports; 0 when none filed. Used to order cards, never added to other kinds. */
export function reportedReceipts(c: RaceCandidate): number {
  return candidateReport(c)?.receipts ?? 0
}

/** Any money of any kind on file for the race's year (campaign reports, contributions or outside spending). */
export function hasMoney(c: RaceCandidate): boolean {
  if (c.summaries.some(s => Number(s.receipts) !== 0 || Number(s.disbursements) !== 0)) return true
  const t = c.totals
  if (!t) return false
  return [t.direct_individual, t.direct_pac, t.direct_party, t.earmarked, t.outside_support, t.outside_oppose,
    t.candidate_contributions, t.candidate_loans, t.jfc_transfers, t.coordinated_party].some(v => Number(v) !== 0)
}

export type RaceSort = 'raised' | 'name' | 'party'
export const RACE_SORTS: { value: RaceSort, label: string }[] = [
  { value: 'raised', label: 'Most raised first' },
  { value: 'name', label: 'Last name, A to Z' },
  { value: 'party', label: 'Party' }
]

export function parseRaceSort(value: unknown): RaceSort {
  const v = Array.isArray(value) ? value[0] : value
  return RACE_SORTS.some(s => s.value === v) ? (v as RaceSort) : 'raised'
}

const byName = (a: RaceCandidate, b: RaceCandidate) =>
  a.last_name.localeCompare(b.last_name) || (a.first_name ?? '').localeCompare(b.first_name ?? '') || a.slug.localeCompare(b.slug)

/** Candidates in the chosen order. Party order: Democratic, Republican, then the rest by code. */
export function sortCandidates(list: RaceCandidate[], sort: RaceSort): RaceCandidate[] {
  const partyRank = (p: string | null) => (p === 'DEM' || p === 'DFL' ? 0 : p === 'REP' ? 1 : 2)
  return [...list].sort((a, b) => {
    if (sort === 'raised') return reportedReceipts(b) - reportedReceipts(a) || byName(a, b)
    if (sort === 'party') return partyRank(a.party) - partyRank(b.party) || (a.party ?? '').localeCompare(b.party ?? '') || byName(a, b)
    return byName(a, b)
  })
}

/** Cards for candidates with money on file; the rest are listed by name under the cards. */
export function splitCandidates(list: RaceCandidate[]): { withMoney: RaceCandidate[], without: RaceCandidate[] } {
  return { withMoney: list.filter(hasMoney), without: list.filter(c => !hasMoney(c)) }
}

/** Won or Lost: a confirmed general-election call, else a result recorded on the candidacy. */
export function candidateResult(c: RaceCandidate): 'won' | 'lost' | null {
  return c.call?.result ?? c.result
}

/**
 * General-election finalists: candidates with a general-election result on file, a recorded
 * result, or marked as on the general ballot, and not withdrawn. Empty until results or ballot
 * data load; the page then shows one group.
 */
export function splitFinalists(list: RaceCandidate[]): { finalists: RaceCandidate[], others: RaceCandidate[] } {
  const isFinalist = (c: RaceCandidate) => !c.withdrew_on && (c.call !== null || c.result !== null || c.on_ballot === true)
  const finalists = list.filter(isFinalist)
  if (!finalists.length) return { finalists: [], others: list }
  // Winners first within the finalists, the chosen order otherwise kept.
  const won = finalists.filter(c => candidateResult(c) === 'won')
  return { finalists: [...won, ...finalists.filter(c => candidateResult(c) !== 'won')], others: list.filter(c => !isFinalist(c)) }
}

/** A candidate's value for one kind of money, with its data date and source. Null: that kind is not on file. */
export interface KindValue {
  amount: number
  count: number | null
  asOf: string | null
  source: string | null
}

export interface CompareKind {
  key: string
  label: string
  /** Popover text: what the figure is. */
  note: string
  value: (c: MoneySubject, jurisdiction: string) => KindValue | null
}

/** Stamp source for a campaign's report totals. */
export const reportSource = (r: CampaignReport) => `FEC file ${r.sources.join(', ')}`

function reportValue(c: MoneySubject, pick: (r: CampaignReport) => number): KindValue | null {
  const r = candidateReport(c)
  if (!r) return null
  return { amount: pick(r), count: null, asOf: r.asOf, source: reportSource(r) }
}

export function totalsValue(c: MoneySubject, jurisdiction: string, amount: keyof NonNullable<RaceCandidate['totals']>, count: keyof NonNullable<RaceCandidate['totals']>,
  asOf: keyof NonNullable<RaceCandidate['totals']>, filing: keyof NonNullable<RaceCandidate['totals']>): KindValue | null {
  const t = c.totals
  if (!t || !t[asOf]) return null
  return {
    amount: Number(t[amount]) || 0,
    count: Number(t[count]) || 0,
    asOf: t[asOf] as string,
    source: filingSource(jurisdiction, t[filing] as string | null)
  }
}

/**
 * The kinds of money the race page compares, one at a time. Each is its own figure for each
 * candidate; the page never adds two kinds together or adds candidates together.
 */
export const COMPARE_KINDS: CompareKind[] = [
  {
    key: 'raised',
    label: 'Raised',
    note: 'Total receipts on the campaign\'s own reports for the period shown (FEC candidate summary file). Includes money from every source the campaign reports, loans and transfers too.',
    value: c => reportValue(c, r => r.receipts)
  },
  {
    key: 'spent',
    label: 'Spent',
    note: 'Total disbursements on the campaign\'s own reports for the period shown.',
    value: c => reportValue(c, r => r.disbursements)
  },
  {
    key: 'cash',
    label: 'Cash on hand',
    note: 'Cash at the end of the campaign\'s newest report for the period shown.',
    value: c => reportValue(c, r => r.cashEnd)
  },
  {
    key: 'pac',
    label: 'From PACs',
    note: 'Direct contributions from PACs and other non-party committees, net of refunds. Gifts routed through a joint fundraising committee are not included.',
    value: (c, j) => totalsValue(c, j, 'direct_pac', 'direct_pac_count', 'direct_as_of', 'direct_filing_id')
  },
  {
    key: 'ind',
    label: 'From individuals',
    note: 'Itemized contributions individuals gave the campaign directly, net of refunds. Gifts of $200 or less in a year need not be itemized, so most of that money is not in this figure.',
    value: (c, j) => totalsValue(c, j, 'direct_individual', 'direct_individual_count', 'direct_as_of', 'direct_filing_id')
  },
  {
    key: 'conduit',
    label: 'Via conduits',
    note: 'Individual contributions passed through a conduit such as ActBlue or WinRed, from the campaign\'s own report. Counted once, net of refunds.',
    value: (c, j) => totalsValue(c, j, 'earmarked', 'earmarked_count', 'earmarked_as_of', 'earmarked_filing_id')
  },
  {
    key: 'ofor',
    label: 'Outside spending for',
    note: 'Independent expenditures supporting the candidate, from 24- and 48-hour reports. Spent by others, not received by the campaign.',
    value: (c, j) => totalsValue(c, j, 'outside_support', 'outside_support_count', 'outside_as_of', 'outside_filing_id')
  },
  {
    key: 'oagainst',
    label: 'Outside spending against',
    note: 'Independent expenditures opposing the candidate, from 24- and 48-hour reports.',
    value: (c, j) => totalsValue(c, j, 'outside_oppose', 'outside_oppose_count', 'outside_as_of', 'outside_filing_id')
  },
  {
    key: 'self',
    label: 'Candidate\'s own money',
    note: 'Contributions the candidate made to their own campaign. Loans from the candidate are a separate figure.',
    value: (c, j) => totalsValue(c, j, 'candidate_contributions', 'candidate_contributions_count', 'self_as_of', 'self_filing_id')
  },
  {
    key: 'loans',
    label: 'Loans from the candidate',
    note: 'Loans the candidate made to the campaign. A loan can be repaid, so it is not counted as a contribution.',
    value: (c, j) => totalsValue(c, j, 'candidate_loans', 'candidate_loans_count', 'self_as_of', 'self_filing_id')
  }
]

/** Share of a candidate's itemized individual money (one kind) from donors in the race's state. */
export function inStateShare(c: RaceCandidate, kind: 'direct' | 'earmarked'): { inState: number, whole: number, share: number | null } {
  const m = c.in_state
  if (!m) return { inState: 0, whole: 0, share: null }
  const inState = Number(kind === 'direct' ? m.direct : m.earmarked) || 0
  const whole = Number(kind === 'direct' ? m.all_direct : m.all_earmarked) || 0
  return { inState, whole, share: whole > 0 ? inState / whole : null }
}

/** Outside spending in the race for and against one candidate, from the race's spender list. */
export function spenderLines(record: RaceRecord, slug: string): { name: string, slug: string, supports: number, opposes: number, asOf: string, filing: string }[] {
  return record.spenders.flatMap(s => s.rows.filter(r => r.slug === slug).map(r => ({
    name: s.name, slug: s.slug, supports: Number(r.supports) || 0, opposes: Number(r.opposes) || 0, asOf: r.as_of, filing: r.filing_id
  })))
}

/** Route to the race page for another year of the same seat. */
export function raceYearPath(race: Race, year: number): string {
  return `/races/${race.state}/${race.office_slug}/${year}`
}
