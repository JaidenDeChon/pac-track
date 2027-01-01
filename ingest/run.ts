// Nightly ingest. Usage: node ingest/run.ts [job ...]   (no jobs = all, by `order`)
//                        node ingest/run.ts --part <part> [job ...]
//                        node ingest/run.ts --check     (freshness report only)
//
// --part runs one part's jobs (lib/parts.ts), or those of the named jobs that are
// in it, and reports on that part's sources only. The nightly workflow runs each
// part on a runner of its own.
//
// Every file in ingest/jobs/ is a job named after the file. It exports `order`
// (lower runs first; jobs that need people or committees run after the jobs
// that load them) and either
//   run(db)                    everything in one transaction, or
//   prepare(db), load(db, p)   downloads and conversion first, with no
//                              transaction open; then the load in one
//                              transaction (PhasedJob in lib/db.ts).
//
// After the jobs it rebuilds the tables built from what they loaded (lib/derived.ts),
// reporting a failed rebuild like a failed job. Then it checks every source's freshness (public.ingest_freshness)
// and reports failed jobs, stale sources and warnings to GitHub Actions
// (lib/report.ts) and, when INGEST_ALERT_WEBHOOK_URL is set, to a chat webhook
// (lib/alert.ts). Exit code 1 when a job failed, when a load was skipped (a
// missing DATABASE_URL skips them all), or when a source is stale and
// INGEST_STALE=fail; 2 for an unknown job or part.
import { readdirSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { closeAbandonedRuns, connect, jobWork, withRun, type Db, type JobFn, type JobModule, type PhasedJob } from './lib/db.ts'
import { sendAlert } from './lib/alert.ts'
import { refreshDerived } from './lib/derived.ts'
import { isPart, jobsInPart, PARTS } from './lib/parts.ts'
import { buildReport, exitCode, publishReport, readFreshness, recordedSkips, recordedWarnings, recordSkip, warn, type Freshness, type JobOutcome } from './lib/report.ts'

interface Job {
  name: string
  order: number
  work: JobFn | PhasedJob<unknown>
}

async function loadJobs(): Promise<Job[]> {
  const dir = new URL('./jobs/', import.meta.url)
  const files = readdirSync(dir).filter(f => f.endsWith('.ts')).sort()
  const jobs = await Promise.all(files.map(async (file) => {
    const mod = await import(new URL(file, dir).href) as JobModule
    return { name: file.replace(/\.ts$/, ''), order: mod.order as number, work: jobWork(file, mod) }
  }))
  return jobs.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name))
}

const jobs = await loadJobs()
const byName = new Map(jobs.map(j => [j.name, j]))
const { values: options, positionals: names } = parseArgs({
  options: { check: { type: 'boolean', default: false }, part: { type: 'string' } },
  allowPositionals: true
})
const unknown = names.filter(n => !byName.has(n))
if (unknown.length) {
  console.error(`Unknown job: ${unknown.join(', ')}. Jobs: ${jobs.map(j => j.name).join(', ')}`)
  process.exit(2)
}
const { part } = options
if (part !== undefined && !isPart(part)) {
  console.error(`Unknown part: ${part}. Parts: ${Object.keys(PARTS).join(', ')}`)
  process.exit(2)
}
const selectedNames = part === undefined ? names : jobsInPart(part, names)
if (part !== undefined && !selectedNames.length) {
  console.log(`None of ${names.join(', ')} is in the ${part} part; nothing to do`)
  process.exit(0)
}
/** Sources this run reports on: a part leaves the others' to their own runs. */
const reported = part === undefined ? jobs.map(j => j.name) : selectedNames

const outcomes: JobOutcome[] = []
let freshness: Freshness[] = []
let db: Db | undefined
if (!process.env.DATABASE_URL) {
  recordSkip('ingest', 'DATABASE_URL is not set, so there is no database to load; no job ran')
  await finish()
}
try {
  db = await connect()
  const abandoned = await closeAbandonedRuns(db)
  if (abandoned) console.log(`Marked ${abandoned} unfinished earlier run(s) as failed`)
  if (!options.check) {
    for (const job of selectedNames.length ? selectedNames.map(n => byName.get(n)!) : jobs) {
      const started = Date.now()
      const seconds = () => (Date.now() - started) / 1000
      try {
        const { rows, asOf } = await withRun(db, job.name, job.work)
        outcomes.push({ name: job.name, status: 'succeeded', rows, asOf, seconds: seconds() })
        console.log(`${job.name}: ${rows} rows, data as of ${asOf ?? 'n/a'}, ${seconds().toFixed(1)}s`)
      } catch (error) {
        outcomes.push({ name: job.name, status: 'failed', seconds: seconds() })
        console.error(`${job.name}: failed`, error)
      }
    }
    outcomes.push(...await refreshDerived(db, outcomes.filter(o => o.status === 'succeeded').map(o => o.name)))
  }
  try {
    freshness = await readFreshness(db)
  } catch (error) {
    warn('freshness', `could not read public.ingest_freshness (${error instanceof Error ? error.message : String(error)}); sources not checked`)
  }
} catch (error) {
  // No database connection: report it like a failed job, so the alert still goes out.
  outcomes.push({ name: 'database', status: 'failed', seconds: 0 })
  console.error('database: failed', error)
} finally {
  await db?.end().catch(() => undefined)
}
await finish()

/** Reports what happened and ends the process. */
async function finish(): Promise<never> {
  const report = buildReport({
    outcomes, freshness, jobs: reported, warnings: recordedWarnings(), skipped: recordedSkips()
  })
  publishReport(report)
  await sendAlert(report)
  process.exit(exitCode(report))
}
