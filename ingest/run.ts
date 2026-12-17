// Nightly ingest. Usage: node ingest/run.ts [job ...]   (no jobs = all, by `order`)
//
// Every file in ingest/jobs/ is a job named after the file. It exports
// `run(db)` and `order` (lower runs first; jobs that need people or
// committees run after the jobs that load them).
import { readdirSync } from 'node:fs'
import { connect, withRun, type Db, type JobResult } from './lib/db.ts'

interface Job {
  name: string
  order: number
  run: (db: Db) => Promise<JobResult>
}

async function loadJobs(): Promise<Job[]> {
  const dir = new URL('./jobs/', import.meta.url)
  const files = readdirSync(dir).filter(f => f.endsWith('.ts')).sort()
  const jobs = await Promise.all(files.map(async (file) => {
    const mod = await import(new URL(file, dir).href) as Partial<Job>
    if (typeof mod.run !== 'function' || typeof mod.order !== 'number') {
      throw new Error(`ingest/jobs/${file} must export run(db) and order`)
    }
    return { name: file.replace(/\.ts$/, ''), order: mod.order, run: mod.run }
  }))
  return jobs.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name))
}

const jobs = await loadJobs()
const byName = new Map(jobs.map(j => [j.name, j]))
const names = process.argv.slice(2)
const unknown = names.filter(n => !byName.has(n))
if (unknown.length) {
  console.error(`Unknown job: ${unknown.join(', ')}. Jobs: ${jobs.map(j => j.name).join(', ')}`)
  process.exit(2)
}

const db = await connect()
let failed = false
try {
  for (const job of names.length ? names.map(n => byName.get(n)!) : jobs) {
    const started = Date.now()
    try {
      const { rows, asOf } = await withRun(db, job.name, job.run)
      console.log(`${job.name}: ${rows} rows, data as of ${asOf ?? 'n/a'}, ${((Date.now() - started) / 1000).toFixed(1)}s`)
    } catch (error) {
      failed = true
      console.error(`${job.name}: failed`, error)
    }
  }
} finally {
  await db.end()
}
process.exit(failed ? 1 : 0)
