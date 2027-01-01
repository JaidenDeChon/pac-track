// Coverage page content: the sources pac-track loads, what each covers, and the
// known gaps. Load dates, data dates and counts are not written here: the page
// reads them from the database (/api/coverage). A test keeps the source list in
// step with the ingest jobs.
import type { BillCoverage, CoverageResult, SourceRun, StateCoverage } from '#shared/types/coverage'
import { CURRENT_CYCLE } from '#shared/utils/period'
import { formatDate } from './format'

/** A campaign that raises or spends more than this must file reports with the FEC. */
export const REPORT_THRESHOLD = '$5,000'

/** Kinds of records a state publishes itself, apart from federal filings. */
export type StateRecords = 'money' | 'bills'

/** Whose filings a source holds, in the order the page lists them. */
export const JURISDICTIONS = ['Federal', 'Arizona'] as const

export interface CoverageSource {
  /** Ingest jobs that load this source (ingest/jobs). */
  jobs: string[]
  name: string
  publisher: string
  url: string
  covers: string
  jurisdiction: typeof JURISDICTIONS[number]
  cycles: string
  /** For a state's own records: the state (two-letter code, lower case) and the kind. */
  state?: string
  records?: StateRecords
  /** Why nothing is loaded, shown only until the first load succeeds. */
  unloadedNote?: string
}

/**
 * Ingest jobs that work on what other jobs loaded and read no source of their own. The stored lists the
 * ingest rebuilds after its jobs (ingest/lib/derived.ts) are not jobs, so they are not listed at all.
 */
export const DERIVED_JOBS = ['donor-resolution']

export const COVERAGE_SOURCES: CoverageSource[] = [
  {
    jobs: ['fec-candidates', 'fec-committees'],
    name: 'FEC candidate and committee files',
    publisher: 'Federal Election Commission',
    url: 'https://www.fec.gov/data/browse-data/?tab=bulk-data',
    covers: 'Candidates, committees, candidate-committee links',
    jurisdiction: 'Federal',
    cycles: '2026'
  },
  {
    jobs: ['fec-contributions'],
    name: 'FEC contribution files (indiv, pas2, oth)',
    publisher: 'Federal Election Commission',
    url: 'https://www.fec.gov/data/browse-data/?tab=bulk-data',
    covers: 'Itemized individual contributions, PAC and party contributions, conduit earmarks, joint fundraising transfers, self-funding, coordinated party spending',
    jurisdiction: 'Federal',
    cycles: '2026'
  },
  {
    jobs: ['fec-committee-funding'],
    name: 'FEC receipts of PACs and parties (indiv, oth)',
    publisher: 'Federal Election Commission',
    url: 'https://www.fec.gov/data/browse-data/?tab=bulk-data',
    covers: 'Who funds each committee that is not a House or Senate campaign: itemized contributions, contributions through conduits, transfers in',
    jurisdiction: 'Federal',
    cycles: '2026'
  },
  {
    jobs: ['fec-summaries'],
    name: 'FEC candidate and committee summary files',
    publisher: 'Federal Election Commission',
    url: 'https://www.fec.gov/data/browse-data/?tab=bulk-data',
    covers: 'Each campaign\'s own report totals, including unitemized individual contributions, and each PAC and party committee\'s total receipts',
    jurisdiction: 'Federal',
    cycles: '2026'
  },
  {
    jobs: ['fec-outside-spending'],
    name: 'FEC independent expenditures',
    publisher: 'Federal Election Commission',
    url: 'https://www.fec.gov/campaign-finance-data/independent-expenditures-file-description/',
    covers: '24- and 48-hour reports and Schedule E from regular reports',
    jurisdiction: 'Federal',
    cycles: '2026'
  },
  {
    jobs: ['election-results'],
    name: 'General-election results',
    publisher: 'civicAPI, checked against state results files',
    url: 'https://civicapi.org/',
    covers: 'Unofficial House and Senate results and winner calls',
    jurisdiction: 'Federal',
    cycles: '2026'
  },
  {
    jobs: ['legislators'],
    name: 'congress-legislators',
    publisher: 'unitedstates project',
    url: 'https://github.com/unitedstates/congress-legislators',
    covers: 'Members of Congress, terms, IDs across sources',
    jurisdiction: 'Federal',
    cycles: 'Members serving since 2003'
  },
  {
    jobs: ['congress-bills'],
    name: 'api.congress.gov bills',
    publisher: 'Library of Congress',
    url: 'https://api.congress.gov/',
    covers: 'Bills, CRS summaries, CBO cost estimates',
    jurisdiction: 'Federal',
    cycles: 'Since the 119th Congress (2025)'
  },
  {
    jobs: ['congress-votes'],
    name: 'Roll call votes',
    publisher: 'Library of Congress, U.S. Senate',
    url: 'https://api.congress.gov/',
    covers: 'House and Senate roll calls and member votes',
    jurisdiction: 'Federal',
    cycles: 'Since the 119th Congress (2025)'
  },
  {
    jobs: ['lda'],
    name: 'Lobbying Disclosure Act filings',
    publisher: 'lda.gov',
    url: 'https://lda.gov/',
    covers: 'Registrations, LD-2 activity reports, LD-203 contribution reports',
    jurisdiction: 'Federal',
    cycles: 'Current and previous filing year'
  },
  {
    jobs: ['census-zcta-districts'],
    name: 'ZIP code areas by congressional district',
    publisher: 'U.S. Census Bureau',
    url: 'https://www.census.gov/geographies/reference-files.html',
    covers: 'Which districts each ZIP code area is in, for the ZIP code lookup',
    jurisdiction: 'Federal',
    cycles: 'Since the 119th Congress (2025)'
  },
  {
    jobs: ['az-contributions'],
    name: 'See The Money',
    publisher: 'Arizona Secretary of State',
    url: 'https://seethemoney.az.gov/',
    covers: 'Arizona candidate committees, contributions and reports',
    jurisdiction: 'Arizona',
    cycles: '2024, 2026',
    state: 'az',
    records: 'money',
    unloadedNote: 'The site declines automated requests.'
  }
]

/** Where a source stands: loaded within its expected age, older than that, or not loaded so far. */
export type SourceStatus = 'current' | 'late' | 'missing'

/** Statuses that need a mention at the top of the page, in that order. */
export const ATTENTION_ORDER: SourceStatus[] = ['late', 'missing']

export const STATUS_INFO: Record<SourceStatus, { label: string, icon: string, tone: string }> = {
  current: { label: 'On schedule', icon: 'i-lucide-circle-check', tone: 'text-muted' },
  late: { label: 'Late', icon: 'i-lucide-clock-alert', tone: 'text-warning' },
  missing: { label: 'Not loaded yet', icon: 'i-lucide-circle-dashed', tone: 'text-muted' }
}

export interface SourceFreshness {
  status: SourceStatus
  /** Date of the last load (YYYY-MM-DD). */
  loadedOn: string | null
  /** Data date (YYYY-MM-DD). */
  asOf: string | null
  /** Oldest data expected, in days. */
  maxDataAgeDays: number | null
}

const hasLoaded = (r: SourceRun | undefined): r is SourceRun & { loadedAt: string } => !!r?.loadedAt
const oldest = (dates: string[]) => dates.toSorted()[0] ?? null

/** A source's freshness across its jobs: the oldest of their dates, and late or missing when any of them is. */
export function sourceFreshness(jobs: readonly string[], runs: SourceRun[]): SourceFreshness {
  const own = jobs.map(job => runs.find(r => r.job === job))
  const loaded = own.filter(hasLoaded)
  const limits = own.flatMap(r => r?.maxDataAgeDays ?? [])
  return {
    status: loaded.length < jobs.length ? 'missing' : loaded.some(r => r.late) ? 'late' : 'current',
    loadedOn: oldest(loaded.map(r => r.loadedAt.split('T')[0]!)),
    asOf: oldest(loaded.flatMap(r => r.asOf ?? [])),
    maxDataAgeDays: limits.length ? Math.max(...limits) : null
  }
}

/** A data date after `prefix`, or "Not loaded yet" when there is none. */
export function asOfText(asOf: string | null, prefix = ''): string {
  return asOf ? `${prefix}${formatDate(asOf)}` : STATUS_INFO.missing.label
}

/** "within 10 days", or null when the source has no limit. */
export function dataAgeLabel(days: number | null): string | null {
  return days === null ? null : `within ${days} ${days === 1 ? 'day' : 'days'}`
}

/** The source a state's own records come from, if pac-track has one. */
export function stateSource(state: string, records: StateRecords): CoverageSource | undefined {
  return COVERAGE_SOURCES.find(s => s.state === state && s.records === records)
}

export interface Gap {
  title: string
  detail: string
}

export const KNOWN_GAPS: Gap[] = [
  {
    title: 'Unitemized individual contributions',
    detail: 'Campaigns report gifts from one person totaling $200 or less in a cycle as a single total, with no names. pac-track shows that total as its own figure, from the campaign\'s report, and does not add it to itemized money.'
  },
  {
    title: 'Receipts the FEC has not coded',
    detail: 'The FEC\'s bulk files leave out some entries that fec.gov already lists, such as money a committee reported as "other receipts", until the FEC codes them. A donor page shows the committee\'s reported total receipts beside its itemized funding, so the difference is visible.'
  },
  {
    title: 'Industry',
    detail: 'FEC filings carry no industry field. Employer and occupation are free text as the donor wrote them, so pac-track groups individual money by reported employer and does not assign industries.'
  },
  {
    title: 'Outside spenders not registered with the FEC',
    detail: 'Independent expenditures by spenders missing from the FEC committee master file are left out.'
  },
  {
    title: 'House special elections in even years',
    detail: 'The FEC files do not separate a House special election held in an even year from the regular election, so both appear under the regular race.'
  },
  {
    title: 'Arizona: other records',
    detail: 'Independent expenditures and PAC-to-PAC money are not loaded yet. Contributions reported as a lump sum of "$100 or less" have no names and are not counted. Arizona bills and votes are not loaded yet.'
  },
  {
    title: 'Other states',
    detail: 'Arizona is the only state whose own filings have a source here. More states are added one source at a time. Federal records cover every state.'
  },
  {
    title: 'Financial disclosures and stock trades',
    detail: 'Not loaded yet.'
  },
  {
    title: 'Roll calls during recesses',
    detail: 'Congress holds no roll calls during recesses, which can run five weeks, so vote data can be older than other sources then.'
  }
]

const count = (n: number) => n.toLocaleString('en-US')
const total = (states: StateCoverage[], key: Exclude<keyof StateCoverage, 'state'>) => states.reduce((n, s) => n + s[key], 0)

function billGap({ total, detailed }: BillCoverage): Gap | null {
  if (detailed >= total) return null
  return {
    title: 'Bill details',
    detail: `${count(detailed)} of ${count(total)} bills have their sponsor and text loaded. Every bill has its title and latest action. The other details arrive with each nightly load, most recently changed bills first.`
  }
}

function reportGap(states: StateCoverage[]): Gap | null {
  const [filed, candidates] = [total(states, 'withReport'), total(states, 'candidates')]
  if (filed >= candidates) return null
  return {
    title: 'Candidates without a campaign report',
    detail: `${count(filed)} of ${count(candidates)} candidates registered for ${CURRENT_CYCLE} have a campaign report on file. The FEC requires reports once a campaign raises or spends more than ${REPORT_THRESHOLD}.`
  }
}

function resultGap(states: StateCoverage[]): Gap | null {
  const [confirmed, races] = [total(states, 'racesConfirmed'), total(states, 'races')]
  if (confirmed >= races) return null
  return {
    title: 'Race results',
    detail: `${count(confirmed)} of ${count(races)} races show Won or Lost. For the rest, no winner call matches a results file from the state so far.`
  }
}

/** A state source that has never loaded. */
function unloadedSourceGaps(runs: SourceRun[]): Gap[] {
  return COVERAGE_SOURCES
    .filter(s => s.state && sourceFreshness(s.jobs, runs).status === 'missing')
    .map(s => ({
      title: `${s.jurisdiction} filings`,
      detail: [`No filing from ${s.name} (${s.publisher}) is loaded yet.`, s.unloadedNote, 'pac-track asks for the data again every night.'].filter(Boolean).join(' ')
    }))
}

/** Gaps measured from what is loaded; each one leaves the page when it closes. */
export function measuredGaps({ runs, states, bills }: CoverageResult): Gap[] {
  return [...unloadedSourceGaps(runs), billGap(bills), reportGap(states), resultGap(states)].filter(g => g !== null)
}
