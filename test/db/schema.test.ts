import type pg from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { ISSUES } from '../../app/utils/issues'
import { createTestDb } from './harness'

let db: pg.Client
let drop: () => Promise<void>

type Role = 'anon' | 'authenticated'

/** Runs `fn` as a Supabase role inside a transaction that is rolled back. */
async function as<T>(role: Role, fn: () => Promise<T>): Promise<T> {
  await db.query('begin')
  try {
    await db.query(`set local role ${role}`)
    return await fn()
  } finally {
    await db.query('rollback')
  }
}

const q = (sql: string, params?: unknown[]) => db.query(sql, params)

beforeAll(async () => {
  ;({ db, drop } = await createTestDb())

  // Fixtures, written as the owner (like ingest with the service role).
  await q(`
    insert into public.sources (id, url, kind) values
      ('10000000-0000-4000-8000-000000000001', 'https://example.org/scorecard', 'scorecard'),
      ('10000000-0000-4000-8000-000000000002', 'https://example.org/news', 'news'),
      ('10000000-0000-4000-8000-000000000003', 'https://example.gov/release', 'press_release');
    insert into public.source_snapshots (id, source_id, archive_path, sha256) values
      ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
       'archives/scorecard.html', repeat('a', 64));
    insert into public.people (id, slug, full_name, last_name) values
      ('30000000-0000-4000-8000-000000000001', 'jane-doe', 'Jane Doe', 'Doe');
    insert into public.committees (id, fec_id, slug, name, committee_type, as_of, source_filing_id) values
      ('40000000-0000-4000-8000-000000000001', 'C00000001', 'example-pac', 'Example PAC', 'Q', '2026-10-15', '1849570');
    insert into public.bills (id, jurisdiction, session, bill_type, number, slug, title, source_url, as_of) values
      ('50000000-0000-4000-8000-000000000001', 'us', '119', 'hr', 2, 'hr-2', 'Example Act', 'https://congress.gov/bill/119/hr/2', '2026-10-15');
    insert into public.tags (id, issue_slug, holder_committee_id, stance, bill_id, evidence_source_id, evidence_snapshot_id, verification_status) values
      ('60000000-0000-4000-8000-000000000001', 'housing', '40000000-0000-4000-8000-000000000001', 'supports',
       '50000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'confirmed'),
      ('60000000-0000-4000-8000-000000000002', 'housing', '40000000-0000-4000-8000-000000000001', 'opposes',
       '50000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', null, 'unverified');
    insert into public.ingest_runs (source, status, finished_at, data_as_of, error) values
      ('fec_bulk', 'succeeded', now(), '2026-10-15', null),
      ('fec_bulk', 'failed', now(), null, 'connection reset');
  `)
})

afterAll(async () => {
  await drop?.()
})

describe('schema', () => {
  it('enables row-level security on every public table', async () => {
    const { rows } = await q(`select tablename from pg_tables where schemaname = 'public' and not rowsecurity`)
    expect(rows).toEqual([])
  })

  it('seeds issues in the same order as the app', async () => {
    const { rows } = await q(`select slug, name from public.issues order by rank`)
    expect(rows).toEqual(ISSUES.map(({ slug, name }) => ({ slug, name })))
  })

  it('has no combined total column on money tables', async () => {
    const { rows } = await q(`
      select table_name, column_name from information_schema.columns
      where table_schema = 'public' and column_name ~ 'total'
        and (table_name in ('contributions', 'conduit_earmarks', 'outside_spending') or table_name like 'recipient_%')`)
    expect(rows).toEqual([])
  })

  it('requires an archived copy before a tag is confirmed', async () => {
    await expect(q(`update public.tags set verification_status = 'confirmed' where id = '60000000-0000-4000-8000-000000000002'`))
      .rejects.toThrow(/check constraint/)
  })
})

// No one signs in. A signed-in user, if there ever is one, reaches what a reader does.
describe.each<Role>(['anon', 'authenticated'])('readers (%s)', (role) => {
  it('can read public data', async () => {
    const { rows } = await as(role, () => q(`select slug from public.people`))
    expect(rows).toEqual([{ slug: 'jane-doe' }])
  })

  it('cannot write', async () => {
    await expect(as(role, () => q(`insert into public.people (slug, full_name, last_name) values ('x', 'X', 'X')`)))
      .rejects.toThrow(/permission denied/)
  })

  it('see confirmed tags only', async () => {
    const { rows } = await as(role, () => q(`select id from public.tags`))
    expect(rows).toEqual([{ id: '60000000-0000-4000-8000-000000000001' }])
  })

  it('cannot read donor aliases', async () => {
    await expect(as(role, () => q(`select * from public.donor_aliases`))).rejects.toThrow(/permission denied/)
  })

  it('see finished ingest runs without error text', async () => {
    const { rows } = await as(role, () => q(`select source, data_as_of from public.ingest_runs`))
    expect(rows).toHaveLength(1)
    await expect(as(role, () => q(`select error from public.ingest_runs`))).rejects.toThrow(/permission denied/)
  })
})
