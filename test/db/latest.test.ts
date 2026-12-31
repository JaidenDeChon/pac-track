import type pg from 'pg'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { LatestResult } from '../../shared/types/latest'
import type { TableRead } from '../../server/utils/tables'
import { createTestDb } from './harness'

// The home page of a reader with a saved ZIP code: made-up officials for one district, with more activity
// than the page shows. Runs server/utils/latest.ts against a real database with the public key's access.

let db: pg.Client
let drop: () => Promise<void>
let result: LatestResult

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const SENATOR = id(1)
const REP = id(2)
const PAC = id(10)

async function asAnon<T>(work: () => Promise<T>): Promise<T> {
  await db.query('begin')
  try {
    await db.query('set local role anon')
    return await work()
  } finally {
    await db.query('rollback')
  }
}

beforeAll(async () => {
  ;({ db, drop } = await createTestDb())
  await db.query(`
    insert into public.people (id, slug, full_name, last_name) values ('${SENATOR}', 'sam-senator', 'Sam Senator', 'Senator'), ('${REP}', 'ray-rep', 'Ray Rep', 'Rep');
    insert into public.terms (person_id, jurisdiction, chamber, state, district, party, start_date, end_date) values
      ('${SENATOR}', 'us', 'upper', 'az', null, 'DEM', '2023-01-03', '2099-01-03'),
      ('${REP}', 'us', 'lower', 'az', '07', 'REP', '2023-01-03', '2099-01-03');
    insert into public.bills (id, jurisdiction, session, bill_type, number, slug, title, short_title, source_url, as_of) values
      ('${id(20)}', 'us', '119', 'hr', 2, 'hr-2', 'A bill with a long title', 'Short Act', 'https://www.congress.gov/x', '2026-12-01');
    insert into public.roll_calls (id, jurisdiction, chamber, session, roll_number, voted_on, question, result, bill_id, yea, nay, source_url, as_of)
      select ('00000000-0000-4000-8000-0000000003' || lpad(n::text, 2, '0'))::uuid, 'us', 'lower', '119-2', n, date '2026-10-01' + n / 2, 'On Passage', 'Passed',
        case when n = 5 then '${id(20)}'::uuid end, 218, 214, 'https://clerk.house.gov/' || n, '2026-12-01' from generate_series(1, 5) n;
    insert into public.votes (roll_call_id, person_id, position) select id, '${REP}', case when roll_number = 4 then 'not_voting' else 'yea' end from public.roll_calls;
    insert into public.committees (id, fec_id, slug, name, committee_type, as_of, source_filing_id) values
      ('${PAC}', 'C00000001', 'widget-pac', 'WIDGET PAC', 'Q', '2026-12-01', '1');
    insert into public.donors (id, slug, kind, name, committee_id) values ('${id(11)}', 'widget-pac', 'committee', 'WIDGET PAC', '${PAC}');
    insert into public.donors (id, slug, kind, name) values ('${id(12)}', 'jo-donor', 'individual', 'DONOR, JO');
    insert into public.contributions (cycle, recipient_committee_id, recipient_person_id, donor_id, amount, contributed_on, filing_id, source_txn_id, as_of)
      select 2026, '${PAC}', '${REP}', '${id(11)}', n * 1000, date '2026-10-01' + n, 'f' || n, 't' || n, '2026-12-01' from generate_series(1, 4) n;
    insert into public.contributions (cycle, recipient_committee_id, recipient_person_id, donor_id, amount, contributed_on, filing_id, source_txn_id, as_of) values
      (2026, '${PAC}', '${REP}', '${id(12)}', 3000, '2026-10-20', 'f9', 't9', '2026-12-01'),
      (2026, '${PAC}', '${REP}', '${id(11)}', 9000, '2096-10-01', 'f8', 't8', '2026-12-01');
    insert into public.outside_spending (cycle, spender_committee_id, candidate_person_id, stance, amount, spent_on, disseminated_on, filing_id, source_txn_id, as_of) values
      (2026, '${PAC}', '${REP}', 'opposes', 0.18, null, '2026-10-30', 'n1', 'o1', '2026-12-28'),
      (2026, '${PAC}', '${REP}', 'supports', 500, '2026-10-02', null, 'n2', 'o2', '2026-12-28'),
      (2026, '${PAC}', '${REP}', 'supports', 600, '2026-10-01', '2026-11-09', 'n3', 'o3', '2026-12-28'),
      (2026, '${PAC}', '${REP}', 'supports', 700, '2026-09-01', null, 'n4', 'o4', '2026-12-28'),
      (2026, '${PAC}', '${REP}', 'supports', 800, '2096-10-01', null, 'n5', 'o5', '2026-12-28');
    insert into public.ingest_runs (source, status, finished_at, data_as_of) values ('fec-contributions', 'succeeded', now(), '2026-12-20');
  `)

  // Nuxt imports these by name in server code.
  vi.stubGlobal('createError', (e: { statusMessage: string }) => new Error(e.statusMessage))
  vi.stubGlobal('rpc', async (_event: unknown, name: string, args: { p_seats: unknown }) => {
    const { rows } = await db.query(`select public.${name}($1::jsonb) as r`, [JSON.stringify(args.p_seats)])
    return rows[0].r
  })
  const { sqlQuery } = await import('../../server/utils/tables')
  vi.stubGlobal('readTable', async (_event: unknown, read: TableRead) => {
    const { text, values } = sqlQuery(read)
    return (await db.query(text, values)).rows.map(r => r.row)
  })
  const { latestForSeats } = await import('../../server/utils/latest')
  result = await asAnon(() => latestForSeats({} as never, [{ congress: 119, state: 'az', district: '07' }, { congress: 120, state: 'az', district: '07' }]))
})
afterAll(async () => {
  vi.unstubAllGlobals()
  await drop?.()
})

const official = (slug: string) => result.officials.find(o => o.slug === slug)!

describe('latestForSeats', () => {
  it('answers with the seat\'s senators and representative', () => {
    expect(result.districts).toEqual([{ state: 'az', district: '07' }])
    expect(result.officials.map(o => o.slug)).toEqual(['sam-senator', 'ray-rep'])
  })

  it('lists the newest votes first, a missed one included, with the bill\'s short title', () => {
    const { rows } = official('ray-rep').votes
    expect(rows?.map(v => [v.roll_number, v.position])).toEqual([[5, 'yea'], [4, 'not_voting'], [3, 'yea']])
    expect(rows?.[0]).toMatchObject({ bill: { bill_type: 'hr', number: 2, title: 'Short Act' }, voted_on: '2026-10-03', as_of: '2026-12-01' })
    expect(rows?.[1]?.bill).toBeNull()
  })

  it('lists contributions from committees only, each with its filing, no total, and no date still to come', () => {
    const { rows } = official('ray-rep').contributions
    expect(rows?.map(c => [c.amount, c.filing_id, c.from.slug])).toEqual([[4000, 'f4', 'widget-pac'], [3000, 'f3', 'widget-pac'], [2000, 'f2', 'widget-pac']])
    expect(JSON.stringify(result)).not.toMatch(/DONOR, JO|jo-donor|total/i)
  })

  it('keeps outside spending apart, newest first, by the date it went out when no other is filed', () => {
    expect(official('ray-rep').outside.rows?.map(o => [o.stance, o.amount, o.spent_on])).toEqual([
      ['opposes', 0.18, '2026-10-30'], ['supports', 500, '2026-10-02'], ['supports', 600, '2026-10-01']
    ])
  })

  it('gives an empty list its source\'s data date, or none when the source has not loaded', () => {
    expect(official('sam-senator').contributions).toEqual({ rows: [], as_of: '2026-12-20' })
    expect(official('sam-senator').votes).toEqual({ rows: [], as_of: null })
  })
})
