import type pg from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestDb } from './harness'

let db: pg.Client
let drop: () => Promise<void>

async function asAnon(sql: string): Promise<pg.QueryResult> {
  await db.query('begin')
  try {
    await db.query('set local role anon')
    return await db.query(sql)
  } finally {
    await db.query('rollback')
  }
}

beforeAll(async () => {
  ;({ db, drop } = await createTestDb())
  await db.query(`
    insert into public.donors (id, slug, kind, name) values
      ('30000000-0000-4000-8000-000000000001', 'pat-doe', 'individual', 'DOE, PAT'),
      ('30000000-0000-4000-8000-000000000002', 'patricia-doe', 'individual', 'DOE, PATRICIA');
    insert into public.donor_matches (donor_a, donor_b, confidence, method, status, evidence) values
      ('30000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002', 0.95, 'rule', 'active', '{"city": "PHOENIX"}');
  `)
})
afterAll(async () => {
  await drop?.()
})

describe('what visitors can reach with the public key', () => {
  it('leaves nothing they can change, on databases that grant new tables to everyone', async () => {
    const { rows } = await db.query(`
      select c.relname, r.role, p.privilege from pg_class c
      cross join unnest(array['anon', 'authenticated']) as r (role)
      cross join unnest(array['insert', 'update', 'delete', 'truncate']) as p (privilege)
      where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm')
        and (has_table_privilege(r.role, c.oid, p.privilege)
          or (p.privilege in ('insert', 'update') and has_any_column_privilege(r.role, c.oid, p.privilege)))`)
    expect(rows).toEqual([])
  })

  it('reads the same tables and columns whether or not they are signed in', async () => {
    const { rows } = await db.query(`
      select c.relname, a.attname from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
      where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm')
        and has_column_privilege('anon', c.oid, a.attnum, 'select') <> has_column_privilege('authenticated', c.oid, a.attnum, 'select')`)
    expect(rows).toEqual([])
  })

  it('shows that two records are one donor, not the evidence', async () => {
    expect((await asAnon('select confidence::float, status from public.donor_matches')).rows).toEqual([{ confidence: 0.95, status: 'active' }])
    await expect(asAnon('select evidence from public.donor_matches')).rejects.toThrow(/permission denied/)
  })

  it('still reads everything the site shows', async () => {
    for (const table of ['link_doubts', 'donor_canonical', 'donor_entities', 'recipient_donor_entity_totals', 'zcta_districts', 'district_plan_changes', 'ingest_freshness',
      'races', 'race_results', 'candidacies', 'people', 'fec_candidate_summaries', 'recipient_cycle_totals', 'terms', 'person_vote_stats', 'bills']) {
      await expect(asAnon(`select * from public.${table}`), table).resolves.toBeDefined()
    }
  })

  it('starts a new table closed', async () => {
    await db.query('create table public.brand_new (id integer)')
    await expect(asAnon('select * from public.brand_new')).rejects.toThrow(/permission denied/)
    await db.query('drop table public.brand_new')
  })
})
