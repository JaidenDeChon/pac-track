import type pg from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { load, prepare } from '../../ingest/jobs/donor-resolution.ts'
import { withRun } from '../../ingest/lib/db.ts'
import { createTestDb } from './harness'

// Made-up donors. Jane Doe is filed under two ZIP codes in Tempe (two records,
// merged by the rules); "Doe, J" at Acme stays apart; Jane B. Doe would match
// the first record but conflicts with Jane M. Doe; John Roe and John Roe Jr.
// may be father and son, so they stay apart.
const P1 = '30000000-0000-4000-8000-000000000001'
const P2 = '30000000-0000-4000-8000-000000000002'
const D = (n: number) => `70000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const AS_OF = '2026-12-14'

let db: pg.Client
let drop: () => Promise<void>

const run = () => withRun(db, 'donor-resolution', { prepare, load })

const matches = async () => (await db.query(`
  select donor_a, donor_b, status, confidence::float as confidence, method
  from public.donor_matches order by donor_a, donor_b`)).rows
const canonical = async () => (await db.query(`select donor_id, canonical_id from public.donor_canonical order by donor_id`)).rows

beforeAll(async () => {
  ;({ db, drop } = await createTestDb())
  await db.query(`
    insert into public.people (id, slug, full_name, last_name) values
      ($1, 'nora-field', 'Nora Field', 'Field'), ($2, 'ann-hall', 'Ann Hall', 'Hall')`, [P1, P2])
  // created_at decides each group's canonical record: the oldest.
  await db.query(`
    insert into public.donors (id, slug, kind, name, employer, occupation, city, state, source_key, created_at) values
      ('${D(1)}', 'jane-doe', 'individual', 'DOE, JANE', 'ACME CORP', 'ENGINEER', 'TEMPE', 'az', 'fec-indiv:1', '2026-12-01'),
      ('${D(2)}', 'jane-doe-az', 'individual', 'DOE, JANE M.', 'Acme', 'ENGINEER', 'Tempe', 'az', 'fec-indiv:2', '2026-12-02'),
      ('${D(3)}', 'j-doe', 'individual', 'DOE, J', 'ACME INC', null, 'TEMPE', 'az', 'fec-indiv:3', '2026-12-03'),
      ('${D(4)}', 'jane-b-doe', 'individual', 'DOE, JANE B', 'ACME', 'ENGINEER', 'TEMPE', 'az', 'fec-indiv:4', '2026-12-04'),
      ('${D(5)}', 'john-roe-jr', 'individual', 'ROE, JOHN JR', 'GLOBEX', null, 'MESA', 'az', 'fec-indiv:5', '2026-12-05'),
      ('${D(6)}', 'john-roe', 'individual', 'ROE, JOHN', 'GLOBEX', null, 'MESA', 'az', 'fec-indiv:6', '2026-12-06'),
      ('${D(7)}', 'jane-doe-ca', 'individual', 'DOE, JANE', 'ACME', 'ENGINEER', 'TEMPE', 'ca', 'fec-indiv:7', '2026-12-07')`)
  await db.query(`
    insert into public.recipient_donor_totals (person_id, donor_id, cycle, direct, direct_count, earmarked, earmarked_count,
      first_on, last_on, as_of, source_filing_id) values
      ($1, '${D(1)}', 2026, 1500, 2, 0, 0, '2025-03-01', '2025-06-01', $3, '1849570'),
      ($1, '${D(2)}', 2026, 0, 0, 1200, 3, '2025-02-01', '2025-09-01', $3, '1912345'),
      ($2, '${D(2)}', 2026, 2000, 1, 0, 0, '2025-04-01', '2025-04-01', $3, '1850000'),
      ($1, '${D(3)}', 2026, 1000, 1, 0, 0, '2025-05-01', '2025-05-01', $3, '1849999')`, [P1, P2, AS_OF])
  await run()
})

afterAll(async () => {
  await drop()
})

describe('donor resolution job', () => {
  it('merges strong pairs and stores nothing for weaker ones, conflicts and other states', async () => {
    expect(await matches()).toEqual([
      { donor_a: D(1), donor_b: D(2), status: 'active', confidence: 0.99, method: 'rule' }
    ])
    expect(await canonical()).toEqual([{ donor_id: D(2), canonical_id: D(1) }])
    const { rows: [run] } = await db.query(`select status, data_as_of::text from public.ingest_runs where source = 'donor-resolution'`)
    expect(run).toEqual({ status: 'succeeded', data_as_of: AS_OF })
  })

  it('combines merged records per recipient without adding kinds of money together', async () => {
    const { rows } = await db.query(`
      select person_id, donor_id, direct::float, direct_count, earmarked::float, earmarked_count, jfc::float,
        first_on::text, last_on::text, as_of::text, source_filing_id, records
      from public.recipient_donor_entity_totals order by person_id, donor_id`)
    expect(rows).toEqual([
      { person_id: P1, donor_id: D(1), direct: 1500, direct_count: 2, earmarked: 1200, earmarked_count: 3, jfc: 0,
        first_on: '2025-02-01', last_on: '2025-09-01', as_of: AS_OF, source_filing_id: '1912345', records: 2 },
      { person_id: P1, donor_id: D(3), direct: 1000, direct_count: 1, earmarked: 0, earmarked_count: 0, jfc: 0,
        first_on: '2025-05-01', last_on: '2025-05-01', as_of: AS_OF, source_filing_id: '1849999', records: 1 },
      { person_id: P2, donor_id: D(1), direct: 2000, direct_count: 1, earmarked: 0, earmarked_count: 0, jfc: 0,
        first_on: '2025-04-01', last_on: '2025-04-01', as_of: AS_OF, source_filing_id: '1850000', records: 1 }
    ])
    const { rows: entities } = await db.query(`select entity_id from public.donor_entities where donor_id = $1`, [D(2)])
    expect(entities[0].entity_id).toBe(D(1))
  })

  it('is stable when run again', async () => {
    const before = await matches()
    await run()
    expect(await matches()).toEqual(before)
  })

  it('undoes a merge the rules no longer support, and makes the one it held back', async () => {
    await db.query(`update public.donors set name = 'DOE, MARY' where id = $1`, [D(2)])
    await run()
    expect((await matches()).map(m => [m.donor_b, m.status])).toEqual([[D(2), 'reverted'], [D(4), 'active']])
    expect(await canonical()).toEqual([{ donor_id: D(4), canonical_id: D(1) }])
  })

  it('removes a record\'s matches when the record is removed below the threshold', async () => {
    await db.query(`delete from public.donors where id = $1`, [D(4)])
    expect((await matches()).map(m => m.donor_b)).toEqual([D(2)])
    expect(await canonical()).toEqual([])
  })
})
