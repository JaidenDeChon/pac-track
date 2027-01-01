import { CURRENT_CYCLE } from '../../shared/utils/period.ts'
import type { Db } from './db.ts'
import { CYCLE_YEARS, cycleOf, FEC_BULK } from './fec.ts'
import { isNotFound } from './fetch.ts'
import { warn } from './report.ts'
import { selected } from './selection.ts'

/**
 * Cycles to load, oldest first: FEC_CYCLES (comma-separated), or the cycle the
 * site shows and any that began since. A cycle's last reports and amendments
 * arrive after it ends, so the site's cycle keeps loading when the next begins.
 */
export function cycles(env = process.env.FEC_CYCLES, now = new Date()): number[] {
  if (env) return selected('FEC_CYCLES', env, env.split(',').map(Number).filter(c => c % CYCLE_YEARS === 0).sort())
  const out: number[] = []
  for (let cycle = CURRENT_CYCLE; cycle <= cycleOf(now); cycle += CYCLE_YEARS) out.push(cycle)
  return out
}

/** The cycle's bulk file an error says does not exist, e.g. "cn28.zip"; null for any other error. */
export function missingFile(error: unknown, cycle: number): string | null {
  if (!isNotFound(error)) return null
  const [, rest] = String(error).split(`${FEC_BULK}/${cycle}/`)
  return rest?.split(':')[0] ?? null
}

export interface CycleSource<T> {
  /** The job's name in the run report. */
  source: string
  /** SQL for any row this job stored for the cycle $1. */
  stored: string
  read: (cycle: number) => Promise<T>
}

/**
 * Reads each cycle's files. The FEC publishes a new cycle's files one by one in
 * its first weeks, so a file missing from a cycle newer than the site's is left
 * for a later run, with a warning that the cycle did not load. Everything else
 * fails the job: a file that cannot be read, one missing from the site's cycle
 * or from a cycle this job has loaded before, and a run with no cycle to load.
 */
export async function readCycles<T>(db: Db, { source, stored, read }: CycleSource<T>, wanted = cycles()): Promise<T[]> {
  const out: T[] = []
  let missing: unknown
  for (const cycle of wanted) {
    try {
      out.push(await read(cycle))
    } catch (error) {
      const file = missingFile(error, cycle)
      if (!file || cycle <= CURRENT_CYCLE || (await db.query(`${stored} limit 1`, [cycle])).rows.length) throw error
      warn(source, `${cycle} not loaded: the FEC has not published ${file} yet`)
      missing = error
    }
  }
  if (!out.length && missing) throw missing
  return out
}
