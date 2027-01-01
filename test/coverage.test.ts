import { readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { CoverageResult, SourceRun, StateCoverage } from '../shared/types/coverage'
import { asOfText, COVERAGE_SOURCES, dataAgeLabel, DERIVED_JOBS, measuredGaps, sourceFreshness, stateSource } from '../app/utils/coverage'
import { arrangeStates, FEDERAL_COLUMNS, parseCoverageQuery } from '../app/utils/coverageStates'
import { latestRuns, stateCoverage, type FreshnessRow, type MemberRow, type RaceRow } from '../server/utils/coverage'

const run = (job: string, over: Partial<SourceRun> = {}): SourceRun =>
  ({ job, loadedAt: '2026-12-29T07:22:12Z', asOf: '2026-12-29', late: false, maxDataAgeDays: 10, ...over })
const state = (code: string, over: Partial<StateCoverage> = {}): StateCoverage => ({
  state: code, races: 4, racesConfirmed: 4, candidates: 20, withReport: 20, withContributions: 10, withOutsideSpending: 3,
  members: 5, membersWithVotes: 5, ...over
})
const allRuns = COVERAGE_SOURCES.flatMap(s => s.jobs).map(job => run(job))
const complete: CoverageResult = { runs: allRuns, states: [state('al')], bills: { total: 10, detailed: 10 } }

describe('the source list', () => {
  const jobs = readdirSync(new URL('../ingest/jobs', import.meta.url)).map(f => f.replace(/\.ts$/, ''))
  const listed = COVERAGE_SOURCES.flatMap(s => s.jobs)

  it('has every ingest job that reads a source, once', () => {
    expect([...listed, ...DERIVED_JOBS].sort()).toEqual(jobs.sort())
  })

  it('has a source behind every column of the grid', () => {
    for (const c of FEDERAL_COLUMNS) for (const job of c.jobs) expect(listed).toContain(job)
  })

  it('knows which states have a source of their own', () => {
    expect(stateSource('az', 'money')?.name).toBe('See The Money')
    expect(stateSource('az', 'bills')).toBeUndefined()
    expect(stateSource('tx', 'money')).toBeUndefined()
  })
})

describe('a source\'s freshness', () => {
  it('takes the oldest date of its jobs, and is late when one of them is', () => {
    const runs = [run('a'), run('b', { loadedAt: '2026-12-27T07:31:47Z', asOf: '2026-12-20', late: true, maxDataAgeDays: 4 })]
    expect(sourceFreshness(['a'], runs)).toEqual({ status: 'current', loadedOn: '2026-12-29', asOf: '2026-12-29', maxDataAgeDays: 10 })
    expect(sourceFreshness(['a', 'b'], runs)).toEqual({ status: 'late', loadedOn: '2026-12-27', asOf: '2026-12-20', maxDataAgeDays: 10 })
  })

  it('is missing until every job has loaded', () => {
    const never = run('b', { loadedAt: null, asOf: null, maxDataAgeDays: null })
    expect(sourceFreshness(['b'], [never])).toEqual({ status: 'missing', loadedOn: null, asOf: null, maxDataAgeDays: null })
    expect(sourceFreshness(['a', 'b'], [run('a'), never]).status).toBe('missing')
    expect(sourceFreshness(['unknown'], [run('a')]).status).toBe('missing')
  })

  it('words the age limit', () => {
    expect([10, 1, null].map(dataAgeLabel)).toEqual(['within 10 days', 'within 1 day', null])
  })
})

describe('latest runs', () => {
  const fresh: FreshnessRow = { source: 'lda', max_data_age_days: 14, last_succeeded_at: '2026-12-29T07:26:04Z', data_as_of: '2026-12-28', run_stale: false, data_stale: false }

  it('marks an old load or old data late, and a source that never loaded not late but missing', () => {
    const rows = latestRuns([
      fresh,
      { ...fresh, source: 'old-run', run_stale: true },
      { ...fresh, source: 'old-data', data_stale: true },
      { ...fresh, source: 'never', last_succeeded_at: null, data_as_of: null, run_stale: true }
    ], [])
    expect(rows.map(r => [r.job, r.late])).toEqual([['lda', false], ['never', false], ['old-data', true], ['old-run', true]])
  })

  it('adds the newest run of a source with no expected age', () => {
    const runs = ['2026-12-29T07:25:21Z', '2026-12-28T07:26:58Z'].map(finished_at => ({ source: 'election-results', finished_at, data_as_of: '2026-12-04' }))
    expect(latestRuns([fresh], runs)[0]).toEqual({ job: 'election-results', loadedAt: '2026-12-29T07:25:21Z', asOf: '2026-12-04', late: false, maxDataAgeDays: null })
  })
})

describe('counts per state', () => {
  const none = { direct_individual_count: 0, direct_pac_count: 0, direct_party_count: 0, earmarked_count: 0, outside_support_count: 0, outside_oppose_count: 0 }
  const person = (id: string, over: Partial<typeof none> | null = null, reports = 0) => ({
    person_id: id,
    people: { fec_candidate_summaries: Array.from({ length: reports }, (_, i) => ({ fec_candidate_id: `H${i}` })), recipient_cycle_totals: over ? [{ ...none, ...over }] : [] }
  })
  const races: RaceRow[] = [
    { state: 'az', race_results: [{ confirmed: false }, { confirmed: true }], candidacies: [person('p1', { earmarked_count: 2 }, 2), person('p2', { outside_oppose_count: 1 })] },
    { state: 'az', race_results: [{ confirmed: false }], candidacies: [person('p1', { earmarked_count: 2 }, 2), person('p3', {})] }
  ]
  const member = (code: string, id: string, votes: number[]): MemberRow => ({ state: code, person_id: id, people: { person_vote_stats: votes.map(votes_cast => ({ votes_cast })) } })

  it('counts a person in two races, or with two FEC IDs, once', () => {
    expect(stateCoverage(races, [member('az', 'm1', [0, 9]), member('az', 'm2', [])])).toEqual([{
      state: 'az', races: 2, racesConfirmed: 1, candidates: 3, withReport: 1, withContributions: 1, withOutsideSpending: 1, members: 2, membersWithVotes: 1
    }])
  })

  it('keeps a state that has a member and no race this year', () => {
    expect(stateCoverage(races, [member('pr', 'm3', [1])]).map(s => [s.state, s.races, s.members])).toEqual([['az', 2, 0], ['pr', 0, 1]])
  })
})

describe('the grid\'s filter and sort', () => {
  const rows = [
    state('wy', { candidates: 20, withReport: 2 }),
    state('az', { candidates: 80, racesConfirmed: 1 }),
    state('pr', { races: 0, racesConfirmed: 0, candidates: 0, withReport: 0 }),
    state('al', { candidates: 53 })
  ]
  const codes = (query: Record<string, unknown>) => arrangeStates(rows, parseCoverageQuery(query)).map(s => s.state)

  it('starts with every state by name, and falls back to that', () => {
    expect(codes({})).toEqual(['al', 'az', 'pr', 'wy'])
    expect(codes({ show: 'nope', sort: ['x'] })).toEqual(['al', 'az', 'pr', 'wy'])
  })

  it('sorts by candidates, or by the smallest share on file; nothing to load is not a gap', () => {
    expect(codes({ sort: 'candidates' })).toEqual(['az', 'al', 'wy', 'pr'])
    expect(codes({ sort: 'reports' })).toEqual(['wy', 'az', 'al', 'pr'])
    expect(codes({ sort: 'results' })).toEqual(['az', 'al', 'pr', 'wy'])
  })

  it('filters', () => {
    expect(codes({ show: 'results' })).toEqual(['az'])
    expect(codes({ show: 'source' })).toEqual(['az'])
    expect(codes({ show: 'delegates' })).toEqual(['pr'])
  })
})

describe('measured gaps', () => {
  it('has none when everything is loaded', () => {
    expect(measuredGaps(complete)).toEqual([])
  })

  it('states each gap with its counts', () => {
    const gaps = measuredGaps({
      runs: allRuns.map(r => r.job === 'az-contributions' ? { ...r, loadedAt: null, asOf: null } : r),
      states: [state('al', { withReport: 15 }), state('az', { racesConfirmed: 1 })],
      bills: { total: 20815, detailed: 6756 }
    })
    expect(gaps.map(g => g.title)).toEqual(['Arizona filings', 'Bill details', 'Candidates without a campaign report', 'Race results'])
    expect(gaps[1]!.detail).toContain('6,756 of 20,815 bills')
    expect(gaps[2]!.detail).toContain('35 of 40 candidates')
    expect(gaps[3]!.detail).toContain('5 of 8 races')
  })
})

describe('asOfText', () => {
  it('writes the data date, or that nothing is loaded', () => {
    expect(asOfText('2026-12-27')).toBe('Dec 27, 2026')
    expect(asOfText('2026-12-27', 'As of ')).toBe('As of Dec 27, 2026')
    expect(asOfText(null, 'As of ')).toBe('Not loaded yet')
  })
})
