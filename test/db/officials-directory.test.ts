import type pg from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestDb } from './harness'

// Made-up people covering each status, party group and kind of money.
//   Ann Alder     AZ senator (DEM), money in 2024 and 2026, outside spending, votes
//   Ben Birch     AZ-07 representative (REP), running again, on the ballot
//   Cal Cedar     AZ-07 challenger (DEM), ballot status unknown
//   Dee Dogwood   VT senator, independent caucusing with Democrats
//   Eve Elm       former CA-12 representative (DEM)
//   Fay Fir       2020 candidate only: not in the directory
//   Gus Gum       AZ Senate challenger (REP), on the ballot, Arizona state money only
export const DIRECTORY_FIXTURES = `
insert into public.people (id, slug, full_name, first_name, last_name) values
  ('00000000-0000-0000-0000-00000000000a', 'ann-alder', 'Ann Alder', 'Ann', 'Alder'),
  ('00000000-0000-0000-0000-00000000000b', 'ben-birch', 'Ben Birch', 'Ben', 'Birch'),
  ('00000000-0000-0000-0000-00000000000c', 'cal-cedar', 'Cal Cedar', 'Cal', 'Cedar'),
  ('00000000-0000-0000-0000-00000000000d', 'dee-dogwood', 'Dee Dogwood', 'Dee', 'Dogwood'),
  ('00000000-0000-0000-0000-00000000000e', 'eve-elm', 'Eve Elm', 'Eve', 'Elm'),
  ('00000000-0000-0000-0000-00000000000f', 'fay-fir', 'Fay Fir', 'Fay', 'Fir'),
  ('00000000-0000-0000-0000-000000000010', 'gus-gum', 'Gus Gum', 'Gus', 'Gum');

insert into public.terms (person_id, jurisdiction, chamber, state, district, party, caucus, start_date, end_date) values
  ('00000000-0000-0000-0000-00000000000a', 'us', 'upper', 'az', null, 'DEM', null, '2019-01-03', '2025-01-03'),
  ('00000000-0000-0000-0000-00000000000a', 'us', 'upper', 'az', null, 'DEM', null, '2025-01-03', '2031-01-03'),
  ('00000000-0000-0000-0000-00000000000b', 'us', 'lower', 'az', '07', 'REP', null, '2023-01-03', '2027-01-03'),
  ('00000000-0000-0000-0000-00000000000d', 'us', 'upper', 'vt', null, 'IND', 'DEM', '2007-01-04', '2031-01-03'),
  ('00000000-0000-0000-0000-00000000000e', 'us', 'lower', 'ca', '12', 'DEM', null, '2003-01-07', '2013-01-03');

insert into public.races (id, jurisdiction, state, chamber, district, year, office_slug) values
  ('00000000-0000-0000-0000-0000000000a1', 'us', 'az', 'lower', '07', 2026, 'house-07'),
  ('00000000-0000-0000-0000-0000000000a2', 'us', 'az', 'upper', null, 2026, 'senate'),
  ('00000000-0000-0000-0000-0000000000a3', 'us', 'nv', 'lower', '01', 2020, 'house-01');

insert into public.candidacies (race_id, person_id, party, status, on_ballot) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000b', 'REP', 'incumbent', true),
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000c', 'DEM', 'challenger', null),
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-000000000010', 'REP', 'challenger', true),
  ('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-00000000000f', 'DEM', 'challenger', null);

insert into public.recipient_cycle_totals (person_id, cycle, jurisdiction,
  direct_individual, direct_pac, direct_party, earmarked, direct_as_of, direct_filing_id,
  outside_support, outside_oppose, outside_as_of, outside_filing_id) values
  ('00000000-0000-0000-0000-00000000000a', 2026, 'us', 200000, 100000, 5000, 999999, '2026-10-15', '1849570',
    50000, 10000, '2026-11-01', '1851000'),
  ('00000000-0000-0000-0000-00000000000a', 2024, 'us', 1000, 30000, 0, 0, '2024-12-01', '1790000',
    0, 0, null, null),
  ('00000000-0000-0000-0000-00000000000b', 2026, 'us', 50000, 20000, 0, 0, '2026-10-15', '1849571',
    0, 0, null, null),
  ('00000000-0000-0000-0000-00000000000c', 2026, 'us', 0, 5000, 0, 0, '2026-10-15', '1849572',
    0, 0, null, null),
  ('00000000-0000-0000-0000-000000000010', 2026, 'az', 70000, 40000, 0, 0, '2026-10-01', 'az-report-1',
    0, 0, null, null);

insert into public.person_vote_stats (person_id, jurisdiction, chamber, votes_cast, votes_with_party,
  first_vote_on, last_vote_on, as_of, compared_party, by_caucus) values
  ('00000000-0000-0000-0000-00000000000a', 'us', 'upper', 1000, 900, '2019-01-10', '2026-05-20', '2026-05-30', 'DEM', false),
  ('00000000-0000-0000-0000-00000000000b', 'us', 'lower', 500, 400, '2023-01-10', '2026-05-21', '2026-05-30', 'REP', false),
  ('00000000-0000-0000-0000-00000000000d', 'us', 'upper', 2000, 1900, '2007-01-10', '2026-05-20', '2026-05-30', 'DEM', true);
`

interface Row {
  slug: string
  status: string
  state: string
  state_name: string
  state_count: number
  chamber: string
  district: string | null
  party: string | null
  party_group: string
  on_ballot: boolean
  first_term_on: string | null
  from_pacs: number | null
  from_individuals: number | null
  direct_as_of: string | null
  direct_filing_id: string | null
  outside_support: number | null
  outside_oppose: number | null
  outside_as_of: string | null
  outside_filing_id: string | null
  votes_cast: number | null
  votes_with_party: number | null
  votes_compared_party: string | null
  votes_by_caucus: boolean
  votes_as_of: string | null
}

let db: pg.Client
let drop: () => Promise<void>

async function directory(args: Record<string, unknown> = {}): Promise<{ total: number, rows: Row[] }> {
  const all = { p_today: '2026-06-01', ...args }
  const keys = Object.keys(all)
  const { rows } = await db.query(
    `select public.officials_directory(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as result`,
    keys.map(k => all[k as keyof typeof all])
  )
  return rows[0].result
}
const slugs = async (args: Record<string, unknown> = {}) => (await directory(args)).rows.map(r => r.slug)
const row = async (slug: string, args: Record<string, unknown> = {}) =>
  (await directory({ p_limit: 200, ...args })).rows.find(r => r.slug === slug)!

beforeAll(async () => {
  ;({ db, drop } = await createTestDb())
  await db.query(DIRECTORY_FIXTURES)
  // The directory reads rows the ingest rebuilds after a load (ingest/lib/derived.ts).
  await db.query(`select public.refresh_officials_directory(2026::smallint, '2026-06-01')`)
})

afterAll(async () => {
  await drop()
})

describe('officials directory', () => {
  it('lists members and current candidates by state, Senate before House, incumbents first', async () => {
    const { total, rows } = await directory()
    expect(total).toBe(6)
    expect(rows.map(r => [r.slug, r.status, r.state_name, r.state_count])).toEqual([
      ['ann-alder', 'incumbent', 'Arizona', 4],
      ['gus-gum', 'challenger', 'Arizona', 4],
      ['ben-birch', 'incumbent', 'Arizona', 4],
      ['cal-cedar', 'challenger', 'Arizona', 4],
      ['eve-elm', 'former', 'California', 1],
      ['dee-dogwood', 'incumbent', 'Vermont', 1]
    ])
  })

  it('shows the office held, or the office sought by a challenger', async () => {
    expect(await row('ben-birch')).toMatchObject({ chamber: 'house', state: 'az', district: '07', party: 'REP', party_group: 'rep' })
    expect(await row('cal-cedar')).toMatchObject({ chamber: 'house', district: '07', party: 'DEM', first_term_on: null })
    expect(await row('eve-elm')).toMatchObject({ chamber: 'house', state: 'ca', district: '12', first_term_on: '2003-01-07' })
    expect(await row('dee-dogwood')).toMatchObject({ chamber: 'senate', party: 'IND', party_group: 'oth' })
  })

  it('keeps each kind of money separate, with its own data date and filing', async () => {
    expect(await row('ann-alder')).toMatchObject({
      // PAC and party contributions; the conduit earmarks are never added in.
      from_pacs: 105000,
      from_individuals: 200000,
      direct_as_of: '2026-10-15',
      direct_filing_id: '1849570',
      outside_support: 50000,
      outside_oppose: 10000,
      outside_as_of: '2026-11-01',
      outside_filing_id: '1851000'
    })
  })

  it('adds one kind of money across cycles for career, stamped with the newest filing', async () => {
    expect(await row('ann-alder', { p_cycle: null })).toMatchObject({
      from_pacs: 135000,
      from_individuals: 201000,
      direct_as_of: '2026-10-15',
      direct_filing_id: '1849570',
      outside_support: 50000,
      outside_as_of: '2026-11-01'
    })
  })

  it('shows nothing for a kind of money that is not loaded, and never counts state money', async () => {
    expect(await row('ben-birch')).toMatchObject({ outside_support: null, outside_oppose: null, outside_as_of: null })
    expect(await row('gus-gum')).toMatchObject({ from_pacs: null, from_individuals: null, direct_filing_id: null })
  })

  it('compares an independent with their caucus and gives challengers no votes', async () => {
    expect(await row('dee-dogwood')).toMatchObject({
      votes_cast: 2000, votes_with_party: 1900, votes_compared_party: 'DEM', votes_by_caucus: true, votes_as_of: '2026-05-30'
    })
    expect(await row('cal-cedar')).toMatchObject({ votes_cast: null, votes_with_party: null, votes_by_caucus: false })
  })

  it('filters by state, party, chamber, status and ballot', async () => {
    expect(await slugs({ p_state: 'AZ' })).toEqual(['ann-alder', 'gus-gum', 'ben-birch', 'cal-cedar'])
    expect(await slugs({ p_parties: ['dem'] })).toEqual(['ann-alder', 'cal-cedar', 'eve-elm'])
    expect(await slugs({ p_parties: ['rep', 'oth'] })).toEqual(['gus-gum', 'ben-birch', 'dee-dogwood'])
    expect(await slugs({ p_chamber: 'senate' })).toEqual(['ann-alder', 'gus-gum', 'dee-dogwood'])
    expect(await slugs({ p_status: 'challenger' })).toEqual(['gus-gum', 'cal-cedar'])
    expect(await slugs({ p_status: 'former' })).toEqual(['eve-elm'])
    // Unknown ballot status (null) does not count as on the ballot.
    expect(await slugs({ p_ballot: true })).toEqual(['gus-gum', 'ben-birch'])
    expect(await directory({ p_state: 'wy' })).toEqual({ total: 0, rows: [] })
  })

  it('sorts by each figure on its own, people with none last either way', async () => {
    expect(await slugs({ p_sort: 'pacs', p_desc: true })).toEqual(['ann-alder', 'ben-birch', 'cal-cedar', 'dee-dogwood', 'eve-elm', 'gus-gum'])
    expect(await slugs({ p_sort: 'pacs' })).toEqual(['cal-cedar', 'ben-birch', 'ann-alder', 'dee-dogwood', 'eve-elm', 'gus-gum'])
    expect(await slugs({ p_sort: 'individuals', p_desc: true })).toEqual(['ann-alder', 'ben-birch', 'cal-cedar', 'dee-dogwood', 'eve-elm', 'gus-gum'])
    expect((await slugs({ p_sort: 'outside-against', p_desc: true }))[0]).toBe('ann-alder')
    expect(await slugs({ p_sort: 'votes-with-party', p_desc: true })).toEqual(['dee-dogwood', 'ann-alder', 'ben-birch', 'cal-cedar', 'eve-elm', 'gus-gum'])
    expect(await slugs({ p_sort: 'years', p_desc: true })).toEqual(['eve-elm', 'dee-dogwood', 'ann-alder', 'ben-birch', 'cal-cedar', 'gus-gum'])
  })

  it('sorts by last name and by state in either direction', async () => {
    expect(await slugs({ p_sort: 'name' })).toEqual(['ann-alder', 'ben-birch', 'cal-cedar', 'dee-dogwood', 'eve-elm', 'gus-gum'])
    expect(await slugs({ p_sort: 'name', p_desc: true })).toEqual(['gus-gum', 'eve-elm', 'dee-dogwood', 'cal-cedar', 'ben-birch', 'ann-alder'])
    expect(await slugs({ p_desc: true })).toEqual(['dee-dogwood', 'eve-elm', 'ann-alder', 'gus-gum', 'ben-birch', 'cal-cedar'])
  })

  it('returns one page at a time with the full count', async () => {
    const page = await directory({ p_limit: 2, p_offset: 2 })
    expect(page.total).toBe(6)
    expect(page.rows.map(r => r.slug)).toEqual(['ben-birch', 'cal-cedar'])
  })

  it('lists everyone with no money for a cycle with none on file', async () => {
    const { total, rows } = await directory({ p_cycle: 2010 })
    expect(total).toBe(6)
    expect(rows.every(r => r.from_pacs === null && r.outside_support === null)).toBe(true)
    expect(rows.find(r => r.slug === 'ann-alder')!.votes_cast).toBe(1000)
  })

  it('shows new totals and terms once the ingest rebuilds the rows, not before', async () => {
    await db.query('begin')
    try {
      await db.query(`update public.recipient_cycle_totals set direct_pac = 1 where direct_filing_id = '1849571'`)
      expect((await row('ben-birch')).from_pacs).toBe(20000)
      await db.query(`select public.refresh_officials_directory(2026::smallint, '2027-01-04')`)
      expect(await row('ben-birch')).toMatchObject({ from_pacs: 1, status: 'challenger' })
    } finally {
      await db.query('rollback')
    }
  })

  it('lets only the ingest rebuild the rows', async () => {
    await db.query('begin')
    try {
      await db.query('set local role anon')
      await expect(db.query('select public.refresh_officials_directory(2026::smallint)')).rejects.toThrow(/permission denied/)
    } finally {
      await db.query('rollback')
    }
  })

  it('is readable by anyone', async () => {
    await db.query('begin')
    try {
      await db.query('set local role anon')
      const { rows } = await db.query(`select public.officials_directory(p_today => '2026-06-01') ->> 'total' as total`)
      expect(rows[0].total).toBe('6')
    } finally {
      await db.query('rollback')
    }
  })
})
