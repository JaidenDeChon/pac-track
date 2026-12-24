import type pg from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { ingest, JOB, load, postedSince } from '../../ingest/jobs/lda.ts'
import { inTransaction, withRun, type JobResult, type PhasedJob } from '../../ingest/lib/db.ts'
import type { GetJson } from '../../ingest/lib/lda.ts'
import { recordedWarnings } from '../../ingest/lib/report.ts'
import { CONTRIBUTIONS_PAGE, fixtureApi, LIVE_CONTRIBUTIONS_PAGE, LIVE_FILINGS_PAGE } from '../ingest/lda.fixtures'
import { createTestDb } from './harness'

let db: pg.Client
let drop: () => Promise<void>

const LDA_TABLES = [
  'lda_issue_codes', 'lda_government_entities', 'lda_registrants', 'lda_clients', 'lda_lobbyists',
  'lda_filings', 'lda_activities', 'lda_activity_government_entities', 'lda_activity_lobbyists',
  'lda_contribution_reports', 'lda_contribution_items'
]

async function counts(): Promise<Record<string, number>> {
  const out: Record<string, number> = {}
  for (const t of LDA_TABLES) out[t] = Number((await db.query(`select count(*) from public.${t}`)).rows[0].count)
  return out
}

/** Runs `fn` as anon inside a transaction that is rolled back. */
async function asAnon<T>(fn: () => Promise<T>): Promise<T> {
  await db.query('begin')
  try {
    await db.query('set local role anon')
    return await fn()
  } finally {
    await db.query('rollback')
  }
}

/** The job as it runs nightly: every batch in a transaction of its own. */
const stored = (get: GetJson, outOfTime?: () => boolean): PhasedJob<JobResult> => ({
  prepare: d => ingest(d, get, { years: [2026], write: work => inTransaction(d, work), outOfTime }),
  load
})

let firstRun: { rows: number, asOf: string | null }
let firstRequests: string[]

beforeAll(async () => {
  ;({ db, drop } = await createTestDb())
  const api = fixtureApi()
  firstRun = await withRun(db, JOB, d => ingest(d, api.get, { years: [2025, 2026], batchSize: 3 }))
  firstRequests = api.requested
})

afterAll(async () => {
  await drop?.()
})

describe('LDA schema', () => {
  it('enables row-level security on every LDA table, readable by anon and not writable', async () => {
    const { rows } = await db.query(`select tablename from pg_tables where schemaname = 'public' and tablename like 'lda\\_%' and not rowsecurity`)
    expect(rows).toEqual([])
    for (const table of LDA_TABLES) {
      await expect(asAnon(() => db.query(`select * from public.${table} limit 1`))).resolves.toBeDefined()
    }
    await expect(asAnon(() => db.query(`delete from public.lda_filings`))).rejects.toThrow(/permission denied/)
    await expect(asAnon(() => db.query(`insert into public.lda_issue_codes values ('ZZZ', 'x')`))).rejects.toThrow(/permission denied/)
  })

  it('has no combined total column and an as_of on every amount table', async () => {
    const { rows } = await db.query(`
      select table_name, column_name from information_schema.columns
      where table_schema = 'public' and table_name like 'lda\\_%' and column_name ~ 'total'`)
    expect(rows).toEqual([])
    const { rows: money } = await db.query(`
      select c.table_name,
        bool_or(c2.column_name = 'as_of') as has_as_of, bool_or(c2.column_name = 'filing_uuid') as has_filing
      from information_schema.columns c
      join information_schema.columns c2 on c2.table_schema = c.table_schema and c2.table_name = c.table_name
      where c.table_schema = 'public' and c.table_name like 'lda\\_%' and c.domain_name = 'usd'
      group by c.table_name order by c.table_name`)
    expect(money).toEqual([
      { table_name: 'lda_contribution_items', has_as_of: true, has_filing: true },
      { table_name: 'lda_filings', has_as_of: true, has_filing: true }
    ])
  })
})

describe('LDA ingest', () => {
  it('loads every table from a full run', async () => {
    expect(firstRun).toEqual({ rows: 6, asOf: '2026-07-30' })
    expect(await counts()).toEqual({
      lda_issue_codes: 3,
      lda_government_entities: 3,
      lda_registrants: 2,
      lda_clients: 3,
      lda_lobbyists: 2,
      lda_filings: 4,
      lda_activities: 5,
      lda_activity_government_entities: 6,
      lda_activity_lobbyists: 6,
      lda_contribution_reports: 2,
      lda_contribution_items: 2
    })
  })

  it('asks for every filing of each year, oldest posted first, on the first run', () => {
    expect(firstRequests.filter(u => !u.includes('page=2'))).toEqual([
      'https://lda.gov/api/v1/filings/?filing_year=2025&ordering=dt_posted&page_size=25',
      'https://lda.gov/api/v1/contributions/?filing_year=2025&ordering=dt_posted&page_size=25',
      'https://lda.gov/api/v1/filings/?filing_year=2026&ordering=dt_posted&page_size=25',
      'https://lda.gov/api/v1/contributions/?filing_year=2026&ordering=dt_posted&page_size=25'
    ])
  })

  it('stores amounts as reported with their filing and posted date', async () => {
    const { rows } = await db.query(`
      select filing_type, income::text, expenses::text, as_of::text, client_id
      from public.lda_filings order by posted_at`)
    expect(rows).toEqual([
      { filing_type: 'RR', income: null, expenses: null, as_of: '2026-02-01', client_id: 1550002 },
      { filing_type: 'Q1', income: '40000.00', expenses: null, as_of: '2026-04-15', client_id: 1550001 },
      { filing_type: 'Q1', income: null, expenses: '1250000.00', as_of: '2026-04-18', client_id: 1550099 },
      { filing_type: '1A', income: '45000.00', expenses: null, as_of: '2026-05-02', client_id: 1550001 }
    ])
    const { rows: items } = await db.query(`
      select r.filer_type, l.last_name, i.amount::text, i.contributed_on::text, i.as_of::text, i.honoree_name
      from public.lda_contribution_items i
      join public.lda_contribution_reports r using (filing_uuid)
      left join public.lda_lobbyists l on l.id = r.lobbyist_id
      order by i.position`)
    expect(items).toEqual([
      { filer_type: 'lobbyist', last_name: 'ROE', amount: '2500.00', contributed_on: '2026-03-14', as_of: '2026-07-30', honoree_name: 'Sen. Example Person' },
      { filer_type: 'lobbyist', last_name: 'ROE', amount: '1000.00', contributed_on: '2026-05-01', as_of: '2026-07-30', honoree_name: 'Rep. Other Person' }
    ])
  })

  it('links activities to issues, entities and lobbyists', async () => {
    const { rows } = await db.query(`
      select a.position, c.name as issue, array_agg(distinct e.name order by e.name) as entities,
        array_agg(distinct l.last_name || ':' || coalesce(al.covered_position, '-') order by l.last_name || ':' || coalesce(al.covered_position, '-')) as lobbyists
      from public.lda_activities a
      join public.lda_issue_codes c on c.code = a.issue_code
      join public.lda_activity_government_entities ae on ae.activity_id = a.id
      join public.lda_government_entities e on e.id = ae.entity_id
      join public.lda_activity_lobbyists al on al.activity_id = a.id
      join public.lda_lobbyists l on l.id = al.lobbyist_id
      where a.filing_uuid = '0a1b2c3d-0000-4000-8000-000000000001'
      group by a.position, c.name order by a.position`)
    expect(rows).toEqual([
      { position: 1, issue: 'Taxation/Internal Revenue Code', entities: ['HOUSE OF REPRESENTATIVES', 'SENATE'],
        lobbyists: ['DOE:-', 'ROE:Legislative Director, Rep. Example, 2015-2019'] },
      { position: 2, issue: 'Trade (Domestic/Foreign)', entities: ['Commerce, Dept of (DOC)', 'HOUSE OF REPRESENTATIVES'],
        lobbyists: ['ROE:Legislative Director, Rep. Example, 2015-2019'] }
    ])
  })

  it('keeps client details from the newest filing', async () => {
    const { rows } = await db.query(`select name, as_of::text, source_filing_uuid from public.lda_clients where id = 1550001`)
    expect(rows).toEqual([{ name: 'ACME WIDGETS INC', as_of: '2026-05-02', source_filing_uuid: '0a1b2c3d-0000-4000-8000-000000000002' }])
  })

  it('goes on from the day before the newest filing stored for each year, and is idempotent', async () => {
    expect(await postedSince(db, 'lda_filings', 2026)).toBe('2026-05-01')
    expect(await postedSince(db, 'lda_contribution_reports', 2026)).toBe('2026-07-29')
    expect(await postedSince(db, 'lda_filings', 2025)).toBeUndefined()
    const before = await counts()
    const ids = (await db.query(`select id from public.lda_activities order by id`)).rows

    const api = fixtureApi()
    const second = await withRun(db, JOB, d => ingest(d, api.get, { years: [2025, 2026] }))
    expect(second).toEqual({ rows: 6, asOf: '2026-07-30' })
    expect(api.requested.filter(u => !u.includes('page=2'))).toEqual([
      // 2025 has nothing loaded yet, so it is asked for in full.
      'https://lda.gov/api/v1/filings/?filing_year=2025&ordering=dt_posted&page_size=25',
      'https://lda.gov/api/v1/contributions/?filing_year=2025&ordering=dt_posted&page_size=25',
      `https://lda.gov/api/v1/filings/?filing_year=2026&filing_dt_posted_after=2026-05-01&ordering=dt_posted&page_size=25`,
      `https://lda.gov/api/v1/contributions/?filing_year=2026&filing_dt_posted_after=2026-07-29&ordering=dt_posted&page_size=25`
    ])
    expect(await counts()).toEqual(before)
    expect((await db.query(`select id from public.lda_activities order by id`)).rows).toEqual(ids)
  })

  it('does not overwrite newer details with an older filing', async () => {
    const older = { ...CONTRIBUTIONS_PAGE.results[0]!, filing_uuid: '0b000000-0000-4000-8000-000000000009',
      dt_posted: '2026-01-02T09:00:00-05:00', registrant: { ...CONTRIBUTIONS_PAGE.results[0]!.registrant, name: 'OLD NAME' } }
    const api = fixtureApi({ filings: [], contributions: [{ count: 1, next: null, previous: null, results: [older] }] })
    await withRun(db, JOB, d => ingest(d, api.get, { years: [2026] }))
    const { rows } = await db.query(`select name from public.lda_registrants where id = 402200`)
    expect(rows).toEqual([{ name: 'ACME WIDGETS INC' }])
    expect(Number((await db.query(`select count(*) from public.lda_contribution_reports`)).rows[0].count)).toBe(3)
  })

  it('keeps the batches stored before a failure, and records the run as failed', async () => {
    const before = await counts()
    const api = fixtureApi()
    const failing = async (url: string) => {
      if (url.includes('/contributions/')) throw new Error('HTTP 503')
      return api.get(url)
    }
    await db.query(`delete from public.lda_filings where filing_type = 'RR'`)
    expect((await counts()).lda_filings).toBe(before.lda_filings! - 1)
    await expect(withRun(db, JOB, stored(failing))).rejects.toThrow('HTTP 503')
    expect(await counts()).toEqual(before)
    const { rows } = await db.query(`select status from public.ingest_runs where source = $1 order by id desc limit 1`, [JOB])
    expect(rows).toEqual([{ status: 'failed' }])
  })

  it('stores nothing of a batch whose writes fail', async () => {
    const before = await counts()
    await expect(inTransaction(db, async () => {
      await db.query(`delete from public.lda_filings`)
      throw new Error('disk full')
    })).rejects.toThrow('disk full')
    expect(await counts()).toEqual(before)
  })

  it('stops when time runs out, and the next run goes on from what is stored', async () => {
    await db.query(`truncate ${LDA_TABLES.map(t => `public.${t}`).join(', ')}`)
    const first = fixtureApi()
    await withRun(db, JOB, stored(first.get, () => true))
    expect(first.requested).toEqual(['https://lda.gov/api/v1/filings/?filing_year=2026&ordering=dt_posted&page_size=25'])
    expect((await counts()).lda_filings).toBe(2)
    expect((await counts()).lda_contribution_reports).toBe(0)
    expect(recordedWarnings().at(-1)).toEqual({
      source: JOB, message: 'time ran out while reading 2026; lobbying data is incomplete until later runs read the rest'
    })
    const since = await postedSince(db, 'lda_filings', 2026)
    expect(since).toBeDefined()

    const second = fixtureApi()
    await withRun(db, JOB, stored(second.get))
    expect(second.requested[0]).toContain(`filing_dt_posted_after=${since}`)
    expect((await counts()).lda_filings).toBe(4)
    expect((await counts()).lda_contribution_reports).toBe(2)
  })
})

describe('LDA shapes seen live', () => {
  it('marks an amended filing as superseded by its amendment, never adding the two', async () => {
    const { rows } = await db.query(`
      select filing_type, income::text, superseded_by from public.lda_filings
      where client_id = 1550001 order by posted_at`)
    expect(rows).toEqual([
      { filing_type: 'Q1', income: '40000.00', superseded_by: '0a1b2c3d-0000-4000-8000-000000000002' },
      { filing_type: '1A', income: '45000.00', superseded_by: null }
    ])
  })

  it('loads termination amendments, no-activity reports and registrations as their own kinds', async () => {
    const api = fixtureApi({ filings: [LIVE_FILINGS_PAGE], contributions: [LIVE_CONTRIBUTIONS_PAGE] })
    await withRun(db, JOB, d => ingest(d, api.get, { years: [2026] }))
    const { rows } = await db.query(`
      select f.filing_type, f.filing_period, f.income::text, f.no_activity, f.superseded_by is not null as superseded,
        (select count(*)::int from public.lda_activities a where a.filing_uuid = f.filing_uuid) as activities
      from public.lda_filings f where f.client_id in (1550001, 201840) order by f.posted_at`)
    expect(rows).toEqual([
      // The registration has the Q1 period but is not grouped with the Q1 report.
      { filing_type: 'RR', filing_period: 'first_quarter', income: null, no_activity: false, superseded: false, activities: 1 },
      { filing_type: 'Q1', filing_period: 'first_quarter', income: '40000.00', no_activity: false, superseded: true, activities: 2 },
      { filing_type: '1A', filing_period: 'first_quarter', income: '45000.00', no_activity: false, superseded: false, activities: 1 },
      { filing_type: '2T', filing_period: 'second_quarter', income: '10000.00', no_activity: false, superseded: true, activities: 1 },
      { filing_type: '2@', filing_period: 'second_quarter', income: '20000.00', no_activity: false, superseded: false, activities: 1 },
      { filing_type: 'Q3Y', filing_period: 'third_quarter', income: '20000.00', no_activity: true, superseded: false, activities: 0 }
    ])
    const { rows: [inEffect] } = await db.query(`
      select array_agg(income::text order by filing_period) as incomes from public.lda_filings
      where client_id = 201840 and superseded_by is null`)
    expect(inEffect).toEqual({ incomes: ['20000.00'] })
    const { rows: positions } = await db.query(`
      select distinct al.covered_position from public.lda_activity_lobbyists al where al.lobbyist_id = 77003`)
    expect(positions).toEqual([{ covered_position: null }])
  })

  it('marks an amended LD-203 report as superseded by its amendment', async () => {
    const { rows } = await db.query(`
      select r.filing_type, r.filer_type, r.superseded_by is not null as superseded,
        (select array_agg(i.amount::text order by i.position) from public.lda_contribution_items i where i.filing_uuid = r.filing_uuid) as amounts
      from public.lda_contribution_reports r where r.lobbyist_id = 77001 order by r.posted_at`)
    expect(rows).toEqual([
      { filing_type: 'MM', filer_type: 'lobbyist', superseded: true, amounts: ['2500.00', '1000.00'] },
      { filing_type: 'MA', filer_type: 'lobbyist', superseded: false, amounts: ['1000.00'] }
    ])
    const { rows: org } = await db.query(`
      select filer_type, lobbyist_id, no_contributions, superseded_by from public.lda_contribution_reports
      where filing_uuid = '24d18176-0e33-4710-9d07-fcbcc9c309be'`)
    expect(org).toEqual([{ filer_type: 'organization', lobbyist_id: null, no_contributions: true, superseded_by: null }])
  })

  it('keeps superseded marks right when a filing is loaded again', async () => {
    const api = fixtureApi()
    await withRun(db, JOB, d => ingest(d, api.get, { years: [2026] }))
    const { rows } = await db.query(`
      select filing_type, superseded_by is not null as superseded from public.lda_filings
      where client_id = 1550001 order by posted_at`)
    expect(rows).toEqual([
      { filing_type: 'RR', superseded: false },
      { filing_type: 'Q1', superseded: true },
      { filing_type: '1A', superseded: false },
      { filing_type: 'Q3Y', superseded: false }
    ])
  })
})
