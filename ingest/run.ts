// Nightly ingest. Usage: node ingest/run.ts [job ...]   (no jobs = all, in order)
import { connect, withRun, type Db, type JobResult } from './lib/db.ts'
import * as fecCommittees from './jobs/fec-committees.ts'
import * as legislators from './jobs/legislators.ts'

const JOBS: Record<string, (db: Db) => Promise<JobResult>> = {
  'legislators': legislators.run,
  'fec-committees': fecCommittees.run
}

const names = process.argv.slice(2)
const unknown = names.filter(n => !(n in JOBS))
if (unknown.length) {
  console.error(`Unknown job: ${unknown.join(', ')}. Jobs: ${Object.keys(JOBS).join(', ')}`)
  process.exit(2)
}

const db = await connect()
let failed = false
try {
  for (const name of names.length ? names : Object.keys(JOBS)) {
    const started = Date.now()
    try {
      const { rows, asOf } = await withRun(db, name, JOBS[name]!)
      console.log(`${name}: ${rows} rows, data as of ${asOf ?? 'n/a'}, ${((Date.now() - started) / 1000).toFixed(1)}s`)
    } catch (error) {
      failed = true
      console.error(`${name}: failed`, error)
    }
  }
} finally {
  await db.end()
}
process.exit(failed ? 1 : 0)
