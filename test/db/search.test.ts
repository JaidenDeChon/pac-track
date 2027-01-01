import type pg from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { loadZctaDistricts } from '../../ingest/jobs/census-zcta-districts.ts'
import { withRun } from '../../ingest/lib/db.ts'
import { statesWithoutDistrict } from '../../server/utils/place'
import { createTestDb } from './harness'

// Made-up people, committees, donors and bills in Arizona and Texas.
const FIXTURES = `
insert into public.people (id, slug, full_name, first_name, last_name) values
  ('00000000-0000-0000-0000-000000000001', 'nora-field', 'Nora Field', 'Nora', 'Field'),
  ('00000000-0000-0000-0000-000000000002', 'sam-okafor', 'Sam Okafor', 'Sam', 'Okafor'),
  ('00000000-0000-0000-0000-000000000003', 'dana-rivera', 'Dana Rivera', 'Dana', 'Rivera'),
  ('00000000-0000-0000-0000-000000000004', 'alex-rivera', 'Alex Rivera', 'Alex', 'Rivera'),
  ('00000000-0000-0000-0000-000000000005', 'jo-fieldman', 'Jo Fieldman', 'Jo', 'Fieldman'),
  ('00000000-0000-0000-0000-000000000006', 'lee-field', 'Lee Field', 'Lee', 'Field'),
  ('00000000-0000-0000-0000-000000000007', 'kim-tran', 'Kim Tran', 'Kim', 'Tran');
insert into public.person_ids (scheme, value, person_id) values
  ('fec_candidate', 'S4AZ00001', '00000000-0000-0000-0000-000000000001'),
  ('bioguide', 'F000001', '00000000-0000-0000-0000-000000000001');
insert into public.terms (person_id, jurisdiction, chamber, state, district, party, start_date, end_date) values
  ('00000000-0000-0000-0000-000000000001', 'us', 'upper', 'az', null, 'DEM', '2025-01-03', '2031-01-03'),
  ('00000000-0000-0000-0000-000000000001', 'us', 'lower', 'az', '03', 'DEM', '2015-01-03', '2025-01-03'),
  ('00000000-0000-0000-0000-000000000002', 'us', 'upper', 'az', null, 'IND', '2021-01-03', '2027-01-03'),
  ('00000000-0000-0000-0000-000000000003', 'us', 'lower', 'az', '03', 'REP', '2025-01-03', '2027-01-03'),
  ('00000000-0000-0000-0000-000000000004', 'us', 'lower', 'az', '04', 'DEM', '2023-01-03', '2027-01-03'),
  ('00000000-0000-0000-0000-000000000006', 'us', 'lower', 'az', '05', 'REP', '2011-01-03', '2013-01-03'),
  ('00000000-0000-0000-0000-000000000007', 'us', 'lower', 'tx', '09', 'DEM', '2025-01-03', '2027-01-03');
insert into public.races (id, jurisdiction, state, chamber, district, year, election_type, office_slug) values
  ('10000000-0000-0000-0000-000000000003', 'us', 'az', 'lower', '03', 2026, 'general', 'house-03'),
  ('10000000-0000-0000-0000-000000000004', 'us', 'az', 'lower', '04', 2026, 'general', 'house-04'),
  ('10000000-0000-0000-0000-000000000005', 'us', 'az', 'upper', null, 2026, 'special', 'senate-special'),
  ('10000000-0000-0000-0000-000000000009', 'us', 'tx', 'lower', '09', 2026, 'general', 'house-09');
insert into public.candidacies (race_id, person_id, party, status) values
  ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000003', 'REP', 'incumbent'),
  ('10000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000004', 'DEM', 'incumbent'),
  ('10000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000005', 'LIB', 'challenger');
insert into public.committees (id, fec_id, slug, name, committee_type, designation, as_of, source_filing_id) values
  ('20000000-0000-0000-0000-000000000001', 'C00000001', 'field-for-arizona', 'FIELD FOR ARIZONA', 'S', 'P', '2026-12-01', 'FEC-1'),
  ('20000000-0000-0000-0000-000000000002', 'C00000002', 'example-nurses-pac', 'EXAMPLE NURSES ALLIANCE PAC', 'Q', 'B', '2026-12-01', 'FEC-2');
insert into public.donors (slug, kind, name, committee_id) values
  ('example-nurses-alliance-pac', 'committee', 'EXAMPLE NURSES ALLIANCE PAC', '20000000-0000-0000-0000-000000000002');
insert into public.donors (slug, kind, name, city, state) values
  ('field-farms', 'organization', 'FIELD FARMS LLC', 'Yuma', 'az'),
  ('pat-field', 'individual', 'FIELD, PAT', 'Phoenix', 'az');
insert into public.bills (jurisdiction, session, bill_type, number, slug, title, short_title, introduced_on, source_url, as_of) values
  ('us', '119', 'hr', 2, 'hr-2', 'To example the border', 'Example Border Act', '2025-01-03', 'https://www.congress.gov/x', '2026-12-01'),
  ('us', '118', 'hr', 2, 'hr-2', 'To example the border, earlier', 'Example Border Act of 2023', '2023-05-02', 'https://www.congress.gov/y', '2026-12-01'),
  ('us', '119', 's', 1234, 's-1234', 'To example insulin prices', null, '2025-03-01', 'https://www.congress.gov/z', '2026-12-01'),
  ('az', '2022', 'hb', 2417, 'hb-2417', 'Example field irrigation', null, '2022-02-01', 'https://www.azleg.gov/x', '2026-12-01');
`
const ON = '2026-12-20'
const SOURCE = 'https://www2.census.gov/geo/docs/maps-data/data/rel2020/cd-sld/tab20_cd11920_zcta520_natl.txt'

let db: pg.Client
let drop: () => Promise<void>

/** Calls a function as the public (anon) role, as the app does. */
async function asAnon<T>(sql: string, params: unknown[]): Promise<T> {
  await db.query('begin')
  try {
    await db.query('set local role anon')
    const { rows } = await db.query<{ r: T }>(sql, params)
    return rows[0]!.r
  } finally {
    await db.query('rollback')
  }
}
const search = (q: string, extra: { billType?: string, billNumber?: number, id?: string, limit?: number, on?: string, cycle?: number } = {}) =>
  asAnon<Record<string, Record<string, unknown>[]>>(
    'select public.search_all($1, $2, $3, $4, $5, $6, $7::smallint) as r',
    [q, extra.billType ?? null, extra.billNumber ?? null, extra.id ?? null, extra.limit ?? 5, extra.on ?? ON, extra.cycle ?? null])
const zip = (z: string, on = ON, cycle: number | null = null) =>
  asAnon<Record<string, unknown>>('select public.lookup_zip($1, $2, $3::smallint) as r', [z, on, cycle])
const seats = (s: unknown, on = ON, cycle: number | null = null) =>
  asAnon<Record<string, unknown>>('select public.lookup_seats($1, $2, $3::smallint) as r', [JSON.stringify(s), on, cycle])
const slugs = (rows: unknown) => (rows as { slug: string }[]).map(r => r.slug)

beforeAll(async () => {
  ;({ db, drop } = await createTestDb())
  await db.query(FIXTURES)
  await withRun(db, 'census-zcta-districts', async d => ({
    rows: await loadZctaDistricts(d, 119, [
      { zcta: '85003', state: 'az', district: '03', land_share: 0.75 },
      { zcta: '85003', state: 'az', district: '04', land_share: 0.25 },
      { zcta: '77002', state: 'tx', district: '09', land_share: 1 }
    ], '2024-08-01', SOURCE),
    asOf: '2024-08-01'
  }))
})

afterAll(async () => {
  await drop()
})

describe('search_all', () => {
  it('groups people, organization donors, committees and bills, best match first', async () => {
    const r = await search('field')
    // Exact surname matches before a longer name; people in office before former ones.
    expect(slugs(r.people)).toEqual(['nora-field', 'lee-field', 'jo-fieldman'])
    expect(r.people![0]).toMatchObject({ status: 'office', party: 'DEM', jurisdiction: 'us', chamber: 'upper', state: 'az', district: null })
    expect(r.people![1]).toMatchObject({ status: 'former', chamber: 'lower', district: '05' })
    expect(r.people![2]).toMatchObject({ status: 'candidate', party: 'LIB', chamber: 'lower', state: 'az', district: '04', race_year: 2026 })
    expect(slugs(r.donors)).toEqual(['field-farms'])
    expect(slugs(r.committees)).toEqual(['field-for-arizona'])
    expect(slugs(r.bills)).toEqual(['hb-2417'])
  })

  it('never lists individual donors', async () => {
    const r = await search('pat field')
    expect(r.donors!.map(d => d.kind)).not.toContain('individual')
    expect(JSON.stringify(r)).not.toContain('FIELD, PAT')
  })

  it('links a committee to its donor page when it has one', async () => {
    expect(slugs((await search('nurses')).committees)).toEqual(['example-nurses-alliance-pac'])
  })

  it('finds names with a typo', async () => {
    expect(slugs((await search('okafr')).people)).toContain('sam-okafor')
  })

  it('matches two letters at the start of a word only', async () => {
    expect(slugs((await search('ri')).people)).toEqual(['alex-rivera', 'dana-rivera'])
    expect((await search('ri')).donors).toEqual([])
  })

  it('finds a bill by number, newest Congress first', async () => {
    const r = await search('H.R. 2', { billType: 'hr', billNumber: 2 })
    expect((r.bills as { session: string }[]).map(b => b.session)).toEqual(['119', '118'])
    expect(r.bills![0]).toMatchObject({ title: 'Example Border Act', bill_type: 'hr', number: 2, jurisdiction: 'us' })
  })

  it('finds a person or committee by an outside ID', async () => {
    expect(slugs((await search('S4AZ00001', { id: 'S4AZ00001' })).people)).toEqual(['nora-field'])
    expect(slugs((await search('F000001', { id: 'F000001' })).people)).toEqual(['nora-field'])
    expect(slugs((await search('C00000002', { id: 'C00000002' })).committees)).toEqual(['example-nurses-alliance-pac'])
  })

  it('treats LIKE wildcards as text and returns nothing for one letter', async () => {
    const pct = await search('%%%')
    expect([pct.people, pct.donors, pct.committees, pct.bills].flat()).toEqual([])
    expect(await search('f')).toEqual({ people: [], donors: [], committees: [], bills: [] })
  })

  it('caps results per group', async () => {
    expect((await search('field', { limit: 1 })).people).toHaveLength(1)
  })
})

describe('lookup_zip', () => {
  it('returns the senators, the House members and the races for every district a ZIP code touches', async () => {
    const r = await zip('85003')
    expect(r).toMatchObject({ congress: 119, cycle: 2026, race_congress: 120, as_of: '2024-08-01', source_url: SOURCE, unmapped_states: [] })
    expect(r.districts).toEqual([{ state: 'az', district: '03' }, { state: 'az', district: '04' }])
    expect(r.zcta_districts).toEqual([
      { congress: 119, state: 'az', district: '03', land_share: 0.75 },
      { congress: 119, state: 'az', district: '04', land_share: 0.25 }
    ])
    expect(slugs(r.officials)).toEqual(['nora-field', 'sam-okafor', 'dana-rivera', 'alex-rivera'])
    // Arizona did not redraw for the 120th Congress, so the 119th map matches 2026 races.
    expect((r.races as { office_slug: string, candidates: number }[]).map(x => [x.office_slug, x.candidates]))
      .toEqual([['senate-special', 0], ['house-03', 1], ['house-04', 2]])
  })

  it('leaves out House races in a state that redrew, until its new map is loaded', async () => {
    const before = await zip('77002')
    expect(before.races).toEqual([])
    expect(before.unmapped_states).toEqual(['tx'])
    expect(slugs(before.officials)).toEqual(['kim-tran'])

    await db.query('begin')
    try {
      await loadZctaDistricts(db, 120, [{ zcta: '77002', state: 'tx', district: '09', land_share: 1 }], '2027-03-01', SOURCE)
      const { rows } = await db.query(`select public.lookup_zip('77002', $1) as r`, [ON])
      expect(rows[0].r.races.map((x: { office_slug: string }) => x.office_slug)).toEqual(['house-09'])
      expect(rows[0].r.unmapped_states).toEqual([])
    } finally {
      await db.query('rollback')
    }
  })

  it('returns no districts for a ZIP code that is not on file', async () => {
    const r = await zip('00000')
    expect(r).toMatchObject({ districts: [], officials: [], races: [], zcta_districts: [], as_of: null })
  })

  it('knows no House district in a redrawn state once the new Congress is in session, until its new map is loaded', async () => {
    const r = await zip('77002', '2027-01-03')
    expect(r).toMatchObject({ congress: 120, districts: [], unmapped_states: [] })
    // The route compares these with `districts`: Texas is missing there, so the page says why.
    expect(r.zcta_districts).toEqual([{ congress: 119, state: 'tx', district: '09', land_share: 1 }])
    expect(statesWithoutDistrict(r.zcta_districts as { state: string }[], r.districts as [])).toEqual(['tx'])
    const kept = await zip('85003', '2027-01-03')
    expect(statesWithoutDistrict(kept.zcta_districts as { state: string }[], kept.districts as [])).toEqual([])
  })

  it('uses the next Congress\'s officials once it is in session', async () => {
    const r = await zip('85003', '2027-02-01')
    expect(r).toMatchObject({ congress: 120, cycle: 2028 })
    // Terms in the fixtures end on 2027-01-03, apart from Nora Field's.
    expect(slugs(r.officials)).toEqual(['nora-field'])
  })
})

describe('lookup_seats', () => {
  it('takes seats found by the geocoder, as an object or a bare list', async () => {
    const one = { congress: 119, state: 'az', district: '04' }
    for (const input of [{ seats: [one] }, [one]]) {
      const r = await seats(input)
      expect(r.districts).toEqual([{ state: 'az', district: '04' }])
      expect(slugs(r.officials)).toEqual(['nora-field', 'sam-okafor', 'alex-rivera'])
    }
  })

  it('carries a 120th Congress seat back to the 119th in a state that did not redraw, but not in one that did', async () => {
    expect((await seats({ seats: [{ congress: 120, state: 'az', district: '03' }] })).districts)
      .toEqual([{ state: 'az', district: '03' }])
    expect((await seats({ seats: [{ congress: 120, state: 'tx', district: '09' }] })).districts).toEqual([])
  })

  it('answers an empty list with empty results', async () => {
    expect(await seats({ seats: [] })).toMatchObject({ districts: [], officials: [], races: [], unmapped_states: [] })
  })
})

describe('zcta_districts', () => {
  it('is readable by the public and replaced a Congress at a time', async () => {
    await db.query('begin')
    try {
      await loadZctaDistricts(db, 119, [{ zcta: '85003', state: 'az', district: '03', land_share: 1 }], '2024-09-01', SOURCE)
      const { rows } = await db.query('select zcta, district, as_of::text from public.zcta_districts where congress = 119 order by zcta')
      expect(rows).toEqual([{ zcta: '85003', district: '03', as_of: '2024-09-01' }])
    } finally {
      await db.query('rollback')
    }
    expect(await asAnon<number>('select count(*)::int as r from public.zcta_districts', [])).toBe(3)
  })
})

describe('after the year turns, before the next cycle has races', () => {
  const JANUARY = '2027-01-01'
  const SHOWN = 2026
  const races = (r: Record<string, unknown>) => (r.races as { office_slug: string, year: number }[]).map(x => `${x.office_slug} ${x.year}`)

  it('lists the races of the cycle the caller names', async () => {
    const before = await zip('85003')
    const after = await zip('85003', JANUARY, SHOWN)
    expect(races(after)).toEqual(races(before))
    expect(races(after)).toContain('house-03 2026')
    expect(after).toMatchObject({ cycle: SHOWN, race_congress: 120 })
    const placed = await seats({ seats: [{ congress: 119, state: 'az', district: '03' }, { congress: 120, state: 'az', district: '03' }] }, JANUARY, SHOWN)
    expect(races(placed)).toContain('house-03 2026')
  })

  it('keeps a candidate of that cycle a candidate, with party and seat', async () => {
    const r = await search('jo fieldman', { on: JANUARY, cycle: SHOWN })
    expect(r.people![0]).toMatchObject({ slug: 'jo-fieldman', status: 'candidate', party: 'LIB', state: 'az', district: '04', race_year: SHOWN })
  })

  it('follows the date when the caller names none, as the app did before', async () => {
    expect(await zip('85003', JANUARY)).toMatchObject({ cycle: 2028, races: [] })
  })
})
