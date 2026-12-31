import type pg from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { closeAbandonedRuns, connect, withRun, type Db } from '../../ingest/lib/db.ts'
import { buildReport, readFreshness } from '../../ingest/lib/report.ts'
import { createTestDb } from './harness'

let db: pg.Client
let drop: () => Promise<void>

beforeAll(async () => {
  ;({ db, drop } = await createTestDb())
})

afterAll(async () => {
  await drop?.()
})

/** True when the current statement runs inside a transaction that began before it. */
async function inTransaction(d: Db): Promise<boolean> {
  await d.query('select pg_sleep(0.01)')
  const { rows } = await d.query<{ open: boolean }>(
    `select xact_start < query_start as open from pg_stat_activity where pid = pg_backend_pid()`)
  return rows[0]!.open
}

const runs = async (source: string) => (await db.query(
  `select status, rows_written::int, data_as_of::text, error from public.ingest_runs where source = $1 order by id`, [source])).rows

describe('two-phase jobs', () => {
  it('prepare runs with no transaction open, load inside one', async () => {
    const seen: Record<string, boolean> = {}
    const result = await withRun(db, 'phased', {
      prepare: async (d) => {
        seen.prepare = await inTransaction(d)
        // prepare may read the database.
        const { rows } = await d.query<{ n: number }>('select count(*)::int as n from public.issues')
        return rows[0]!.n
      },
      load: async (d, issues) => {
        seen.load = await inTransaction(d)
        return { rows: issues, asOf: '2026-12-13' }
      }
    })
    expect(seen).toEqual({ prepare: false, load: true })
    expect(result).toEqual({ rows: 12, asOf: '2026-12-13' })
    expect(await runs('phased')).toEqual([{ status: 'succeeded', rows_written: 12, data_as_of: '2026-12-13', error: null }])
  })

  it('a plain job still runs entirely in the transaction', async () => {
    let open = false
    await withRun(db, 'plain', async (d) => {
      open = await inTransaction(d)
      return { rows: 0, asOf: null }
    })
    expect(open).toBe(true)
  })

  it('records a failed prepare without loading anything', async () => {
    let loaded = false
    await expect(withRun(db, 'prepare-fails', {
      prepare: async () => {
        throw new Error('GET https://example.org/file.zip: HTTP 503')
      },
      load: async () => {
        loaded = true
        return { rows: 1, asOf: null }
      }
    })).rejects.toThrow('HTTP 503')
    expect(loaded).toBe(false)
    expect(await runs('prepare-fails')).toEqual([
      { status: 'failed', rows_written: null, data_as_of: null, error: 'GET https://example.org/file.zip: HTTP 503' }
    ])
    // The connection is not left in a transaction.
    expect(await inTransaction(db)).toBe(false)
  })

  it('rolls back a failed load', async () => {
    await expect(withRun(db, 'load-fails', {
      prepare: async () => 'x',
      load: async (d) => {
        await d.query(`delete from public.issues`)
        throw new Error('boom')
      }
    })).rejects.toThrow('boom')
    expect((await db.query('select count(*)::int as n from public.issues')).rows).toEqual([{ n: 12 }])
    expect(await runs('load-fails')).toEqual([{ status: 'failed', rows_written: null, data_as_of: null, error: 'boom' }])
  })

  it('marks runs whose runner stopped as failed', async () => {
    await db.query(`
      insert into public.ingest_runs (source, started_at) values
        ('abandoned', now() - interval '7 hours'), ('still-running', now() - interval '1 hour')`)
    expect(await closeAbandonedRuns(db)).toBe(1)
    expect(await runs('abandoned')).toEqual([{ status: 'failed', rows_written: null, data_as_of: null, error: 'Run did not finish; its runner stopped.' }])
    expect((await runs('still-running'))[0].status).toBe('running')
  })
})

describe('freshness', () => {
  beforeAll(async () => {
    await db.query(`
      insert into public.ingest_runs (source, started_at, finished_at, status, data_as_of, error) values
        -- Fresh run and data.
        ('fec-contributions', now() - interval '2 hours', now() - interval '1 hour', 'succeeded', (now() at time zone 'utc')::date - 5, null),
        -- An older success, then a failure: the success counts, still within 36 hours.
        ('fec-candidates', now() - interval '30 hours', now() - interval '30 hours', 'succeeded', (now() at time zone 'utc')::date - 2, null),
        ('fec-candidates', now() - interval '1 hour', now() - interval '1 hour', 'failed', null, 'secret detail'),
        -- Run too long ago.
        ('lda', now() - interval '50 hours', now() - interval '50 hours', 'succeeded', (now() at time zone 'utc')::date - 3, null),
        -- Ran recently but loaded old data.
        ('fec-outside-spending', now() - interval '1 hour', now() - interval '1 hour', 'succeeded', (now() at time zone 'utc')::date - 5, null),
        -- No data date expected.
        ('legislators', now() - interval '1 hour', now() - interval '1 hour', 'succeeded', null, null),
        -- Ran, but recorded no data date where one is expected.
        ('congress-votes', now() - interval '1 hour', now() - interval '1 hour', 'succeeded', null, null)`)
  })

  it('flags stale runs and stale data', async () => {
    const rows = Object.fromEntries((await readFreshness(db)).map(f => [f.source, [f.run_stale, f.data_stale]]))
    expect(rows).toEqual({
      'az-contributions': [true, false],
      'census-zcta-districts': [true, false],
      'congress-bills': [true, true],
      'congress-votes': [false, true],
      'donor-resolution': [true, true],
      'fec-candidates': [false, false],
      'fec-committee-funding': [true, true],
      'fec-committees': [true, true],
      'fec-contributions': [false, false],
      'fec-outside-spending': [false, true],
      'fec-summaries': [true, true],
      'lda': [true, false],
      'legislators': [false, false]
    })
  })

  it('feeds the run report', async () => {
    const report = buildReport({
      outcomes: [],
      freshness: await readFreshness(db),
      jobs: ['fec-contributions', 'fec-candidates', 'lda', 'legislators', 'new-job']
    })
    expect(report.status).toBe('stale')
    expect(report.stale.map(f => f.source)).toEqual(['lda'])
    expect(report.unchecked).toEqual(['new-job'])
  })

  it('is readable by readers, through finished runs only', async () => {
    await db.query('begin')
    try {
      await db.query('set local role anon')
      const { rows } = await db.query(`select source, last_succeeded_at is not null as ran, run_stale from public.ingest_freshness where source in ('fec-candidates', 'lda') order by source`)
      expect(rows).toEqual([
        { source: 'fec-candidates', ran: true, run_stale: false },
        { source: 'lda', ran: true, run_stale: true }
      ])
      const expectations = await db.query(`select count(*)::int as n from public.ingest_expectations`)
      // 10 sources from the freshness migration, plus donor-resolution, census-zcta-districts and
      // fec-committee-funding.
      expect(expectations.rows).toEqual([{ n: 13 }])
      await expect(db.query(`select error from public.ingest_runs`)).rejects.toThrow(/permission denied/)
    } finally {
      await db.query('rollback')
    }
  })

  it('cannot be changed by readers', async () => {
    await db.query('begin')
    try {
      await db.query('set local role anon')
      await expect(db.query(`update public.ingest_expectations set max_run_age_hours = 1`)).rejects.toThrow(/permission denied/)
    } finally {
      await db.query('rollback')
    }
  })
})

describe('a lost connection', () => {
  it('fails the job that was running instead of ending the process', async () => {
    const { rows: [current] } = await db.query<{ name: string }>('select current_database() as name')
    const url = new URL(process.env.TEST_DATABASE_URL!)
    url.pathname = `/${current!.name}`
    const other = await connect(url.toString())
    const { rows: [backend] } = await other.query<{ pid: number }>('select pg_backend_pid() as pid')
    await expect(withRun(other, 'cut-off', {
      prepare: async () => {
        const closed = new Promise(resolve => other.once('end', resolve))
        await db.query('select pg_terminate_backend($1)', [backend!.pid])
        await closed
      },
      load: async () => ({ rows: 1, asOf: null })
    })).rejects.toThrow()
    // Left for closeAbandonedRuns: the lost connection could not record its own failure.
    expect((await runs('cut-off'))[0].status).toBe('running')
  })
})
