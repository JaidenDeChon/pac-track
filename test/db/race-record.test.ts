import type pg from 'pg'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import * as electionResults from '../../ingest/jobs/election-results.ts'
import { withRun } from '../../ingest/lib/db.ts'
import { createTestDb } from './harness'

// One made-up House race with three candidates: an incumbent with every kind of
// money, a challenger with a little, and one with nothing on file. Checks that
// race_record keeps kinds and candidates apart, lists outside spenders by
// candidate, finds committees that gave to more than one candidate, reads only
// the race's year and jurisdiction, and works as the anon role.

let db: pg.Client
let drop: () => Promise<void>

async function call(sql: string, params: unknown[]) {
  await db.query('begin')
  try {
    await db.query('set local role anon')
    const { rows } = await db.query(sql, params)
    return rows[0].r
  } finally {
    await db.query('rollback')
  }
}
const race_ = (state: string, office: string, year: number) =>
  call('select public.race_record($1, $2, $3::smallint) as r', [state, office, year])
const list = (year: number, state: string | null) =>
  call('select public.race_list($1::smallint, $2) as r', [year, state])

const P1 = '00000000-0000-0000-0000-000000000001'
const P2 = '00000000-0000-0000-0000-000000000002'
const P3 = '00000000-0000-0000-0000-000000000003'
const R1 = '00000000-0000-0000-0000-0000000000a1'

beforeAll(async () => {
  ;({ db, drop } = await createTestDb())
  await db.query(`
    insert into public.people (id, slug, full_name, first_name, last_name) values
      ('${P1}', 'avery-lane', 'Avery Lane', 'Avery', 'Lane'),
      ('${P2}', 'blake-moss', 'Blake Moss', 'Blake', 'Moss'),
      ('${P3}', 'casey-nolan', 'Casey Nolan', 'Casey', 'Nolan');
    insert into public.terms (person_id, jurisdiction, chamber, state, district, party, start_date, end_date) values
      ('${P1}', 'us', 'lower', 'az', '01', 'REP', '2025-01-03', '2099-01-03');
    insert into public.races (id, jurisdiction, state, chamber, district, year, office_slug) values
      ('${R1}', 'us', 'az', 'lower', '01', 2026, 'house-01'),
      ('00000000-0000-0000-0000-0000000000a2', 'us', 'az', 'lower', '01', 2024, 'house-01'),
      ('00000000-0000-0000-0000-0000000000a3', 'us', 'az', 'upper', null, 2026, 'senate');
    insert into public.candidacies (race_id, person_id, party, status) values
      ('${R1}', '${P1}', 'REP', 'incumbent'),
      ('${R1}', '${P2}', 'DEM', 'challenger'),
      ('${R1}', '${P3}', 'LIB', 'challenger');

    insert into public.committees (id, fec_id, slug, name, committee_type, as_of, source_filing_id) values
      ('00000000-0000-0000-0000-0000000000c2', 'C00000002', 'widget-pac', 'WIDGET WORKERS PAC', 'Q', '2026-12-01', '1'),
      ('00000000-0000-0000-0000-0000000000c3', 'C00000003', 'gadget-pac', 'GADGET PAC', 'Q', '2026-12-01', '1'),
      ('00000000-0000-0000-0000-0000000000c4', 'C00000004', 'outside-group', 'OUTSIDE GROUP', 'O', '2026-12-01', '1');
    insert into public.donors (id, slug, kind, name, committee_id) values
      ('00000000-0000-0000-0000-0000000000d2', 'widget-pac', 'committee', 'WIDGET WORKERS PAC', '00000000-0000-0000-0000-0000000000c2'),
      ('00000000-0000-0000-0000-0000000000d3', 'gadget-pac', 'committee', 'GADGET PAC', '00000000-0000-0000-0000-0000000000c3');
    insert into public.donors (id, slug, kind, name, state) values
      ('00000000-0000-0000-0000-0000000000d9', 'jo-donor', 'individual', 'DONOR, JO', 'az');

    insert into public.recipient_cycle_totals (person_id, cycle, jurisdiction,
        direct_individual, direct_individual_count, direct_pac, direct_pac_count, direct_as_of, direct_filing_id,
        earmarked, earmarked_count, earmarked_as_of, earmarked_filing_id,
        outside_support, outside_support_count, outside_oppose, outside_oppose_count, outside_as_of, outside_filing_id) values
      ('${P1}', 2026, 'us', 4000, 3, 10000, 2, '2026-12-13', '1200', 2000, 2, '2026-12-13', '1201', 7000, 2, 0, 0, '2026-12-19', '1300'),
      ('${P1}', 2024, 'us', 99999, 1, 99999, 1, '2024-12-31', '900', 0, 0, null, null, 0, 0, 0, 0, null, null),
      ('${P2}', 2026, 'us', 500, 1, 1000, 1, '2026-12-10', '2200', 0, 0, null, null, 0, 0, 3000, 1, '2026-12-19', '1301');
    insert into public.recipient_cycle_totals (person_id, cycle, jurisdiction, direct_pac, direct_pac_count, direct_as_of, direct_filing_id) values
      ('${P1}', 2026, 'az', 800, 1, '2026-12-18', 'az-7');

    insert into public.recipient_donor_totals (person_id, donor_id, cycle, jurisdiction, direct, direct_count, earmarked, earmarked_count, as_of, source_filing_id) values
      ('${P1}', '00000000-0000-0000-0000-0000000000d2', 2026, 'us', 5000, 1, 0, 0, '2026-12-13', '1200'),
      ('${P2}', '00000000-0000-0000-0000-0000000000d2', 2026, 'us', 1000, 1, 0, 0, '2026-12-10', '2200'),
      ('${P1}', '00000000-0000-0000-0000-0000000000d3', 2026, 'us', 5000, 1, 0, 0, '2026-12-13', '1200'),
      ('${P1}', '00000000-0000-0000-0000-0000000000d9', 2026, 'us', 1500, 1, 0, 0, '2026-12-13', '1200'),
      ('${P2}', '00000000-0000-0000-0000-0000000000d9', 2026, 'us', 1000, 1, 0, 0, '2026-12-10', '2200');
    insert into public.recipient_state_totals (person_id, cycle, jurisdiction, state, direct, direct_count, earmarked, earmarked_count, as_of, source_filing_id) values
      ('${P1}', 2026, 'us', 'az', 3000, 2, 500, 1, '2026-12-13', '1200'),
      ('${P1}', 2026, 'us', 'ca', 1000, 1, 1500, 1, '2026-12-13', '1201'),
      ('${P1}', 2026, 'us', '', 0, 0, 0, 0, '2026-12-13', '1200');
    insert into public.recipient_spender_totals (person_id, committee_id, cycle, jurisdiction, supports, supports_count, opposes, opposes_count, as_of, source_filing_id) values
      ('${P1}', '00000000-0000-0000-0000-0000000000c4', 2026, 'us', 7000, 2, 0, 0, '2026-12-19', '1300'),
      ('${P2}', '00000000-0000-0000-0000-0000000000c4', 2026, 'us', 0, 0, 3000, 1, '2026-12-19', '1301');
    insert into public.fec_candidate_summaries (person_id, cycle, fec_candidate_id, coverage_end_on, receipts, individual_contributions, committee_contributions, as_of, source_file) values
      ('${P1}', 2026, 'H6ZZ01001', '2026-09-30', 20000, 15000, 5000, '2026-12-19', 'weball26'),
      ('${P1}', 2024, 'H4ZZ01001', '2024-12-31', 88888, 88888, 0, '2024-12-31', 'weball24');
  `)
})

afterAll(async () => {
  await drop()
})

describe('race_record', () => {
  it('returns null for an unknown race', async () => {
    expect(await race_('az', 'house-09', 2026)).toBeNull()
    expect(await race_('az', 'house-01', 2022)).toBeNull()
  })

  it('returns the race, its years and who holds the seat', async () => {
    const r = await race_('AZ', 'HOUSE-01', 2026)
    expect(r.race).toMatchObject({ jurisdiction: 'us', state: 'az', chamber: 'lower', district: '01', year: 2026, office_slug: 'house-01' })
    expect(r.years).toEqual([2026, 2024])
    expect(r.holders).toEqual([expect.objectContaining({ slug: 'avery-lane', party: 'REP', since: '2025-01-03' })])
    expect(r.candidates.map((c: { slug: string }) => c.slug)).toEqual(['avery-lane', 'blake-moss', 'casey-nolan'])
    expect(r.candidates[0]).toMatchObject({ holds_seat: true, status: 'incumbent', party: 'REP' })
    expect(r.candidates[1]).toMatchObject({ holds_seat: false })
  })

  it('gives each candidate per-kind figures for the race year only, with no cross-kind totals', async () => {
    const [a, b, c] = (await race_('az', 'house-01', 2026)).candidates
    expect(a.totals).toMatchObject({
      direct_individual: 4000, direct_pac: 10000, direct_as_of: '2026-12-13', direct_filing_id: '1200',
      earmarked: 2000, earmarked_filing_id: '1201', outside_support: 7000, outside_filing_id: '1300'
    })
    expect(Object.keys(a.totals).filter(k => /total|receipts|sum|person_id|jurisdiction/.test(k))).toEqual([])
    // Federal race: the Arizona state figure and the 2024 cycle are not read.
    expect(a.totals.direct_pac).toBe(10000)
    expect(a.summaries).toEqual([expect.objectContaining({ fec_candidate_id: 'H6ZZ01001', receipts: 20000, source_file: 'weball26' })])
    expect(b.totals).toMatchObject({ outside_oppose: 3000, outside_filing_id: '1301' })
    expect(c.totals).toBeNull()
    expect(c.summaries).toEqual([])
    expect(c.in_state).toBeNull()
  })

  it('splits itemized individual money into the race state and the whole, per kind', async () => {
    const a = (await race_('az', 'house-01', 2026)).candidates[0]
    expect(a.in_state).toMatchObject({ direct: 3000, earmarked: 500, all_direct: 4000, all_earmarked: 2000, unknown_direct: 0, filing_id: '1200' })
  })

  it('lists outside spenders with support and opposition per candidate, kept apart', async () => {
    const { spenders } = await race_('az', 'house-01', 2026)
    expect(spenders).toHaveLength(1)
    expect(spenders[0]).toMatchObject({ slug: 'outside-group', fec_id: 'C00000004' })
    expect(spenders[0].rows).toEqual([
      expect.objectContaining({ slug: 'avery-lane', supports: 7000, opposes: 0, filing_id: '1300' }),
      expect.objectContaining({ slug: 'blake-moss', supports: 0, opposes: 3000, filing_id: '1301' })
    ])
  })

  it('lists committees that gave directly to more than one candidate, and no individuals', async () => {
    const { shared_pacs } = await race_('az', 'house-01', 2026)
    expect(shared_pacs.map((p: { slug: string }) => p.slug)).toEqual(['widget-pac'])
    expect(shared_pacs[0].rows).toEqual([
      expect.objectContaining({ slug: 'avery-lane', direct: 5000 }),
      expect.objectContaining({ slug: 'blake-moss', direct: 1000 })
    ])
    expect(JSON.stringify(shared_pacs)).not.toContain('jo-donor')
  })
})

describe('race_list', () => {
  it('lists a year\'s races with candidate counts and incumbents, optionally for one state', async () => {
    const all = await list(2026, null)
    expect(all.map((r: { office_slug: string }) => r.office_slug)).toEqual(['senate', 'house-01'])
    expect(all[1]).toMatchObject({ candidates: 3, incumbents: [{ slug: 'avery-lane', full_name: 'Avery Lane', party: 'REP' }] })
    expect(await list(2026, 'ca')).toEqual([])
    expect((await list(2024, 'AZ')).map((r: { office_slug: string }) => r.office_slug)).toEqual(['house-01'])
  })
})

describe('election-results job and race_record calls', () => {
  const race = (over: Record<string, unknown> = {}) => ({
    election_name: 'Arizona\'s 1st Congressional District', election_type: 'House of Representatives', election_scope: 'General',
    election_date: '2026-11-03T05:00:00.000Z', province: 'AZ', district: null, is_disputed: false, test_data: false,
    percent_reporting: 99, last_updated: '2026-11-20T18:00:00Z', round: 1,
    candidates: [
      { name: 'Avery Lane', party: 'Republican', winner: true, votes: 200, percent: 52.6 },
      { name: 'Blake Moss', party: 'Democratic', winner: false, votes: 180, percent: 47.4 },
      { name: 'Someone Else', party: 'Green', winner: false, votes: 5, percent: 0.5 }
    ],
    ...over
  })
  const csv = (leader: string) => [
    'state,level,county,contest,candidate,party,votes,pct,contestTotalVotes,precinctsReporting,precinctsTotal,source,sourceUrl,sourceUpdatedAt,fetchedAt',
    `AZ,state,,U.S. Representative - District 1,${leader},REP,200,52,380,1,1,Arizona Secretary of State,https://example.gov/az,2026-11-07T04:01:47Z,2026-11-07T04:32:08+00:00`,
    'AZ,state,,U.S. Representative - District 1,Other Person,DEM,100,48,380,1,1,Arizona Secretary of State,https://example.gov/az,2026-11-07T04:01:47Z,2026-11-07T04:32:08+00:00'
  ].join('\n')

  function stubSources(civic: unknown, stateCsv: string) {
    vi.stubEnv('ELECTION_YEARS', '2026')
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const national = electionResults.NATIONAL_RACES[2026]!
      const list = (election_type: string, region_results: unknown) => JSON.stringify({
        election_type, region_results, election_date: '2026-11-03T05:00:00.000Z', country: 'US'
      })
      const body = url.endsWith(`/race/${national.lower}`)
        ? list('House of Representatives', { 'az-01': { election_id: 77 } })
        : url.endsWith(`/race/${national.upper}`)
          ? list('US Senate', {})
          : url.includes('/race/77?')
            ? JSON.stringify(civic)
            : url.endsWith('/az.csv') ? stateCsv : null
      return body === null ? new Response('missing', { status: 404 }) : new Response(body, { status: 200 })
    }))
  }
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('stores unofficial results and confirms a call that matches the state\'s own leader', async () => {
    stubSources(race(), csv('Avery Lane'))
    const res = await withRun(db, 'election-results', { prepare: electionResults.prepare, load: electionResults.load })
    expect(res).toEqual({ rows: 2, asOf: '2026-11-20' })
    const [a, b, c] = (await race_('az', 'house-01', 2026)).candidates
    expect(a.call).toMatchObject({ source: 'civicapi', source_race_id: '77', votes: 200, winner: true, confirmed: true, result: 'won', as_of: '2026-11-20', unofficial: true, confirm_as_of: '2026-11-07' })
    expect(a.call.confirm_source_url).toContain('/az.csv')
    expect(b.call).toMatchObject({ winner: false, confirmed: true, result: 'lost' })
    // Not matched to anyone in the race: no row, no call.
    expect(c.call).toBeNull()
  })

  it('stores but does not confirm a call the state\'s results disagree with, replacing the earlier rows', async () => {
    stubSources(race(), csv('Blake Moss'))
    await withRun(db, 'election-results', { prepare: electionResults.prepare, load: electionResults.load })
    const [a, b] = (await race_('az', 'house-01', 2026)).candidates
    expect(a.call).toMatchObject({ winner: true, confirmed: false, result: null, confirm_source_url: null })
    expect(b.call).toMatchObject({ confirmed: false, result: null })
  })
})
