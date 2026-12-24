import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { jobWork } from '../../ingest/lib/db.ts'
import { ensureFreeSpace, formatBytes, freeBytes, limitDuckDbTemp, PARQUET_PER_COMPRESSED_BYTE } from '../../ingest/lib/disk.ts'
import { openDuckDb } from '../../ingest/lib/duckdb.ts'
import { annotations, buildReport, exitCode, publishReport, summaryMarkdown, type Freshness, type JobOutcome } from '../../ingest/lib/report.ts'

let dir: string

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'pt-ops-'))
})

afterAll(() => {
  rmSync(dir, { recursive: true, force: true })
})

const fresh = (source: string, extra: Partial<Freshness> = {}): Freshness => ({
  source, max_run_age_hours: 36, max_data_age_days: 10,
  last_succeeded_at: '2026-12-18T08:01:00+00', data_as_of: '2026-12-13', run_stale: false, data_stale: false, ...extra
})

const JOBS = ['legislators', 'fec-contributions', 'lda', 'fec-summaries']
const ok: JobOutcome[] = [
  { name: 'legislators', status: 'succeeded', rows: 12, asOf: '2026-12-18', seconds: 3.2 },
  { name: 'fec-contributions', status: 'succeeded', rows: 90210, asOf: '2026-12-13', seconds: 1500 }
]

describe('job modules', () => {
  const run = async () => ({ rows: 1, asOf: null })
  const load = async () => ({ rows: 2, asOf: null })
  const prepare = async () => 'files'

  it('takes run(db), or prepare and load', () => {
    expect(jobWork('a.ts', { order: 1, run })).toBe(run)
    expect(jobWork('b.ts', { order: 1, prepare, load })).toEqual({ prepare, load })
    expect(jobWork('c.ts', { order: 1, run, prepare, load })).toEqual({ prepare, load })
  })

  it('gives load alone an empty prepare', async () => {
    const work = jobWork('d.ts', { order: 1, load })
    expect(typeof work).toBe('object')
    expect(await (work as { prepare: () => Promise<unknown> }).prepare()).toBeUndefined()
  })

  it('rejects modules without order or work', () => {
    expect(() => jobWork('e.ts', { run })).toThrow(/must export order/)
    expect(() => jobWork('f.ts', { order: 1 })).toThrow(/must export run\(db\), or prepare\(db\) and load/)
    expect(() => jobWork('g.ts', { order: 1, prepare })).toThrow(/without load/)
  })
})

describe('run report', () => {
  it('is ok when every job succeeded and every source is fresh', () => {
    const r = buildReport({ outcomes: ok, freshness: JOBS.map(s => fresh(s)), jobs: JOBS })
    expect(r).toMatchObject({ status: 'ok', failed: [], stale: [], unchecked: [] })
    expect(exitCode(r, {})).toBe(0)
    expect(annotations(r)).toEqual([])
  })

  it('fails when a job failed, and lists stale sources and jobs with no expectation', () => {
    const r = buildReport({
      outcomes: [...ok, { name: 'lda', status: 'failed', seconds: 4 }],
      freshness: [fresh('legislators'), fresh('fec-contributions', { data_stale: true, data_as_of: '2026-11-29' }), fresh('lda'), fresh('fec_bulk', { run_stale: true })],
      jobs: JOBS
    })
    expect(r.status).toBe('failed')
    expect(r.failed).toEqual(['lda'])
    // Only sources that are jobs count; fec_bulk is not one.
    expect(r.stale.map(f => f.source)).toEqual(['fec-contributions'])
    expect(r.unchecked).toEqual(['fec-summaries'])
    expect(exitCode(r, {})).toBe(1)
  })

  it('warns on stale sources unless INGEST_STALE=fail', () => {
    const r = buildReport({ outcomes: ok, freshness: [fresh('legislators', { run_stale: true, last_succeeded_at: null })], jobs: ['legislators'] })
    expect(r.status).toBe('stale')
    expect(exitCode(r, {})).toBe(0)
    expect(exitCode(r, { INGEST_STALE: 'fail' })).toBe(1)
  })

  it('writes a summary without error text', () => {
    const r = buildReport({
      outcomes: [...ok, { name: 'lda', status: 'failed', seconds: 4 }],
      freshness: [
        fresh('fec-contributions', { data_stale: true, data_as_of: '2026-11-29' }),
        fresh('lda', { run_stale: true, last_succeeded_at: '2026-12-15T08:00:00+00', data_stale: true, data_as_of: null, max_data_age_days: 14 })
      ],
      jobs: ['fec-contributions', 'lda'],
      warnings: [{ source: 'fec-contributions', message: 'upload of fec/2026/indiv.parquet to Storage failed: HTTP 413' }]
    })
    expect(summaryMarkdown(r, 'https://github.com/o/r/actions/runs/1')).toBe([
      '## Ingest failed',
      '',
      '| Job | Result | Rows | Data as of | Time |',
      '|---|---|---:|---|---:|',
      '| legislators | succeeded | 12 | 2026-12-18 | 3s |',
      '| fec-contributions | succeeded | 90210 | 2026-12-13 | 1500s |',
      '| lda | failed |  |  | 4s |',
      '',
      '**Failed:** lda. The error is in the run log (https://github.com/o/r/actions/runs/1) and in ingest_runs.error.',
      '',
      '**Stale sources:**',
      '',
      '- fec-contributions: data as of 2026-11-29, more than 10 days old',
      '- lda: last succeeded 2026-12-15 08:00 UTC, more than 36 hours ago; no data date recorded',
      '',
      '**Warnings:**',
      '',
      '- fec-contributions: upload of fec/2026/indiv.parquet to Storage failed: HTTP 413',
      ''
    ].join('\n'))
  })

  it('escapes annotations', () => {
    const r = buildReport({
      outcomes: [{ name: 'lda', status: 'failed', seconds: 1 }],
      freshness: [],
      jobs: ['lda'],
      warnings: [{ source: 'x', message: '100% done\nnext: line' }]
    })
    expect(annotations(r)).toEqual([
      '::error title=Ingest failed%3A lda::lda failed. Jobs that save as they go keep what they had saved. See the log above.',
      '::warning title=Ingest warning%3A x::100%25 done%0Anext: line'
    ])
  })

  it('publishes to the step summary, outputs and alert file', () => {
    const files = { GITHUB_STEP_SUMMARY: join(dir, 'summary.md'), GITHUB_OUTPUT: join(dir, 'output'), INGEST_ALERT_FILE: join(dir, 'alert', 'body.md') }
    for (const f of [files.GITHUB_STEP_SUMMARY, files.GITHUB_OUTPUT]) writeFileSync(f, '')
    const failed = buildReport({ outcomes: [{ name: 'lda', status: 'failed', seconds: 1 }], freshness: [fresh('legislators', { run_stale: true })], jobs: ['lda', 'legislators'] })
    publishReport(failed, files)
    expect(readFileSync(files.GITHUB_OUTPUT, 'utf8')).toBe('status=failed\nfailed=lda\nskipped=\nstale=legislators\n')
    expect(readFileSync(files.GITHUB_STEP_SUMMARY, 'utf8')).toContain('## Ingest failed')
    expect(readFileSync(files.INGEST_ALERT_FILE, 'utf8')).toContain('- legislators: last succeeded')
    publishReport(buildReport({ outcomes: ok, freshness: [], jobs: ['legislators'] }), files)
    expect(readFileSync(files.INGEST_ALERT_FILE, 'utf8')).toBe('')
  })
})

describe('disk space', () => {
  it('reads free space', () => {
    expect(freeBytes(dir)).toBeGreaterThan(0)
  })

  it('stops before a step that would fill the disk', () => {
    const free = () => 3e9
    expect(() => ensureFreeSpace(dir, 1.5e9, 'indiv 2026', 1e9, free)).not.toThrow()
    expect(() => ensureFreeSpace(dir, 2.5e9, 'indiv 2026', 1e9, free))
      .toThrow(`indiv 2026 needs 2.50 GB plus 1.00 GB spare in ${dir}; 3.00 GB free`)
  })

  it('formats sizes and keeps the measured Parquet ratio', () => {
    expect(formatBytes(1_363_188_125)).toBe('1.36 GB')
    expect(1_050_200_538 / 1_363_188_125).toBeLessThan(PARQUET_PER_COMPRESSED_BYTE)
  })

  it('caps DuckDB temp files below the free space', async () => {
    const { duck, close } = await openDuckDb(join(dir, 'duck-tmp'))
    try {
      expect(await limitDuckDbTemp(duck, join(dir, 'duck-tmp'), 2e9, () => 10e9)).toBe(8e9)
      const rows = (await duck.runAndReadAll(`select current_setting('max_temp_directory_size') as v`)).getRowObjectsJson()
      expect(rows[0]!.v).toMatch(/^7\.4 GiB|^8\.0 GB|^8000\.0 MB/)
      expect(await limitDuckDbTemp(duck, join(dir, 'duck-tmp'), 2e9, () => 2.5e9)).toBe(1e9)
    } finally {
      close()
    }
  })
})
