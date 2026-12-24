import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { parse } from 'yaml'
import { azCycles } from '../../ingest/jobs/az-contributions.ts'
import { prepareFor } from '../../ingest/jobs/census-zcta-districts.ts'
import { voteChambers } from '../../ingest/jobs/congress-votes.ts'
import { electionYears } from '../../ingest/jobs/election-results.ts'
import { cycles } from '../../ingest/jobs/fec-committees.ts'
import { fetchCycle } from '../../ingest/jobs/fec-outside-spending.ts'
import { years } from '../../ingest/jobs/lda.ts'
import { OpenFecApi, PER_PAGE } from '../../ingest/lib/openfec.ts'
import { jobsInPart, PARTS } from '../../ingest/lib/parts.ts'
import { annotations, buildReport, exitCode, recordedSkips, summaryMarkdown, type JobOutcome } from '../../ingest/lib/report.ts'
import { IE_CSV, SCHEDULE_E_ROWS } from './fec-outside-spending.fixtures'

// A skipped ingest is a failed ingest. These tests hold that rule in place.

const ROOT = resolve(import.meta.dirname, '../..')
/** Starting node and importing every job takes a few seconds on a busy machine. */
const SPAWN_TIMEOUT_MS = 60_000

let dir: string

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'pt-skips-'))
})

afterAll(() => {
  rmSync(dir, { recursive: true, force: true })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

interface Step {
  'name'?: string
  'run'?: string
  'if'?: unknown
  'continue-on-error'?: unknown
}

const workflowFile = (name: string) => parse(readFileSync(join(ROOT, '.github/workflows', name), 'utf8'))
const nightly = workflowFile('ingest.yml') as {
  jobs: Record<string, { 'if'?: unknown, 'continue-on-error'?: unknown, 'needs'?: string | string[], 'with'?: { part: string } }>
}
const partWorkflow = workflowFile('ingest-part.yml') as {
  jobs: Record<string, { 'if'?: unknown, 'continue-on-error'?: unknown, 'steps': Step[] }>
}
const job = partWorkflow.jobs.ingest!
const step = job.steps.find(s => s.name === 'Ingest')!

/** Skips recorded while `fn` ran. */
async function skipsFrom(fn: () => Promise<unknown>) {
  const before = recordedSkips().length
  await fn()
  return recordedSkips().slice(before)
}

describe('the ingest workflow', () => {
  it('fails, naming the secret, when DATABASE_URL is not set', () => {
    const alert = join(dir, 'alert.md')
    const summary = join(dir, 'summary.md')
    // The step's own script, run the way GitHub runs it, with the empty value an unset secret gives.
    const { status, stdout } = spawnSync('bash', ['-e', '-c', step.run!], {
      cwd: ROOT,
      encoding: 'utf8',
      env: { PATH: process.env.PATH, DATABASE_URL: '', PART: 'congress', JOBS: '', GITHUB_ACTIONS: 'true', GITHUB_STEP_SUMMARY: summary, INGEST_ALERT_FILE: alert }
    })
    expect(status).toBe(1)
    expect(stdout).toContain('::error title=Ingest skipped%3A ingest::DATABASE_URL is not set')
    expect(readFileSync(summary, 'utf8')).toContain('## Ingest failed')
    // The alert issue step posts this file.
    expect(existsSync(alert) && readFileSync(alert, 'utf8')).toContain('- ingest: DATABASE_URL is not set')
  }, SPAWN_TIMEOUT_MS)

  it('has no condition that could skip the job or the load, or ignore its failure', () => {
    for (const part of [job, step]) {
      expect(part.if).toBeUndefined()
      expect(part['continue-on-error']).toBeUndefined()
    }
    // After `people`, a part starts whether or not `people` succeeded.
    for (const [name, part] of Object.entries(nightly.jobs)) {
      if (!part.with) continue
      expect(part.if).toBe(name === 'people' ? undefined : '${{ !cancelled() }}')
      expect(part['continue-on-error']).toBeUndefined()
    }
  })

  it('runs every part, and an alert after all of them', () => {
    const parts = Object.keys(PARTS)
    expect(Object.values(nightly.jobs).flatMap(j => j.with?.part ?? [])).toEqual(parts)
    expect(nightly.jobs.alert).toMatchObject({ needs: parts, if: 'always()' })
  })
})

describe('the parts', () => {
  const order = async (name: string) => (await import(`../../ingest/jobs/${name}.ts`) as { order: number }).order

  it('hold every job once, in run order', async () => {
    const files = readdirSync(join(ROOT, 'ingest/jobs')).map(f => f.replace(/\.ts$/, ''))
    expect(Object.values(PARTS).flat().sort()).toEqual(files.sort())
    for (const jobs of Object.values(PARTS)) {
      const orders = await Promise.all(jobs.map(order))
      expect(orders).toEqual([...orders].sort((a, b) => a - b))
    }
  })

  it('run only the named jobs that are theirs', () => {
    expect(jobsInPart('congress', ['congress-votes', 'lda'])).toEqual(['congress-votes'])
    expect(jobsInPart('money', ['congress-votes', 'lda'])).toEqual([])
    expect(jobsInPart('lobbying')).toEqual(['lda'])
  })

  it('leave a run with nothing to do in a part green, and refuse an unknown part', () => {
    const run = (...args: string[]) => spawnSync('node', ['ingest/run.ts', ...args], { cwd: ROOT, encoding: 'utf8', env: { PATH: process.env.PATH } })
    expect(run('--part', 'money', 'congress-votes')).toMatchObject({ status: 0, stdout: expect.stringContaining('nothing to do') })
    expect(run('--part', 'senate')).toMatchObject({ status: 2, stderr: expect.stringContaining('Unknown part: senate') })
  }, SPAWN_TIMEOUT_MS)
})

describe('the run report', () => {
  const ok: JobOutcome[] = [{ name: 'fec-outside-spending', status: 'succeeded', rows: 7, asOf: '2026-12-16', seconds: 2 }]
  const report = buildReport({ outcomes: ok, freshness: [], jobs: [], skipped: [{ source: 'fec-outside-spending', reason: 'KEY is not set' }] })

  it('fails when a job loaded only part of its data', () => {
    expect(report).toMatchObject({ status: 'failed', failed: [] })
    expect(exitCode(report, {})).toBe(1)
    expect(annotations(report)).toEqual(['::error title=Ingest skipped%3A fec-outside-spending::KEY is not set'])
  })

  it('shows the job as incomplete and says what was skipped', () => {
    const markdown = summaryMarkdown(report)
    expect(markdown).toContain('| fec-outside-spending | incomplete | 7 |')
    expect(markdown).toContain('**Skipped** (counts as failed):\n\n- fec-outside-spending: KEY is not set')
  })
})

describe('jobs', () => {
  it('record outside spending read without a key, or cut short', async () => {
    vi.stubGlobal('fetch', async () => new Response(IE_CSV))
    const none = async () => {
      throw new Error('no call expected')
    }
    expect(await skipsFrom(() => fetchCycle(2026, new OpenFecApi({ fetch: none })))).toEqual([
      { source: 'fec-outside-spending', reason: '2026: API_DATA_GOV_KEY is not set; regular-report rows not loaded' }
    ])
    const page = { results: Array.from({ length: PER_PAGE }, () => SCHEDULE_E_ROWS[0]!), pagination: { last_indexes: { last_index: '100' } } }
    const cut = new OpenFecApi({ key: 'k', maxRequests: 1, fetch: async () => new Response(JSON.stringify(page)) })
    expect((await skipsFrom(() => fetchCycle(2026, cut))).map(s => s.reason)).toEqual([expect.stringContaining('ran out')])
    const whole = new OpenFecApi({ key: 'k', fetch: async () => new Response(JSON.stringify({ results: SCHEDULE_E_ROWS })) })
    expect(await skipsFrom(() => fetchCycle(2026, whole))).toEqual([])
  })

  it('record a next Congress file that exists but cannot be read, not one that is not out yet', async () => {
    const file = Buffer.from('GEOID_CD119_20|GEOID_ZCTA5_20|AREALAND_PART|AREAWATER_PART\n0403|85003|750|0\n')
    const server = (nextStatus: number) => async (url: string) => {
      if (url.includes('cd120')) throw new Error(`GET ${url}: HTTP ${nextStatus}`)
      return { body: file, asOf: '2024-08-01' }
    }
    expect(await skipsFrom(() => prepareFor(119, server(404)))).toEqual([])
    expect(await skipsFrom(() => prepareFor(119, server(503)))).toEqual([
      { source: 'census-zcta-districts', reason: expect.stringContaining('HTTP 503') }
    ])
  })

  it('fail when a setting selects nothing to load', () => {
    expect(() => cycles('2025')).toThrow('FEC_CYCLES="2025" selects nothing')
    expect(() => azCycles('2022')).toThrow('AZ_CYCLES="2022" selects nothing')
    expect(() => years('x')).toThrow('LDA_YEARS="x" selects nothing')
    expect(() => electionYears('2025')).toThrow('ELECTION_YEARS="2025" selects nothing')
    expect(() => voteChambers('commons')).toThrow('CONGRESS_VOTE_CHAMBERS="commons" selects nothing')
    expect([...voteChambers('')]).toEqual(['house', 'senate'])
  })
})
