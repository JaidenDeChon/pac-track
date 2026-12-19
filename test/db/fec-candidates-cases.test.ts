import { zipSync } from 'fflate'
import type pg from 'pg'
import { parse } from 'yaml'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { loadCandidates, type LoadResult } from '../../ingest/jobs/fec-candidates.ts'
import { loadPeople, toPeople } from '../../ingest/jobs/legislators.ts'
import { withRun } from '../../ingest/lib/db.ts'
import { unzipText } from '../../ingest/lib/fec.ts'
import { createTestDb } from './harness'

// Former members filing under new IDs, a namesake son, a retiring member, a
// special-election winner and Senate specials. People are made up.
const CURRENT = `
- id: { bioguide: T000001, fec: [H4TX10001] }
  name: { first: Mike, last: Tall }
  terms:
  - { type: rep, start: '2025-01-03', end: '2027-01-03', state: TX, district: 10, party: Republican }
- id: { bioguide: W000001, fec: [H6VA11001] }
  name: { first: James, last: Walk }
  terms:
  - { type: rep, start: '2025-09-10', end: '2027-01-03', state: VA, district: 11, party: Democrat }
- id: { bioguide: A000001 }
  name: { first: Alpha, last: Ohio }
  terms:
  - { type: sen, start: '2019-01-03', end: '2025-01-03', state: OH, party: Democrat }
  - { type: sen, start: '2025-01-03', end: '2031-01-03', state: OH, party: Republican }
- id: { bioguide: B000001, fec: [S6OH00011] }
  name: { first: Beta, last: Appointee }
  terms:
  - { type: sen, start: '2025-01-21', end: '2026-12-15', state: OH, party: Republican }
- id: { bioguide: G000001, fec: [S0GA00001] }
  name: { first: Gamma, last: Georgia }
  terms:
  - { type: sen, start: '2021-01-03', end: '2027-01-03', state: GA, party: Democrat }
- id: { bioguide: G000002 }
  name: { first: Delta, last: Georgia }
  terms:
  - { type: sen, start: '2023-01-03', end: '2029-01-03', state: GA, party: Democrat }
`
const HISTORICAL = `
- id: { bioguide: O000002 }
  name: { first: Omega, last: Ohio }
  terms:
  - { type: sen, start: '2017-01-03', end: '2023-01-03', state: OH, party: Republican }
- id: { bioguide: Q000001, fec: [H8CA12001] }
  name: { first: Rosa, last: Quill }
  terms:
  - { type: rep, start: '2019-01-03', end: '2025-01-03', state: CA, district: 12, party: Democrat }
- id: { bioguide: V000001, fec: [H6MI13001] }
  name: { first: Quentin, last: Vance, suffix: Jr. }
  terms:
  - { type: rep, start: '2013-01-03', end: '2017-12-05', state: MI, district: 13, party: Democrat }
- id: { bioguide: P000001, fec: [H0NV04001] }
  name: { first: Pat, last: Prior }
  terms:
  - { type: rep, start: '2015-01-03', end: '2017-01-03', state: NV, district: 4, party: Republican }
`

const ROWS = [
  // Bulk names with accents: one row's bytes are UTF-8, the other's Latin-1 (see CN).
  'H6NY04011|SOLAGES, CARRIÉ|DEM|2026|NY|H|04|C|N||||VALLEY STREAM|NY|11580',
  'H6NM03011|PEÑA, JOSÉ|DEM|2026|NM|H|03|C|N||||SANTA FE|NM|87501',
  // Former member, Senate run under an ID congress-legislators does not list.
  'S6CA00011|QUILL, ROSA|DEM|2026|CA|S|00|O|C||||OAKLAND|CA|94603',
  'S6CA00029|OTHER, ANNE|REP|2026|CA|S|00|O|C||||FRESNO|CA|93650',
  // The member's own row (with Jr.) and his son's (without).
  'H6MI13001|VANCE, QUENTIN JR.|DEM|2018|MI|H|13|I|P||||DETROIT|MI|48221',
  'H2MI13011|VANCE, QUENTIN|DEM|2026|MI|H|13|O|C||||DETROIT|MI|48221',
  'H2MI13029|OTHER, BEN|DEM|2026|MI|H|13|O|C||||DETROIT|MI|48222',
  // Former member already duplicated by an earlier run (see beforeAll).
  'H8NV04011|PRIOR, PAT|REP|2026|NV|H|04|O|C||||LAS VEGAS|NV|89101',
  'H6NV04029|OTHER, CAL|DEM|2026|NV|H|04|O|C||||LAS VEGAS|NV|89102',
  // Retiring: still I/C, other filers mark the seat open.
  'H4TX10001|TALL, MIKE|REP|2026|TX|H|10|I|C||||AUSTIN|TX|78701',
  'H6TX10011|NEW, DANA|REP|2026|TX|H|10|O|C||||AUSTIN|TX|78702',
  'H6TX10029|NEW, ELI|DEM|2026|TX|H|10|O|C||||AUSTIN|TX|78703',
  // Special-election winner (term began 2025-09-10): her row moved to 2026, where
  // filers from the special still mark the seat open.
  'H6VA11001|WALK, JAMES|DEM|2026|VA|H|11|I|C||||FAIRFAX|VA|22030',
  'H6VA11011|LOSER, ONE|REP|2025|VA|H|11|O|C||||FAIRFAX|VA|22031',
  'H6VA11029|LOSER, TWO|DEM|2025|VA|H|11|O|C||||FAIRFAX|VA|22032',
  'H6VA11037|LATE, THREE|REP|2026|VA|H|11|O|C||||FAIRFAX|VA|22033',
  'H6VA11045|LATE, FOUR|IND|2026|VA|H|11|O|C||||FAIRFAX|VA|22034',
  // Ohio: neither seat is up for its regular election in 2026, so this is a special.
  'S6OH00011|APPOINTEE, BETA|REP|2026|OH|S|00|I|C||||COLUMBUS|OH|43215',
  'S6OH00029|RIVAL, ZED|DEM|2026|OH|S|00|C|C||||COLUMBUS|OH|43216',
  // Georgia: a seat is up for its regular election.
  'S0GA00001|GEORGIA, GAMMA|DEM|2026|GA|S|00|I|C||||ATLANTA|GA|30301',
  'S6GA00011|RIVAL, YAN|REP|2026|GA|S|00|C|C||||ATLANTA|GA|30302'
]
// The cn file as the job reads it: zipped bytes, decoded by unzipText.
const CN = unzipText(zipSync({
  'cn.txt': new Uint8Array(ROWS.flatMap(r => [...Buffer.from(`${r}\n`, r.startsWith('H6NM03011') ? 'latin1' : 'utf8')]))
}))

let db: pg.Client
let drop: () => Promise<void>
let first: LoadResult
let dupId: string
let memberId: string
const TODAY = '2026-12-17'

const load = async (text = CN) => {
  let result!: LoadResult
  await withRun(db, 'fec-candidates', async (d) => {
    ;[result] = await loadCandidates(d, [{ cycle: 2026, text }], TODAY)
    return { rows: 1, asOf: TODAY }
  })
  return result
}
const candidacies = async (where = 'true') => (await db.query(`
  select r.state || '/' || r.office_slug || '/' || r.year as race, p.slug, c.status, c.result
  from public.candidacies c join public.races r on r.id = c.race_id join public.people p on p.id = c.person_id
  where ${where} order by (r.state || '/' || r.office_slug || '/' || r.year) collate "C", p.slug collate "C"`)).rows
const personOf = async (candId: string) => (await db.query(`
  select p.id, p.slug, exists (select 1 from public.person_ids b where b.person_id = p.id and b.scheme = 'bioguide') as member
  from public.person_ids i join public.people p on p.id = i.person_id
  where i.scheme = 'fec_candidate' and i.value = $1`, [candId])).rows[0]

beforeAll(async () => {
  ;({ db, drop } = await createTestDb())
  await withRun(db, 'legislators', async d => ({
    rows: await loadPeople(d, toPeople(parse(CURRENT), parse(HISTORICAL))),
    asOf: '2026-12-16'
  }))
  memberId = (await personOf('H0NV04001')).id

  // An earlier run made an FEC-only person for Pat Prior's new ID, with a
  // candidacy, a committee and totals; the member has rows under the same keys.
  ;({ rows: [{ id: dupId }] } = await db.query(`
    insert into public.people (slug, full_name, first_name, last_name) values ('pat-prior-nv', 'Pat Prior', 'Pat', 'Prior') returning id`))
  await db.query(`insert into public.person_ids (scheme, value, person_id) values ('fec_candidate', 'H8NV04011', $1)`, [dupId])
  const { rows: [race] } = await db.query(`
    insert into public.races (jurisdiction, state, chamber, district, year, office_slug)
    values ('us', 'nv', 'lower', '04', 2026, 'house-04') returning id`)
  await db.query(`insert into public.candidacies (race_id, person_id, status) values ($1, $2, 'open_seat'), ($1, $3, 'challenger')`,
    [race.id, dupId, memberId])
  const { rows: committees } = await db.query(`
    insert into public.committees (fec_id, slug, name, as_of, source_filing_id)
    values ('C00000001', 'prior-for-nevada', 'Prior for Nevada', '2026-12-16', 'FEC-1'),
      ('C00000002', 'prior-victory-fund', 'Prior Victory Fund', '2026-12-16', 'FEC-1') returning id`)
  await db.query(`
    insert into public.committee_candidates (committee_id, person_id, cycle, designation)
    values ($1, $3, 2026, 'P'), ($2, $3, 2026, 'A'), ($1, $4, 2026, 'P')`, [committees[0].id, committees[1].id, dupId, memberId])
  await db.query(`
    insert into public.recipient_cycle_totals (person_id, cycle, direct_individual, direct_as_of, direct_filing_id)
    values ($1, 2026, 100, '2026-12-16', 'FEC-2'), ($1, 2024, 50, '2026-12-16', 'FEC-3'), ($2, 2026, 7, '2026-12-16', 'FEC-4')`,
  [dupId, memberId])

  // An earlier run put Ohio's 2026 Senate race under the regular key.
  const { rows: [oh] } = await db.query(`
    insert into public.races (jurisdiction, state, chamber, year, office_slug) values ('us', 'oh', 'upper', 2026, 'senate') returning id`)
  await db.query(`
    insert into public.candidacies (race_id, person_id, status)
    select $1, person_id, 'incumbent' from public.person_ids where scheme = 'fec_candidate' and value = 'S6OH00011'`, [oh.id])

  first = await load()
})

afterAll(async () => {
  await drop?.()
})

describe('FEC candidates: members, retirements and specials', () => {
  it('merges an FEC-only duplicate into the member, moving its references', async () => {
    expect(first.merged).toEqual(['pat-prior-nv -> pat-prior'])
    expect((await db.query('select 1 from public.people where id = $1', [dupId])).rowCount).toBe(0)
    expect(await personOf('H8NV04011')).toMatchObject({ slug: 'pat-prior', member: true })
    const { rows: links } = await db.query(`
      select c.slug, cc.designation from public.committee_candidates cc join public.committees c on c.id = cc.committee_id
      where cc.person_id = $1 order by 1`, [memberId])
    expect(links).toEqual([{ slug: 'prior-for-nevada', designation: 'P' }, { slug: 'prior-victory-fund', designation: 'A' }])
    // The duplicate's 2026 totals collided with the member's and were dropped; its 2024 totals moved.
    const { rows: totals } = await db.query(`
      select cycle, direct_individual::float as amount, direct_filing_id from public.recipient_cycle_totals
      where person_id = $1 order by cycle`, [memberId])
    expect(totals).toEqual([
      { cycle: 2024, amount: 50, direct_filing_id: 'FEC-3' },
      { cycle: 2026, amount: 7, direct_filing_id: 'FEC-4' }
    ])
    expect(await candidacies(`r.state = 'nv'`)).toEqual([
      { race: 'nv/house-04/2026', slug: 'cal-other', status: 'open_seat', result: null },
      { race: 'nv/house-04/2026', slug: 'pat-prior', status: 'open_seat', result: null }
    ])
  })

  it('joins a former member\'s new ID to the member instead of creating a person', async () => {
    expect(first.joinedMembers).toBe(1)
    expect(await personOf('S6CA00011')).toMatchObject({ slug: 'rosa-quill', member: true })
    expect((await db.query(`select 1 from public.people where slug like 'rosa-quill-%'`)).rowCount).toBe(0)
  })

  it('keeps a namesake son apart from the member', async () => {
    expect(await personOf('H2MI13011')).toMatchObject({ slug: 'quentin-vance-mi', member: false })
    expect(await personOf('H6MI13001')).toMatchObject({ slug: 'quentin-vance', member: true })
  })

  it('leaves out a retiring member but keeps a special-election winner running', async () => {
    expect(first.retiring).toBe(1)
    expect(await candidacies(`r.state = 'tx'`)).toEqual([
      { race: 'tx/house-10/2026', slug: 'dana-new', status: 'open_seat', result: null },
      { race: 'tx/house-10/2026', slug: 'eli-new', status: 'open_seat', result: null }
    ])
    expect((await candidacies(`r.state = 'va' and r.year = 2026`)).find(c => c.slug === 'james-walk'))
      .toMatchObject({ status: 'incumbent' })
  })

  it('keeps a special-election winner in the special, under its own key', async () => {
    expect(first.specialWinners).toBe(1)
    expect(await candidacies(`r.state = 'va' and r.year = 2025`)).toEqual([
      { race: 'va/house-11-special/2025', slug: 'james-walk', status: 'open_seat', result: 'won' },
      { race: 'va/house-11-special/2025', slug: 'one-loser', status: 'open_seat', result: null },
      { race: 'va/house-11-special/2025', slug: 'two-loser', status: 'open_seat', result: null }
    ])
  })

  it('puts a Senate race in a year neither seat is regularly up in a special race', async () => {
    const { rows } = await db.query(`
      select state, office_slug, year, election_type from public.races where chamber = 'upper' order by state`)
    expect(rows).toEqual([
      { state: 'ca', office_slug: 'senate', year: 2026, election_type: 'general' },
      { state: 'ga', office_slug: 'senate', year: 2026, election_type: 'general' },
      { state: 'oh', office_slug: 'senate-special', year: 2026, election_type: 'special' }
    ])
    // The old regular-keyed Ohio race lost its candidacies and was deleted.
    expect(first.emptyRaces).toBe(1)
    expect(await candidacies(`r.state = 'oh'`)).toEqual([
      { race: 'oh/senate-special/2026', slug: 'beta-appointee', status: 'incumbent', result: null },
      { race: 'oh/senate-special/2026', slug: 'zed-rival', status: 'challenger', result: null }
    ])
  })

  it('stores names read as UTF-8 where valid and as Latin-1 otherwise', async () => {
    const { rows } = await db.query(`
      select i.value, p.slug, p.full_name from public.person_ids i join public.people p on p.id = i.person_id
      where i.value in ('H6NY04011', 'H6NM03011') order by 1`)
    expect(rows).toEqual([
      { value: 'H6NM03011', slug: 'jose-pena', full_name: 'José Peña' },
      { value: 'H6NY04011', slug: 'carrie-solages', full_name: 'Carrié Solages' }
    ])
  })

  it('is idempotent', async () => {
    const before = await candidacies()
    const again = await load()
    expect(again).toMatchObject({ merged: [], joinedMembers: 0, peopleCreated: 0, removed: 0, emptyRaces: 0 })
    expect(await candidacies()).toEqual(before)
  })

  it('keeps a special candidacy when the candidate files for the seat\'s next election', async () => {
    await load(CN.replace('H6VA11011|LOSER, ONE|REP|2025|VA|H|11|O|C', 'H6VA11011|LOSER, ONE|REP|2026|VA|H|11|O|C'))
    const races = (await candidacies(`p.slug = 'one-loser'`)).map(c => c.race)
    expect(races).toEqual(['va/house-11-special/2025', 'va/house-11/2026'])
  })

  it('requires special races to carry the special office slug', async () => {
    await expect(db.query(`
      insert into public.races (jurisdiction, state, chamber, district, year, election_type, office_slug)
      values ('us', 'va', 'lower', '11', 2024, 'special', 'house-11')`)).rejects.toThrow(/races_special_office_slug/)
  })
})
