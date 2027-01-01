import type pg from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestDb } from './harness'

// Two made-up candidates, a PAC that gives to both and spends for and against them, a campaign
// committee that transfers to its own candidate and gives to the other, and a party committee,
// so the donor functions can be checked for: per-kind figures never added together, career sums
// within one kind, own-candidate transfers left out, the directory's filters and sorts, and
// access as the anon role.

let db: pg.Client
let drop: () => Promise<void>

const P1 = '00000000-0000-0000-0000-000000000001'
const P2 = '00000000-0000-0000-0000-000000000002'

/** Calls a function the way the app does: as anon, which public read must allow. */
async function call(sql: string, args: unknown[]) {
  await db.query('begin')
  try {
    await db.query('set local role anon')
    const { rows } = await db.query(sql, args)
    return rows[0].r
  } finally {
    await db.query('rollback')
  }
}
const profile = (slug: string, cycle: number | null) => call('select public.donor_profile($1, $2::smallint) as r', [slug, cycle])
const directory = (args: Record<string, unknown> = {}) => {
  const keys = Object.keys(args)
  const cast: Record<string, string> = { p_cycle: '::smallint', p_limit: '::integer', p_offset: '::integer' }
  return call(`select public.donor_directory(${keys.map((k, i) => `${k} => $${i + 1}${cast[k] ?? '::text'}`).join(', ')}) as r`, keys.map(k => args[k]))
}
const slugs = (rows: { slug: string }[]) => rows.map(r => r.slug)

beforeAll(async () => {
  ;({ db, drop } = await createTestDb())
  await db.query(`
    insert into public.people (id, slug, full_name, first_name, last_name) values
      ('${P1}', 'avery-lane', 'Avery Lane', 'Avery', 'Lane'),
      ('${P2}', 'blair-moss', 'Blair Moss', 'Blair', 'Moss');
    insert into public.terms (person_id, jurisdiction, chamber, state, district, party, start_date, end_date) values
      ('${P1}', 'us', 'lower', 'az', '01', 'DEM', '2025-01-03', '2027-01-03'),
      ('${P2}', 'us', 'upper', 'tx', null, 'REP', '2021-01-03', '2027-01-03');
    insert into public.committees (id, fec_id, slug, name, committee_type, designation, connected_org, state, as_of, source_filing_id) values
      ('00000000-0000-0000-0000-0000000000c1', 'C00000001', 'widget-pac', 'WIDGET WORKERS PAC', 'Q', 'B', 'WIDGET WORKERS UNION', 'dc', '2026-12-01', null),
      ('00000000-0000-0000-0000-0000000000c2', 'C00000002', 'lane-for-congress', 'LANE FOR CONGRESS', 'H', 'P', null, 'az', '2026-12-01', null),
      ('00000000-0000-0000-0000-0000000000c3', 'C00000003', 'state-party', 'STATE PARTY', 'Y', 'U', null, 'tx', '2026-12-01', null);
    insert into public.committee_candidates (committee_id, person_id, cycle, designation) values
      ('00000000-0000-0000-0000-0000000000c2', '${P1}', 2026, 'P');
    insert into public.donors (id, slug, kind, name, committee_id) values
      ('00000000-0000-0000-0000-0000000000d1', 'widget-pac', 'committee', 'WIDGET WORKERS PAC', '00000000-0000-0000-0000-0000000000c1'),
      ('00000000-0000-0000-0000-0000000000d2', 'lane-for-congress', 'committee', 'LANE FOR CONGRESS', '00000000-0000-0000-0000-0000000000c2'),
      ('00000000-0000-0000-0000-0000000000d3', 'state-party', 'committee', 'STATE PARTY', '00000000-0000-0000-0000-0000000000c3');
    insert into public.recipient_donor_totals (person_id, donor_id, cycle, jurisdiction, direct, direct_count, jfc, jfc_count, first_on, last_on, as_of, source_filing_id) values
      ('${P1}', '00000000-0000-0000-0000-0000000000d1', 2024, 'us', 5000, 1, 0, 0, '2024-03-01', '2024-03-01', '2024-12-31', '900'),
      ('${P1}', '00000000-0000-0000-0000-0000000000d1', 2026, 'us', 10000, 2, 1500, 1, '2025-04-01', '2026-06-01', '2026-12-13', '1200'),
      ('${P2}', '00000000-0000-0000-0000-0000000000d1', 2026, 'us', 2500, 1, 0, 0, '2026-02-10', '2026-02-10', '2026-12-13', '1199'),
      ('${P1}', '00000000-0000-0000-0000-0000000000d2', 2026, 'us', 900000, 3, 0, 0, '2025-05-01', '2026-01-01', '2026-12-13', '1210'),
      ('${P2}', '00000000-0000-0000-0000-0000000000d2', 2026, 'us', 2000, 1, 0, 0, '2026-03-01', '2026-03-01', '2026-12-13', '1211'),
      ('${P2}', '00000000-0000-0000-0000-0000000000d3', 2026, 'us', 5000, 1, 0, 0, '2026-03-05', '2026-03-05', '2026-12-13', '1220');
    insert into public.contributions (cycle, recipient_committee_id, recipient_person_id, donor_id, amount, contributed_on, filing_id, source_txn_id, as_of) values
      (2026, '00000000-0000-0000-0000-0000000000c2', '${P1}', '00000000-0000-0000-0000-0000000000d1', 5000, '2025-04-01', '1100', 'fec-1', '2026-12-13'),
      (2026, '00000000-0000-0000-0000-0000000000c2', '${P1}', '00000000-0000-0000-0000-0000000000d1', 5000, '2026-06-01', '1200', 'fec-2', '2026-12-13'),
      (2026, '00000000-0000-0000-0000-0000000000c2', '${P2}', '00000000-0000-0000-0000-0000000000d1', 2500, '2026-02-10', '1199', 'fec-3', '2026-12-13'),
      (2026, '00000000-0000-0000-0000-0000000000c2', '${P1}', '00000000-0000-0000-0000-0000000000d2', 900000, '2026-01-01', '1210', 'fec-4', '2026-12-13');
    insert into public.recipient_spender_totals (person_id, committee_id, cycle, jurisdiction, supports, supports_count, opposes, opposes_count, as_of, source_filing_id) values
      ('${P1}', '00000000-0000-0000-0000-0000000000c1', 2026, 'us', 7000, 2, 0, 0, '2026-12-19', '1300'),
      ('${P2}', '00000000-0000-0000-0000-0000000000c1', 2026, 'us', 0, 0, 3000, 1, '2026-12-19', '1301');
    insert into public.outside_spending (cycle, spender_committee_id, candidate_person_id, stance, amount, disseminated_on, filing_id, source_txn_id, as_of) values
      (2026, '00000000-0000-0000-0000-0000000000c1', '${P1}', 'supports', 7000, '2026-10-02', '1300', 'ie-1', '2026-12-19'),
      (2026, '00000000-0000-0000-0000-0000000000c1', '${P2}', 'opposes', 3000, '2026-10-05', '1301', 'ie-2', '2026-12-19');
  `)
  // The directory reads rows the ingest rebuilds after a load (ingest/lib/derived.ts).
  await db.query('select public.refresh_donor_directory()')
})

afterAll(async () => {
  await drop()
})

describe('donor_profile', () => {
  it('keeps each kind of money its own figure', async () => {
    const p = await profile('widget-pac', 2026)
    expect(p.committee).toMatchObject({ fec_id: 'C00000001', kind: 'pac', connected_org: 'WIDGET WORKERS UNION', state: 'dc' })
    expect(p.totals).toMatchObject({
      direct: 12500, direct_count: 3, direct_recipients: 2, direct_as_of: '2026-12-13', direct_filing_id: '1200',
      jfc: 1500, jfc_recipients: 1,
      supports: 7000, supports_recipients: 1, opposes: 3000, opposes_recipients: 1, outside_as_of: '2026-12-19'
    })
    const lane = p.recipients.find((r: { slug: string }) => r.slug === 'avery-lane')
    expect(lane).toMatchObject({ party: 'DEM', chamber: 'lower', state: 'az', direct: 10000, jfc: 1500, supports: 7000, opposes: 0, gift_filing_id: '1200', spend_filing_id: '1300' })
    const moss = p.recipients.find((r: { slug: string }) => r.slug === 'blair-moss')
    expect(moss).toMatchObject({ party: 'REP', chamber: 'upper', direct: 2500, opposes: 3000 })
  })

  it('adds one kind across cycles for career', async () => {
    const p = await profile('widget-pac', null)
    expect(p.totals.direct).toBe(17500)
    expect(p.cycles).toEqual([2026, 2024])
  })

  it('gives gifts and spending by month, apart', async () => {
    const p = await profile('widget-pac', 2026)
    expect(p.gift_months.map((m: { month: string, amount: number }) => [m.month, m.amount])).toEqual([['2025-04', 5000], ['2026-02', 2500], ['2026-06', 5000]])
    expect(p.spend_months).toEqual([expect.objectContaining({ month: '2026-10', supports: 7000, opposes: 3000 })])
  })

  it('leaves out a campaign committee\'s transfers to its own candidate', async () => {
    const p = await profile('lane-for-congress', 2026)
    expect(p.committee.kind).toBe('campaign')
    expect(p.totals.direct).toBe(2000)
    expect(slugs(p.recipients)).toEqual(['blair-moss'])
    expect(p.gift_months).toEqual([])
  })

  it('redirects an FEC committee ID and returns null for an unknown slug', async () => {
    expect(await profile('c00000001', 2026)).toEqual({ redirect: 'widget-pac' })
    expect(await profile('nobody', 2026)).toBeNull()
  })
})

describe('donor_directory', () => {
  it('lists committees with gifts and spending apart, largest gifts first', async () => {
    const d = await directory({ p_cycle: 2026 })
    expect(d.total).toBe(3)
    expect(d.kinds).toEqual({ pac: 1, campaign: 1, party: 1 })
    expect(slugs(d.rows)).toEqual(['widget-pac', 'state-party', 'lane-for-congress'])
    expect(d.rows[0]).toMatchObject({
      direct: 12500, recipients: 2, to_dem: 10000, to_rep: 2500, to_other: 0, supports: 7000, opposes: 3000,
      direct_filing_id: '1200', outside_filing_id: '1301'
    })
    expect(d.rows[2]).toMatchObject({ direct: 2000, recipients: 1 })
  })

  it('filters by kind, state and name, and sorts by name', async () => {
    expect(slugs((await directory({ p_cycle: 2026, p_kind: 'party' })).rows)).toEqual(['state-party'])
    expect(slugs((await directory({ p_cycle: 2026, p_state: 'DC' })).rows)).toEqual(['widget-pac'])
    expect((await directory({ p_cycle: 2026, p_query: 'widget' })).total).toBe(1)
    expect((await directory({ p_cycle: 2026, p_query: '100%_' })).total).toBe(0)
    expect(slugs((await directory({ p_cycle: 2026, p_sort: 'name', p_dir: 'asc' })).rows))
      .toEqual(['lane-for-congress', 'state-party', 'widget-pac'])
  })

  it('pages', async () => {
    const d = await directory({ p_cycle: 2026, p_limit: 1, p_offset: 1 })
    expect(d.total).toBe(3)
    expect(slugs(d.rows)).toEqual(['state-party'])
  })

  it('adds career across cycles, one kind at a time', async () => {
    const widget = (await directory({ p_cycle: null })).rows.find((r: { slug: string }) => r.slug === 'widget-pac')
    expect(widget).toMatchObject({ direct: 17500, recipients: 2, supports: 7000, opposes: 3000, direct_filing_id: '1200' })
  })

  it('shows new totals once the ingest rebuilds the rows, not before', async () => {
    await db.query('begin')
    try {
      await db.query(`insert into public.recipient_donor_totals (person_id, donor_id, cycle, jurisdiction, direct, direct_count, as_of, source_filing_id)
        values ('${P2}', '00000000-0000-0000-0000-0000000000d3', 2024, 'us', 4000, 1, '2024-12-31', '901')`)
      const before = async () => (await db.query(`select public.donor_directory(p_cycle => 2024::smallint) as r`)).rows[0].r
      expect((await before()).total).toBe(1)
      await db.query('select public.refresh_donor_directory()')
      expect(slugs((await before()).rows)).toEqual(['widget-pac', 'state-party'])
    } finally {
      await db.query('rollback')
    }
  })

  it('lets only the ingest rebuild the rows', async () => {
    await db.query('begin')
    try {
      await db.query('set local role anon')
      await expect(db.query('select public.refresh_donor_directory()')).rejects.toThrow(/permission denied/)
    } finally {
      await db.query('rollback')
    }
  })
})
