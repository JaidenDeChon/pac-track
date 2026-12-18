import type pg from 'pg'
import { parse } from 'yaml'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { loadCommittees, toCommittees } from '../../ingest/jobs/fec-committees.ts'
import {
  loadOutsideSpending, rollUpOutsideSpending, toExpenditures, type Skipped
} from '../../ingest/jobs/fec-outside-spending.ts'
import { loadPeople, toPeople } from '../../ingest/jobs/legislators.ts'
import { withRun } from '../../ingest/lib/db.ts'
import { CM, LEGISLATORS_CURRENT, LEGISLATORS_HISTORICAL } from '../ingest/fixtures'
import { IE_CSV } from '../ingest/fec-outside-spending.fixtures'
import { createTestDb } from './harness'

let db: pg.Client
let drop: () => Promise<void>
let skipped: Skipped

const count = async (table: string) => Number((await db.query(`select count(*) from public.${table}`)).rows[0].count)

async function ingest(asOf: string) {
  skipped = {}
  return withRun(db, 'fec-outside-spending', async (d) => {
    const loaded = await loadOutsideSpending(d, 2026, toExpenditures(IE_CSV, skipped), asOf, skipped)
    return { rows: loaded + await rollUpOutsideSpending(d, 2026, asOf), asOf }
  })
}

beforeAll(async () => {
  ;({ db, drop } = await createTestDb())
  await withRun(db, 'legislators', async d => ({
    rows: await loadPeople(d, toPeople(parse(LEGISLATORS_CURRENT), parse(LEGISLATORS_HISTORICAL))), asOf: '2026-12-16'
  }))
  await withRun(db, 'fec-committees', async d => ({ rows: await loadCommittees(d, toCommittees(CM, '2026-12-16')), asOf: '2026-12-16' }))
  // Another job's direct totals for Cantwell, and stale outside totals for a former member.
  await db.query(`
    insert into public.recipient_cycle_totals (person_id, cycle, direct_pac, direct_pac_count, direct_as_of, direct_filing_id,
      outside_support, outside_support_count, outside_as_of, outside_filing_id)
    select p.id, 2026, v.direct_pac, v.direct_count, v.direct_as_of::date, v.direct_filing, v.outside, v.outside_count, v.outside_as_of::date, v.outside_filing
    from (values ('maria-cantwell', 5000, 2, '2026-12-01', 'D1', 0, 0, null, null), ('recent-former', 0, 0, null, null, 999, 1, '2026-11-01', '900'))
      as v(slug, direct_pac, direct_count, direct_as_of, direct_filing, outside, outside_count, outside_as_of, outside_filing)
    join public.people p on p.slug = v.slug`)
  await ingest('2026-12-17')
})

afterAll(async () => {
  await drop?.()
})

describe('fec-outside-spending ingest', () => {
  it('loads each expenditure once, for known spenders and candidates', async () => {
    const { rows } = await db.query(`
      select o.source_txn_id, c.fec_id, p.slug, o.stance, o.amount::text, o.filing_id, o.as_of::text,
        o.spent_on::text, o.disseminated_on::text
      from public.outside_spending o
      join public.committees c on c.id = o.spender_committee_id join public.people p on p.id = o.candidate_person_id
      order by o.source_txn_id`)
    expect(rows).toEqual([
      { source_txn_id: '1002:SE.2', fec_id: 'C00000059', slug: 'john-smith', stance: 'opposes', amount: '500.00', filing_id: '1002', as_of: '2026-12-17', spent_on: null, disseminated_on: '2026-09-30' },
      { source_txn_id: '1003:SE.1', fec_id: 'C00000059', slug: 'maria-cantwell', stance: 'supports', amount: '1200.00', filing_id: '1003', as_of: '2026-12-17', spent_on: null, disseminated_on: '2026-09-30' },
      { source_txn_id: '1003:SE.3', fec_id: 'C00000059', slug: 'maria-cantwell', stance: 'supports', amount: '2500.50', filing_id: '1003', as_of: '2026-12-17', spent_on: '2026-10-02', disseminated_on: '2026-10-04' },
      { source_txn_id: '1004:F57.000001', fec_id: 'C00000060', slug: 'john-smith', stance: 'supports', amount: '300.00', filing_id: '1004', as_of: '2026-12-17', spent_on: null, disseminated_on: null },
      { source_txn_id: '1005:F57.000001', fec_id: 'C00000060', slug: 'john-smith', stance: 'supports', amount: '400.00', filing_id: '1005', as_of: '2026-12-17', spent_on: null, disseminated_on: null }
    ])
    expect(skipped).toMatchObject({ 'spender not in committees': 1, 'unknown candidate': 1 })
    expect(await count('committees')).toBe(4)
  })

  it('rolls up per spender with supports and opposes apart', async () => {
    const { rows } = await db.query(`
      select p.slug, c.fec_id, t.supports::text, t.supports_count, t.opposes::text, t.opposes_count, t.as_of::text, t.source_filing_id
      from public.recipient_spender_totals t
      join public.people p on p.id = t.person_id join public.committees c on c.id = t.committee_id
      order by p.slug, c.fec_id`)
    expect(rows).toEqual([
      { slug: 'john-smith', fec_id: 'C00000059', supports: '0.00', supports_count: 0, opposes: '500.00', opposes_count: 1, as_of: '2026-12-17', source_filing_id: '1002' },
      { slug: 'john-smith', fec_id: 'C00000060', supports: '700.00', supports_count: 2, opposes: '0.00', opposes_count: 0, as_of: '2026-12-17', source_filing_id: '1005' },
      { slug: 'maria-cantwell', fec_id: 'C00000059', supports: '3700.50', supports_count: 2, opposes: '0.00', opposes_count: 0, as_of: '2026-12-17', source_filing_id: '1003' }
    ])
  })

  it('writes only the outside columns of the cycle totals', async () => {
    const { rows } = await db.query(`
      select p.slug, t.outside_support::text, t.outside_support_count, t.outside_oppose::text, t.outside_oppose_count,
        t.outside_as_of::text, t.outside_filing_id, t.direct_pac::text, t.direct_as_of::text, t.direct_filing_id
      from public.recipient_cycle_totals t join public.people p on p.id = t.person_id
      where t.cycle = 2026 order by p.slug`)
    expect(rows).toEqual([
      { slug: 'john-smith', outside_support: '700.00', outside_support_count: 2, outside_oppose: '500.00', outside_oppose_count: 1, outside_as_of: '2026-12-17', outside_filing_id: '1005', direct_pac: '0.00', direct_as_of: null, direct_filing_id: null },
      { slug: 'maria-cantwell', outside_support: '3700.50', outside_support_count: 2, outside_oppose: '0.00', outside_oppose_count: 0, outside_as_of: '2026-12-17', outside_filing_id: '1003', direct_pac: '5000.00', direct_as_of: '2026-12-01', direct_filing_id: 'D1' },
      { slug: 'recent-former', outside_support: '0.00', outside_support_count: 0, outside_oppose: '0.00', outside_oppose_count: 0, outside_as_of: '2026-12-17', outside_filing_id: null, direct_pac: '0.00', direct_as_of: null, direct_filing_id: null }
    ])
  })

  it('is idempotent', async () => {
    const before = await db.query(`select * from public.recipient_spender_totals order by person_id, committee_id`)
    await ingest('2026-12-17')
    expect(await count('outside_spending')).toBe(5)
    expect(await count('recipient_spender_totals')).toBe(3)
    expect(await count('recipient_cycle_totals')).toBe(3)
    expect((await db.query(`select * from public.recipient_spender_totals order by person_id, committee_id`)).rows).toEqual(before.rows)
  })

  it('refuses to replace a cycle when most spenders are missing, keeping the old rows', async () => {
    const records = toExpenditures(IE_CSV).map(r => ({ ...r, spender_fec_id: 'C00999999' }))
    await expect(withRun(db, 'fec-outside-spending', async d => ({
      rows: await loadOutsideSpending(d, 2026, records, '2026-12-18'), asOf: '2026-12-18'
    }))).rejects.toThrow(/missing from public.committees/)
    expect(await count('outside_spending')).toBe(5)
  })
})
