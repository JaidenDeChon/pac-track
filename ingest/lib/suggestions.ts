import type { Db } from './db.ts'
import { warn } from './report.ts'

/**
 * Nightly upkeep for the suggestion form (public.tidy_suggestions): clears the finished rate-limit window
 * and deletes contact emails past their retention, if one is set. A failure is a warning, not a failed
 * load. Does nothing until the migration that adds the function is applied.
 */
export async function tidySuggestions(db: Db): Promise<void> {
  try {
    const { rows } = await db.query(`select to_regprocedure('public.tidy_suggestions()') is not null as present`)
    if (rows[0]?.present) await db.query('select public.tidy_suggestions()')
  } catch (error) {
    warn('suggestions', `upkeep did not run (${error instanceof Error ? error.message : String(error)})`)
  }
}
