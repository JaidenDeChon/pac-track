import type { SourceRun, StateCoverage } from '#shared/types/coverage'

/** A row of public.ingest_freshness: one per source with an expected age. */
export interface FreshnessRow {
  source: string
  max_data_age_days: number | null
  last_succeeded_at: string | null
  data_as_of: string | null
  run_stale: boolean
  data_stale: boolean
}

/** A successful run in public.ingest_runs. */
export interface RunRow {
  source: string
  finished_at: string
  data_as_of: string | null
}

type MoneyCount = 'direct_individual_count' | 'direct_pac_count' | 'direct_party_count' | 'earmarked_count'
  | 'outside_support_count' | 'outside_oppose_count'
const CONTRIBUTION_COUNTS: MoneyCount[] = ['direct_individual_count', 'direct_pac_count', 'direct_party_count', 'earmarked_count']
const OUTSIDE_COUNTS: MoneyCount[] = ['outside_support_count', 'outside_oppose_count']

/** A race with its candidates, as RACE_SELECT reads it. */
export interface RaceRow {
  state: string
  race_results: { confirmed: boolean }[]
  candidacies: {
    person_id: string
    people: {
      fec_candidate_summaries: { fec_candidate_id: string }[]
      recipient_cycle_totals: Record<MoneyCount, number>[]
    }
  }[]
}

/** A current term in Congress, as MEMBER_SELECT reads it. */
export interface MemberRow {
  state: string
  person_id: string
  people: { person_vote_stats: { votes_cast: number }[] }
}

export const RACE_SELECT = 'state,race_results(confirmed),candidacies(person_id,people('
  + `fec_candidate_summaries(fec_candidate_id),recipient_cycle_totals(${[...CONTRIBUTION_COUNTS, ...OUTSIDE_COUNTS].join(',')})))`
export const MEMBER_SELECT = 'state,person_id,people(person_vote_stats(votes_cast))'

/**
 * The latest successful load of every job. Jobs with an expected age come from the freshness view;
 * the rest from the run log (newest first), and are never late, since nothing says how old is too old.
 */
export function latestRuns(freshness: FreshnessRow[], runs: RunRow[]): SourceRun[] {
  const byJob = new Map<string, SourceRun>(freshness.map(f => [f.source, {
    job: f.source,
    loadedAt: f.last_succeeded_at,
    asOf: f.data_as_of,
    late: f.last_succeeded_at !== null && (f.run_stale || f.data_stale),
    maxDataAgeDays: f.max_data_age_days
  }]))
  for (const r of runs) {
    if (!byJob.has(r.source)) byJob.set(r.source, { job: r.source, loadedAt: r.finished_at, asOf: r.data_as_of, late: false, maxDataAgeDays: null })
  }
  return [...byJob.values()].sort((a, b) => a.job.localeCompare(b.job))
}

/** Counts per state. A person in two of a state's races, or with two FEC IDs, counts once. */
export function stateCoverage(races: RaceRow[], members: MemberRow[]): StateCoverage[] {
  const states = Map.groupBy(races, r => r.state)
  const serving = Map.groupBy(members, m => m.state)
  return [...new Set([...states.keys(), ...serving.keys()])].sort().map((state) => {
    const own = states.get(state) ?? []
    const candidates = new Map(own.flatMap(r => r.candidacies).map(c => [c.person_id, c.people]))
    const people = [...candidates.values()]
    const has = (counts: MoneyCount[]) => people.filter(p => p.recipient_cycle_totals.some(t => counts.some(k => t[k] > 0))).length
    const seated = new Map((serving.get(state) ?? []).map(m => [m.person_id, m.people]))
    return {
      state,
      races: own.length,
      racesConfirmed: own.filter(r => r.race_results.some(x => x.confirmed)).length,
      candidates: people.length,
      withReport: people.filter(p => p.fec_candidate_summaries.length > 0).length,
      withContributions: has(CONTRIBUTION_COUNTS),
      withOutsideSpending: has(OUTSIDE_COUNTS),
      members: seated.size,
      membersWithVotes: [...seated.values()].filter(p => p.person_vote_stats.some(s => s.votes_cast > 0)).length
    }
  })
}
