// Coverage page content: the sources pac-track loads, the cycles each covers,
// how often each is expected to refresh, and known gaps.
//
// FRESHNESS mirrors public.ingest_expectations
// (supabase/migrations/20261219040000_ingest_freshness.sql and
// 20261229190000_committee_funding.sql); a test keeps the two in step. Once the app reads from the database, the page can show each
// source's last run and data date from public.ingest_freshness.

export interface CoverageSource {
  /** Ingest job names that load this source (public.ingest_expectations.source). */
  jobs: string[]
  name: string
  publisher: string
  url: string
  covers: string
  jurisdiction: 'Federal' | 'Arizona'
  cycles: string
}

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
    cycles: '119th Congress'
  },
  {
    jobs: ['congress-votes'],
    name: 'Roll call votes',
    publisher: 'Library of Congress, U.S. Senate',
    url: 'https://api.congress.gov/',
    covers: 'House and Senate roll calls and member votes',
    jurisdiction: 'Federal',
    cycles: '119th Congress'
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
    jobs: ['az-contributions'],
    name: 'See The Money',
    publisher: 'Arizona Secretary of State',
    url: 'https://seethemoney.az.gov/',
    covers: 'Arizona candidate committees, contributions and reports',
    jurisdiction: 'Arizona',
    cycles: '2024, 2026'
  }
]

export interface Freshness {
  /** Ingest job name. */
  source: string
  /** A run older than this is stale. */
  maxRunAgeHours: number
  /** Data older than this is stale; null when the source sends no data date. */
  maxDataAgeDays: number | null
}

/** Mirrors public.ingest_expectations. */
export const FRESHNESS: Freshness[] = [
  { source: 'legislators', maxRunAgeHours: 36, maxDataAgeDays: null },
  { source: 'fec-candidates', maxRunAgeHours: 36, maxDataAgeDays: 10 },
  { source: 'fec-committees', maxRunAgeHours: 36, maxDataAgeDays: 10 },
  { source: 'fec-outside-spending', maxRunAgeHours: 36, maxDataAgeDays: 4 },
  { source: 'fec-contributions', maxRunAgeHours: 36, maxDataAgeDays: 10 },
  { source: 'fec-committee-funding', maxRunAgeHours: 36, maxDataAgeDays: 10 },
  { source: 'fec-summaries', maxRunAgeHours: 36, maxDataAgeDays: 10 },
  { source: 'az-contributions', maxRunAgeHours: 36, maxDataAgeDays: null },
  { source: 'congress-bills', maxRunAgeHours: 36, maxDataAgeDays: 14 },
  { source: 'congress-votes', maxRunAgeHours: 36, maxDataAgeDays: 45 },
  { source: 'lda', maxRunAgeHours: 36, maxDataAgeDays: 14 }
]

/**
 * The longest data age allowed across a source's jobs, as shown on the page:
 * "Up to 10 days", or "Last load date" when the source sends no data date.
 */
export function dataAgeLabel(source: CoverageSource): string {
  const ages = source.jobs.map((job) => {
    const f = FRESHNESS.find(x => x.source === job)
    if (!f) throw new Error(`No freshness expectation for ${job}`)
    return f.maxDataAgeDays
  })
  if (ages.every(a => a === null)) return 'Last load date'
  const max = Math.max(...ages.filter((a): a is number => a !== null))
  return `Up to ${max} ${max === 1 ? 'day' : 'days'}`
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
    title: 'Arizona',
    detail: 'Independent expenditures and PAC-to-PAC money are not loaded yet. Contributions reported as a lump sum of "$100 or less" have no names and are not counted. Arizona bills and votes are not loaded yet.'
  },
  {
    title: 'Other states',
    detail: 'State money is loaded for Arizona only. More states are added one source at a time.'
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
