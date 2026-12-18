import type pg from 'pg'
import { parse } from 'yaml'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { loadCommittees, toCommittees } from '../../ingest/jobs/fec-committees.ts'
import {
  loadOutsideSpending, mergeRegular, rollUpOutsideSpending, toExpenditures, toRegularExpenditures, type Skipped
} from '../../ingest/jobs/fec-outside-spending.ts'
import { loadPeople, toPeople } from '../../ingest/jobs/legislators.ts'
import { withRun } from '../../ingest/lib/db.ts'
import { CM, LEGISLATORS_CURRENT, LEGISLATORS_HISTORICAL } from '../ingest/fixtures'
import { IE_CSV, SCHEDULE_E_ROWS } from '../ingest/fec-outside-spending.fixtures'
import { createTestDb } from './harness'

let db: pg.Client
let drop: () => Promise<void>
let skipped: Skipped

const count = async (table: string) => Number((await db.query(`select count(*) from public.${table}`)).rows[0].count)

/** Notices plus regular-report rows; notices dated `asOf`, regular rows `regularAsOf`. */
async function ingestWithRegular(asOf: string, regularAsOf: string) {
  skipped = {}
  return withRun(db, 'fec-outside-spending', async (d) => {
    const { records } = mergeRegular(toExpenditures(IE_CSV, skipped), toRegularExpenditures(SCHEDULE_E_ROWS, skipped), skipped)
    const loaded = await loadOutsideSpending(d, 2026, records, asOf, skipped, regularAsOf)
    return { rows: loaded + await rollUpOutsideSpending(d, 2026, regularAsOf), asOf: regularAsOf }
  })
}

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

describe('fec-outside-spending ingest with regular reports', () => {
  beforeAll(async () => {
    await ingestWithRegular('2026-12-17', '2026-12-18')
  })

  it('stores each expenditure once, as the regular-report row when one exists', async () => {
    const { rows } = await db.query(`
      select o.source_txn_id, p.slug, o.stance, o.amount::text, o.filing_id, o.report_kind, o.image_number, o.as_of::text
      from public.outside_spending o join public.people p on p.id = o.candidate_person_id
      order by o.source_txn_id`)
    expect(rows).toEqual([
      { source_txn_id: '2001:REG.5', slug: 'maria-cantwell', stance: 'supports', amount: '2500.50', filing_id: '2001', report_kind: 'regular', image_number: '20261023', as_of: '2026-12-18' },
      { source_txn_id: '2001:REG.6', slug: 'maria-cantwell', stance: 'supports', amount: '2500.50', filing_id: '2001', report_kind: 'regular', image_number: '20261024', as_of: '2026-12-18' },
      { source_txn_id: '2001:REG.7', slug: 'john-smith', stance: 'opposes', amount: '75.00', filing_id: '2001', report_kind: 'regular', image_number: '20261025', as_of: '2026-12-18' },
      { source_txn_id: '2001:SE.1', slug: 'maria-cantwell', stance: 'supports', amount: '1200.00', filing_id: '2001', report_kind: 'regular', image_number: '20261021', as_of: '2026-12-18' },
      { source_txn_id: '2001:SE.2', slug: 'john-smith', stance: 'opposes', amount: '550.00', filing_id: '2001', report_kind: 'regular', image_number: '20261022', as_of: '2026-12-18' },
      { source_txn_id: '2002:sub6', slug: 'john-smith', stance: 'supports', amount: '300.00', filing_id: '2002', report_kind: 'regular', image_number: '20261026', as_of: '2026-12-18' },
      { source_txn_id: '2002:sub7', slug: 'john-smith', stance: 'supports', amount: '400.00', filing_id: '2002', report_kind: 'regular', image_number: '20261027', as_of: '2026-12-18' },
      { source_txn_id: '2004:AM.1', slug: 'maria-cantwell', stance: 'supports', amount: '999.00', filing_id: '2004', report_kind: 'regular', image_number: '20261029', as_of: '2026-12-18' }
    ])
    expect(skipped).toMatchObject({ 'spender not in committees': 1, 'unknown candidate': 1 })
  })

  it('keeps notices without a regular copy, with their own date', async () => {
    await withRun(db, 'fec-outside-spending', async (d) => {
      const notices = toExpenditures(IE_CSV)
      const { records } = mergeRegular(notices, toRegularExpenditures(SCHEDULE_E_ROWS.filter(r => r.file_number !== 2001)))
      return { rows: await loadOutsideSpending(d, 2026, records, '2026-12-17', {}, '2026-12-18'), asOf: '2026-12-18' }
    })
    const { rows } = await db.query(`
      select source_txn_id, report_kind, as_of::text from public.outside_spending order by source_txn_id`)
    expect(rows).toEqual([
      { source_txn_id: '1002:SE.2', report_kind: 'notice', as_of: '2026-12-17' },
      { source_txn_id: '1003:SE.1', report_kind: 'notice', as_of: '2026-12-17' },
      { source_txn_id: '1003:SE.3', report_kind: 'notice', as_of: '2026-12-17' },
      { source_txn_id: '2002:sub6', report_kind: 'regular', as_of: '2026-12-18' },
      { source_txn_id: '2002:sub7', report_kind: 'regular', as_of: '2026-12-18' },
      { source_txn_id: '2004:AM.1', report_kind: 'regular', as_of: '2026-12-18' }
    ])
    await ingestWithRegular('2026-12-17', '2026-12-18')
  })

  it('rolls up with supports and opposes apart, citing the latest filing', async () => {
    const { rows } = await db.query(`
      select p.slug, c.fec_id, t.supports::text, t.supports_count, t.opposes::text, t.opposes_count, t.as_of::text, t.source_filing_id
      from public.recipient_spender_totals t
      join public.people p on p.id = t.person_id join public.committees c on c.id = t.committee_id
      order by p.slug, c.fec_id`)
    expect(rows).toEqual([
      { slug: 'john-smith', fec_id: 'C00000059', supports: '0.00', supports_count: 0, opposes: '625.00', opposes_count: 2, as_of: '2026-12-18', source_filing_id: '2001' },
      { slug: 'john-smith', fec_id: 'C00000060', supports: '700.00', supports_count: 2, opposes: '0.00', opposes_count: 0, as_of: '2026-12-18', source_filing_id: '2002' },
      { slug: 'maria-cantwell', fec_id: 'C00000059', supports: '7200.00', supports_count: 4, opposes: '0.00', opposes_count: 0, as_of: '2026-12-18', source_filing_id: '2004' }
    ])
    const totals = await db.query(`
      select p.slug, t.outside_support::text, t.outside_oppose::text, t.outside_filing_id, t.direct_pac::text, t.direct_filing_id
      from public.recipient_cycle_totals t join public.people p on p.id = t.person_id
      where t.cycle = 2026 and t.jurisdiction = 'us' order by p.slug`)
    expect(totals.rows).toEqual([
      { slug: 'john-smith', outside_support: '700.00', outside_oppose: '625.00', outside_filing_id: '2002', direct_pac: '0.00', direct_filing_id: null },
      { slug: 'maria-cantwell', outside_support: '7200.00', outside_oppose: '0.00', outside_filing_id: '2004', direct_pac: '5000.00', direct_filing_id: 'D1' },
      { slug: 'recent-former', outside_support: '0.00', outside_oppose: '0.00', outside_filing_id: null, direct_pac: '0.00', direct_filing_id: null }
    ])
  })

  it('is idempotent', async () => {
    const before = await db.query(`select * from public.outside_spending order by source_txn_id`)
    await ingestWithRegular('2026-12-17', '2026-12-18')
    const after = await db.query(`select * from public.outside_spending order by source_txn_id`)
    expect(after.rows.map(({ id: _, ...r }) => r)).toEqual(before.rows.map(({ id: _, ...r }) => r))
  })

  it('rejects an unknown report kind', async () => {
    await expect(db.query(`update public.outside_spending set report_kind = 'other' where source_txn_id = '2001:SE.1'`))
      .rejects.toThrow(/check constraint/)
  })
})
