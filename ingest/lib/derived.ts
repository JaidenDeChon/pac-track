// Tables the site reads that are built from what the jobs load, rather than
// loaded themselves. Each one is rebuilt after a run in which any job that feeds
// it succeeded, so a page never adds up the raw totals on every view.
//
// Parts run on runners of their own (lib/parts.ts), so a part rebuilds what its
// own jobs feed; `people` finishes before `money` starts, so the money part's
// rebuild sees both.
import { CURRENT_CYCLE } from '../../shared/utils/period.ts'
import type { Db } from './db.ts'
import type { JobOutcome } from './report.ts'

export interface Derived {
  /** Reported as if it were a job. */
  name: string
  /** SQL that rebuilds it. */
  refresh: string
  /** Jobs whose tables it reads. */
  sources: readonly string[]
}

export const DERIVED: readonly Derived[] = [
  {
    // supabase/migrations/20261231180000_donor_directory_rows.sql
    name: 'donor-directory',
    refresh: 'select public.refresh_donor_directory()',
    sources: ['legislators', 'fec-candidates', 'election-results', 'fec-committees', 'fec-contributions', 'fec-outside-spending']
  },
  {
    // supabase/migrations/20261231190000_officials_directory_rows.sql
    name: 'officials-directory',
    refresh: `select public.refresh_officials_directory(p_current_cycle => ${CURRENT_CYCLE}::smallint)`,
    sources: ['legislators', 'fec-candidates', 'election-results', 'fec-contributions', 'fec-outside-spending', 'congress-votes']
  }
]

/** The derived tables to rebuild after a run in which `succeeded` jobs succeeded. */
export function derivedToRefresh(succeeded: readonly string[], derived: readonly Derived[] = DERIVED): Derived[] {
  const ran = new Set(succeeded)
  return derived.filter(d => d.sources.some(source => ran.has(source)))
}

/** Rebuilds each derived table that a succeeded job feeds; a failure is reported like a failed job. */
export async function refreshDerived(db: Db, succeeded: readonly string[], derived: readonly Derived[] = DERIVED): Promise<JobOutcome[]> {
  const outcomes: JobOutcome[] = []
  for (const d of derivedToRefresh(succeeded, derived)) {
    const started = Date.now()
    const seconds = () => (Date.now() - started) / 1000
    try {
      await db.query(d.refresh)
      outcomes.push({ name: d.name, status: 'succeeded', seconds: seconds() })
      console.log(`${d.name}: rebuilt, ${seconds().toFixed(1)}s`)
    } catch (error) {
      outcomes.push({ name: d.name, status: 'failed', seconds: seconds() })
      console.error(`${d.name}: rebuild failed`, error)
    }
  }
  return outcomes
}
