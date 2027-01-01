// The Coverage page's grid: one row per state, one column per kind of record.
import type { StateCoverage } from '#shared/types/coverage'
import { CURRENT_CYCLE } from '#shared/utils/period'
import { REPORT_THRESHOLD, stateSource, type StateRecords } from './coverage'
import { stateName } from './states'

/** States with no vote in the Senate: D.C. and the territories, which elect a delegate only. */
export const DELEGATE_STATES: readonly string[] = ['as', 'dc', 'gu', 'mp', 'pr', 'vi']

/** A cell: a plain count, or how many of a known whole. */
export interface CoverageCount {
  n: number
  /** The whole `n` is part of; absent when there is none, since some candidates have no such record to load. */
  of?: number
}

interface CountColumn {
  key: string
  label: string
  /** Ingest jobs behind the column; their data date is in its header. */
  jobs: string[]
  note: string
  cell: (s: StateCoverage) => CoverageCount
}

/** Federal records, in the order the grid shows them. */
export const FEDERAL_COLUMNS: CountColumn[] = [
  {
    key: 'candidates',
    label: 'Candidates',
    jobs: ['fec-candidates'],
    note: `People registered with the FEC to run for the House or Senate in ${CURRENT_CYCLE}.`,
    cell: s => ({ n: s.candidates })
  },
  {
    key: 'reports',
    label: 'Reports filed',
    jobs: ['fec-summaries'],
    note: `Candidates whose campaign has filed a report of its totals. The FEC requires one once a campaign raises or spends more than ${REPORT_THRESHOLD}.`,
    cell: s => ({ n: s.withReport, of: s.candidates })
  },
  {
    key: 'contributions',
    label: 'Contributions',
    jobs: ['fec-contributions'],
    note: 'Candidates with at least one itemized contribution on file, given directly or through a conduit.',
    cell: s => ({ n: s.withContributions })
  },
  {
    key: 'outside',
    label: 'Outside spending',
    jobs: ['fec-outside-spending'],
    note: 'Candidates named in at least one independent expenditure, supporting or opposing.',
    cell: s => ({ n: s.withOutsideSpending })
  },
  {
    key: 'results',
    label: 'Race results',
    jobs: ['election-results'],
    note: 'Races where civicAPI\'s winner call matches a results file from the state. Only these show Won or Lost. All results are unofficial.',
    cell: s => ({ n: s.racesConfirmed, of: s.races })
  },
  {
    key: 'votes',
    label: 'Members\' votes',
    jobs: ['congress-votes'],
    note: 'Members of Congress serving now who have roll-call votes on file.',
    cell: s => ({ n: s.membersWithVotes, of: s.members })
  }
]

/** Records a state publishes itself. */
export const STATE_COLUMNS: { key: StateRecords, label: string, note: string }[] = [
  { key: 'money', label: 'State money', note: 'Filings from the state\'s own campaign finance agency, for state offices. "None yet" means pac-track has no source for the state.' },
  { key: 'bills', label: 'State bills', note: 'Bills and votes in the state legislature. "None yet" means pac-track has no source for the state.' }
]

export const COVERAGE_FILTERS = [
  { value: 'all', label: 'All states' },
  { value: 'results', label: 'Race results missing' },
  { value: 'source', label: 'With a state source' },
  { value: 'delegates', label: 'D.C. and territories' }
] as const
export type CoverageFilter = typeof COVERAGE_FILTERS[number]['value']

export const COVERAGE_SORTS = [
  { value: 'name', label: 'State name' },
  { value: 'candidates', label: 'Most candidates' },
  { value: 'reports', label: 'Fewest reports filed' },
  { value: 'results', label: 'Fewest race results' }
] as const
export type CoverageSort = typeof COVERAGE_SORTS[number]['value']

const pick = <T extends { value: string }>(options: readonly T[], value: unknown): T['value'] =>
  (options.find(o => o.value === value) ?? options[0]!).value

/** The grid's filter and sort from the URL (`show`, `sort`); anything unknown is the default. */
export const parseCoverageQuery = (query: Record<string, unknown>): { show: CoverageFilter, sort: CoverageSort } => ({
  show: pick(COVERAGE_FILTERS, query.show),
  sort: pick(COVERAGE_SORTS, query.sort)
})

const SHOWS: Record<CoverageFilter, (s: StateCoverage) => boolean> = {
  all: () => true,
  results: s => s.racesConfirmed < s.races,
  source: s => STATE_COLUMNS.some(c => stateSource(s.state, c.key)),
  delegates: s => DELEGATE_STATES.includes(s.state)
}

const share = (n: number, of: number) => (of ? n / of : 1)
const ORDERS: Record<CoverageSort, (a: StateCoverage, b: StateCoverage) => number> = {
  name: () => 0,
  candidates: (a, b) => b.candidates - a.candidates,
  reports: (a, b) => share(a.withReport, a.candidates) - share(b.withReport, b.candidates),
  results: (a, b) => share(a.racesConfirmed, a.races) - share(b.racesConfirmed, b.races)
}

/** The rows a filter and sort leave; states that tie are in name order. */
export function arrangeStates(states: StateCoverage[], { show, sort }: { show: CoverageFilter, sort: CoverageSort }): StateCoverage[] {
  return states.filter(SHOWS[show])
    .sort((a, b) => ORDERS[sort](a, b) || stateName(a.state).localeCompare(stateName(b.state)))
}
