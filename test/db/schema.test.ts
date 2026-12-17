import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import pg from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { ISSUES } from '../../app/utils/issues'

// Applies the Supabase migrations to a fresh database on plain Postgres and checks
// the access rules. TEST_DATABASE_URL must point at a server where the user can
// create databases, e.g. postgres://postgres@localhost:5432/postgres.
const url = process.env.TEST_DATABASE_URL
if (!url) throw new Error('Set TEST_DATABASE_URL to run database tests')

const root = join(import.meta.dirname, '../..')
const dbName = `pt_test_${process.pid}`
const ADMIN = '00000000-0000-4000-8000-000000000001'
const USER = '00000000-0000-4000-8000-000000000002'

let server: pg.Client
let db: pg.Client

type Role = 'anon' | 'authenticated'

/** Runs `fn` as a Supabase role inside a transaction that is rolled back. */
async function as<T>(role: Role, sub: string | null, fn: () => Promise<T>): Promise<T> {
  await db.query('begin')
  try {
    await db.query(`set local role ${role}`)
    if (sub) await db.query(`select set_config('request.jwt.claim.sub', $1, true)`, [sub])
    return await fn()
  } finally {
    await db.query('rollback')
  }
}

const q = (sql: string, params?: unknown[]) => db.query(sql, params)

beforeAll(async () => {
  server = new pg.Client({ connectionString: url })
  await server.connect()
  await server.query(`drop database if exists ${dbName}`)
  await server.query(`create database ${dbName}`)

  const dbUrl = new URL(url)
  dbUrl.pathname = `/${dbName}`
  db = new pg.Client({ connectionString: dbUrl.toString() })
  await db.connect()

  await q(readFileSync(join(root, 'test/db/supabase-stub.sql'), 'utf8'))
  const dir = join(root, 'supabase/migrations')
  for (const file of readdirSync(dir).filter(f => f.endsWith('.sql')).sort()) {
    await q(readFileSync(join(dir, file), 'utf8'))
  }

  // Fixtures, written as the owner (like ingest with the service role).
  await q(`insert into auth.users (id) values ($1), ($2)`, [ADMIN, USER])
  await q(`insert into public.admins (user_id, display_name, role) values ($1, 'Maintainer', 'maintainer')`, [ADMIN])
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
    insert into public.tags (id, issue_slug, holder_committee_id, stance, bill_id, evidence_source_id, evidence_snapshot_id, review_status) values
      ('60000000-0000-4000-8000-000000000001', 'housing', '40000000-0000-4000-8000-000000000001', 'supports',
       '50000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'approved'),
      ('60000000-0000-4000-8000-000000000002', 'housing', '40000000-0000-4000-8000-000000000001', 'opposes',
       '50000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', null, 'pending');
    insert into public.review_events (tag_id, event, actor_kind) values
      ('60000000-0000-4000-8000-000000000001', 'proposed', 'public'),
      ('60000000-0000-4000-8000-000000000002', 'proposed', 'public');
    insert into public.suggestions (kind, message, contact_email) values ('error', 'Wrong district', 'reader@example.org');
    insert into public.ingest_runs (source, status, finished_at, data_as_of, error) values
      ('fec_bulk', 'succeeded', now(), '2026-10-15', null),
      ('fec_bulk', 'failed', now(), null, 'connection reset');
  `)
})

afterAll(async () => {
  await db?.end()
  await server?.query(`drop database if exists ${dbName}`)
  await server?.end()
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

  it('requires an archived copy before a tag is approved', async () => {
    await expect(q(`update public.tags set review_status = 'approved' where id = '60000000-0000-4000-8000-000000000002'`))
      .rejects.toThrow(/check constraint/)
  })

  it('accepts stated reasons only from primary sources', async () => {
    const insert = (source: string) => q(`
      insert into public.stated_reasons (person_id, bill_id, quote, source_id)
      values ('30000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', 'Quote.', $1)`, [source])
    await expect(insert('10000000-0000-4000-8000-000000000002')).rejects.toThrow(/primary source/)
    await expect(insert('10000000-0000-4000-8000-000000000003')).resolves.toBeDefined()
  })
})

describe('readers (anon)', () => {
  it('can read public data', async () => {
    const { rows } = await as('anon', null, () => q(`select slug from public.people`))
    expect(rows).toEqual([{ slug: 'jane-doe' }])
  })

  it('cannot write', async () => {
    await expect(as('anon', null, () => q(`insert into public.people (slug, full_name, last_name) values ('x', 'X', 'X')`)))
      .rejects.toThrow(/permission denied/)
  })

  it('sees approved tags only, with their history', async () => {
    const tags = await as('anon', null, () => q(`select id from public.tags`))
    expect(tags.rows).toEqual([{ id: '60000000-0000-4000-8000-000000000001' }])
    const events = await as('anon', null, () => q(`select tag_id from public.review_events`))
    expect(events.rows).toEqual([{ tag_id: '60000000-0000-4000-8000-000000000001' }])
  })

  it('cannot read suggestions, donor aliases or admins', async () => {
    for (const table of ['suggestions', 'donor_aliases', 'admins']) {
      await expect(as('anon', null, () => q(`select * from public.${table}`))).rejects.toThrow(/permission denied/)
    }
  })

  it('sees finished ingest runs without error text', async () => {
    const { rows } = await as('anon', null, () => q(`select source, data_as_of from public.ingest_runs`))
    expect(rows).toHaveLength(1)
    await expect(as('anon', null, () => q(`select error from public.ingest_runs`))).rejects.toThrow(/permission denied/)
  })
})

describe('signed-in users', () => {
  it('cannot write unless they are admins', async () => {
    await expect(as('authenticated', USER, () => q(`update public.people set nickname = 'J' returning id`)))
      .resolves.toMatchObject({ rowCount: 0 })
    await expect(as('authenticated', USER, () => q(`insert into public.issues (slug, name, rank) values ('x', 'X', 99)`)))
      .rejects.toThrow(/permission denied/)
    await expect(as('authenticated', USER, () => q(`
      insert into public.tags (issue_slug, holder_committee_id, stance, policy, evidence_source_id)
      values ('housing', '40000000-0000-4000-8000-000000000001', 'supports', 'Example', '10000000-0000-4000-8000-000000000001')`)))
      .rejects.toThrow(/row-level security/)
  })

  it('see only approved tags and no suggestions', async () => {
    const tags = await as('authenticated', USER, () => q(`select id from public.tags`))
    expect(tags.rows).toHaveLength(1)
    const suggestions = await as('authenticated', USER, () => q(`select id from public.suggestions`))
    expect(suggestions.rows).toHaveLength(0)
  })
})

describe('admins', () => {
  it('see pending tags and suggestions', async () => {
    const tags = await as('authenticated', ADMIN, () => q(`select id from public.tags`))
    expect(tags.rows).toHaveLength(2)
    const suggestions = await as('authenticated', ADMIN, () => q(`select contact_email from public.suggestions`))
    expect(suggestions.rows).toEqual([{ contact_email: 'reader@example.org' }])
  })

  it('can propose tags and log reviews under their own name', async () => {
    await as('authenticated', ADMIN, async () => {
      const { rows } = await q(`
        insert into public.tags (issue_slug, holder_committee_id, stance, policy, evidence_source_id)
        values ('housing', '40000000-0000-4000-8000-000000000001', 'supports', 'Example', '10000000-0000-4000-8000-000000000001')
        returning id`)
      await q(`insert into public.review_events (tag_id, event, actor_kind, actor_admin_id, actor_name)
        values ($1, 'proposed', 'admin', $2, 'Maintainer')`, [rows[0].id, ADMIN])
      await expect(q(`insert into public.review_events (tag_id, event, actor_kind, actor_admin_id, actor_name)
        values ($1, 'approved', 'admin', $2, 'Someone else')`, [rows[0].id, USER])).rejects.toThrow(/row-level security/)
    })
  })

  it('cannot edit history, delete tags or write money rows', async () => {
    await expect(as('authenticated', ADMIN, () => q(`update public.review_events set notes = 'x'`))).rejects.toThrow(/permission denied/)
    await expect(as('authenticated', ADMIN, () => q(`delete from public.tags`))).rejects.toThrow(/permission denied/)
    await expect(as('authenticated', ADMIN, () => q(`delete from public.contributions`))).rejects.toThrow(/permission denied/)
  })
})
