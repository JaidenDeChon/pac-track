import type { H3Event } from 'h3'
import type { CoverageResult } from '#shared/types/coverage'
import { CURRENT_CYCLE } from '#shared/utils/period'

/** Federal records only: races, members and bills of Congress. */
const FEDERAL = 'eq.us'

/** The freshness of every source with an expected age, and the run log of the sources without one. */
async function readRuns(event: H3Event) {
  const freshness = await restRows<FreshnessRow>(event, 'ingest_freshness', {
    select: 'source,max_data_age_days,last_succeeded_at,data_as_of,run_stale,data_stale', order: 'source'
  })
  // Newest first, so one page holds the last run of each: these few sources add a row each a night.
  const runs = await restPage<RunRow>(event, 'ingest_runs', {
    select: 'source,finished_at,data_as_of',
    source: `not.in.(${freshness.map(f => f.source).join(',')})`,
    order: 'finished_at.desc'
  })
  return { freshness, runs }
}

/**
 * Coverage page: each source's last load and data date, what is on file per state for the current
 * cycle's federal races, and how many bills have their details. Counts only, read from tables the
 * public key can read, so a new load shows here with nothing to edit.
 */
export default defineEventHandler(async (event): Promise<CoverageResult> => {
  const today = new Date().toISOString().split('T')[0]!
  const cycle = `eq.${CURRENT_CYCLE}`
  const bills = { jurisdiction: FEDERAL, select: 'id' }

  const [{ freshness, runs }, races, members, total, detailed] = await Promise.all([
    readRuns(event),
    restRows<RaceRow>(event, 'races', {
      'select': RACE_SELECT,
      'jurisdiction': FEDERAL,
      'year': cycle,
      'candidacies.people.fec_candidate_summaries.cycle': cycle,
      'candidacies.people.recipient_cycle_totals.cycle': cycle,
      'candidacies.people.recipient_cycle_totals.jurisdiction': FEDERAL,
      'order': 'id'
    }),
    restRows<MemberRow>(event, 'terms', {
      select: MEMBER_SELECT,
      jurisdiction: FEDERAL,
      start_date: `lte.${today}`,
      or: `(end_date.is.null,end_date.gt.${today})`,
      order: 'id'
    }),
    restCount(event, 'bills', bills),
    // The sponsor arrives with a bill's details; the list the rest comes from has none.
    restCount(event, 'bills', { ...bills, sponsor_person_id: 'not.is.null' })
  ])

  setResponseHeader(event, 'Cache-Control', NIGHTLY_CACHE_CONTROL)
  return { runs: latestRuns(freshness, runs), states: stateCoverage(races, members), bills: { total, detailed } }
})
