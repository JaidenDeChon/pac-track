/** Coverage page (/coverage): what /api/coverage returns. Counts only; no amounts of money. */

/** The latest successful load of one ingest job. */
export interface SourceRun {
  /** Ingest job name, e.g. "fec-contributions". */
  job: string
  /** When it last succeeded (ISO timestamp); null when it never has. */
  loadedAt: string | null
  /** Data date of that load (YYYY-MM-DD); null when it never succeeded. */
  asOf: string | null
  /** The last load, or its data, is older than public.ingest_expectations allows. */
  late: boolean
  /** Oldest data allowed, in days; null when the source has no limit or publishes no data date. */
  maxDataAgeDays: number | null
}

/** What is on file for one state's federal races and members. */
export interface StateCoverage {
  /** Two-letter code, lower case. */
  state: string
  races: number
  /** Races whose winner call matches the state's own count. */
  racesConfirmed: number
  candidates: number
  /** Candidates with a campaign report. */
  withReport: number
  /** Candidates with an itemized contribution. */
  withContributions: number
  /** Candidates named in an independent expenditure. */
  withOutsideSpending: number
  /** Members of Congress serving now. */
  members: number
  membersWithVotes: number
}

export interface BillCoverage {
  total: number
  /** Bills whose sponsor and text are loaded, not only the title and latest action. */
  detailed: number
}

export interface CoverageResult {
  runs: SourceRun[]
  states: StateCoverage[]
  bills: BillCoverage
}
