import type pg from 'pg'
import { parse } from 'yaml'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { loadCandidates, type LoadResult } from '../../ingest/jobs/fec-candidates.ts'
import { loadCommittees, loadLinks, toCommittees, toLinks } from '../../ingest/jobs/fec-committees.ts'
import { loadPeople, toPeople } from '../../ingest/jobs/legislators.ts'
import { withRun } from '../../ingest/lib/db.ts'
import { CN } from '../ingest/fec-candidates.fixtures'
import { CCL, CM, LEGISLATORS_CURRENT, LEGISLATORS_HISTORICAL } from '../ingest/fixtures'
import { createTestDb } from './harness'

let db: pg.Client
let drop: () => Promise<void>
let first: LoadResult[]
let last: LoadResult[]
// Incumbency is checked on election day or this date, whichever is earlier.
const TODAY = '2026-12-17'

const count = async (table: string) => Number((await db.query(`select count(*) from public.${table}`)).rows[0].count)
const load = (text = CN, cycle = 2026) =>
  withRun(db, 'fec-candidates', async (d) => {
    last = await loadCandidates(d, [{ cycle, text }], TODAY)
    return { rows: last.length, asOf: TODAY }
  }).then(() => undefined)

const candidacies = async () => (await db.query(`
  select r.state, r.office_slug, r.year, p.slug, c.party, c.status, c.on_ballot
  from public.candidacies c join public.races r on r.id = c.race_id join public.people p on p.id = c.person_id
  order by r.state, r.office_slug, r.year, p.slug`)).rows

beforeAll(async () => {
  ;({ db, drop } = await createTestDb())
  await withRun(db, 'legislators', async d => ({
    rows: await loadPeople(d, toPeople(parse(LEGISLATORS_CURRENT), parse(LEGISLATORS_HISTORICAL))),
    asOf: '2026-12-16'
  }))
  await withRun(db, 'fec-candidates', async (d) => {
    first = await loadCandidates(d, [{ cycle: 2026, text: CN }], TODAY)
    return { rows: first.length, asOf: TODAY }
  })
})

afterAll(async () => {
  await drop?.()
})

describe('FEC candidates ingest', () => {
  it('creates people for new FEC IDs only, with unique slugs', async () => {
    expect(first[0]).toMatchObject({
      cycle: 2026, peopleCreated: 13, races: 5, candidacies: 12, staleIncumbents: 0, unconfirmedIncumbents: 2, removed: 0,
      merged: [], joinedMembers: 0, retiring: 0, specialWinners: 0, emptyRaces: 0
    })
    expect(await count('people')).toBe(17)
    const { rows } = await db.query(`
      select p.slug, p.full_name, p.first_name, p.last_name, p.suffix, p.nickname,
        array_agg(i.value order by i.value) as ids
      from public.people p join public.person_ids i on i.person_id = p.id and i.scheme = 'fec_candidate'
      where not exists (select 1 from public.person_ids b where b.person_id = p.id and b.scheme = 'bioguide')
      group by p.id order by p.slug`)
    expect(rows.map(r => [r.slug, r.ids.join(',')])).toEqual([
      ['angus-mcdonald', 'S6AZ00011'],
      ['ann-blue', 'H6NY01011'],
      ['candidate-old', 'H2NY02011'],
      ['carlos-lopez', 'H6AZ07052'],
      ['georgia-peach', 'S8GA00180'],
      ['jane-doe', 'H6AZ07011,H6AZ07029'],
      ['john-smith-ak-at-large', 'H6AK00011'],
      ['maria-valdez', 'H6AZ07045'],
      ['nicole-mckay', 'H6AK00029'],
      ['paddy-obrien', 'H6AZ07037'],
      ['richard-roe', 'H6GA00011'],
      ['robert-macdonald', 'S6WA00011'],
      ['senator-state', 'H6AK00037']
    ])
    expect(rows.find(r => r.slug === 'paddy-obrien')).toMatchObject({
      full_name: 'Patrick O\'Brien, Jr.', first_name: 'Patrick', last_name: 'O\'Brien', suffix: 'Jr.', nickname: 'Paddy'
    })
  })

  it('keeps names and IDs of people loaded from legislators', async () => {
    const { rows } = await db.query(`
      select p.slug, p.full_name from public.people p join public.person_ids i on i.person_id = p.id
      where i.scheme = 'fec_candidate' and i.value in ('H6AZ07001', 'H2NY01001', 'S8WA00194') order by p.slug`)
    expect(rows).toEqual([
      { slug: 'john-smith', full_name: 'John Smith' },
      { slug: 'maria-cantwell', full_name: 'Maria Cantwell' },
      { slug: 'recent-former', full_name: 'Recent Q Former, Jr.' }
    ])
  })

  it('loads races and candidacies with unknown ballot status', async () => {
    const { rows: races } = await db.query(`
      select state, chamber, district, year, election_type, office_slug from public.races order by state, office_slug, year`)
    expect(races).toEqual([
      { state: 'ak', chamber: 'lower', district: 'at-large', year: 2026, election_type: 'general', office_slug: 'house-at-large' },
      { state: 'az', chamber: 'lower', district: '07', year: 2026, election_type: 'general', office_slug: 'house-07' },
      { state: 'az', chamber: 'lower', district: '07', year: 2025, election_type: 'special', office_slug: 'house-07-special' },
      { state: 'ny', chamber: 'lower', district: '01', year: 2026, election_type: 'general', office_slug: 'house-01' },
      { state: 'wa', chamber: 'upper', district: null, year: 2026, election_type: 'general', office_slug: 'senate' }
    ])
    expect(await candidacies()).toEqual([
      { state: 'ak', office_slug: 'house-at-large', year: 2026, slug: 'john-smith-ak-at-large', party: 'NNE', status: 'challenger', on_ballot: null },
      { state: 'ak', office_slug: 'house-at-large', year: 2026, slug: 'nicole-mckay', party: 'DEM', status: 'challenger', on_ballot: null },
      // FEC marks a non-member incumbent: not confirmed by the legislators data.
      { state: 'ak', office_slug: 'house-at-large', year: 2026, slug: 'senator-state', party: 'REP', status: 'challenger', on_ballot: null },
      { state: 'az', office_slug: 'house-07', year: 2026, slug: 'jane-doe', party: 'DEM', status: 'challenger', on_ballot: null },
      { state: 'az', office_slug: 'house-07', year: 2026, slug: 'john-smith', party: 'REP', status: 'incumbent', on_ballot: null },
      { state: 'az', office_slug: 'house-07', year: 2026, slug: 'paddy-obrien', party: null, status: 'challenger', on_ballot: null },
      { state: 'az', office_slug: 'house-07-special', year: 2025, slug: 'carlos-lopez', party: 'REP', status: 'open_seat', on_ballot: null },
      { state: 'az', office_slug: 'house-07-special', year: 2025, slug: 'maria-valdez', party: 'DEM', status: 'open_seat', on_ballot: null },
      { state: 'ny', office_slug: 'house-01', year: 2026, slug: 'ann-blue', party: 'REP', status: 'challenger', on_ballot: null },
      // Recent Former left the House in 2023 and is running again; the FEC row still says incumbent.
      { state: 'ny', office_slug: 'house-01', year: 2026, slug: 'recent-former', party: 'DEM', status: 'challenger', on_ballot: null },
      { state: 'wa', office_slug: 'senate', year: 2026, slug: 'maria-cantwell', party: 'DEM', status: 'incumbent', on_ballot: null },
      { state: 'wa', office_slug: 'senate', year: 2026, slug: 'robert-macdonald', party: 'REP', status: 'challenger', on_ballot: null }
    ])
  })

  it('is idempotent and keeps slugs', async () => {
    await db.query(`update public.people set slug = 'jane-marie-doe' where slug = 'jane-doe'`)
    const before = await candidacies()
    await load()
    expect(await count('people')).toBe(17)
    expect(await count('person_ids')).toBe(25)
    expect(await count('races')).toBe(5)
    expect(await candidacies()).toEqual(before)
    expect(before.some(c => c.slug === 'jane-marie-doe')).toBe(true)
  })

  it('leaves out members marked incumbent who left office during the cycle', async () => {
    await db.query(`
      update public.terms t set end_date = '2025-06-01' from public.person_ids i
      where i.person_id = t.person_id and i.scheme = 'bioguide' and i.value = 'R000001'`)
    await load()
    expect(last[0]).toMatchObject({ staleIncumbents: 1, unconfirmedIncumbents: 1, removed: 1 })
    expect((await candidacies()).some(c => c.slug === 'recent-former')).toBe(false)
  })

  it('removes candidacies the file no longer lists and renames FEC-only people', async () => {
    const next = CN
      .replace('H6AZ07037|O\'BRIEN, PATRICK "PADDY" JR|W|2026', 'H6AZ07037|O\'BRIEN, PATRICK "PADDY" JR|W|2028')
      .replace('MCKAY, NICOLE', 'MCKAY-HART, NICOLE')
    await load(next)
    const rows = await candidacies()
    expect(rows.some(c => c.slug === 'paddy-obrien')).toBe(false)
    expect(rows).toHaveLength(10)
    const { rows: renamed } = await db.query(`select slug, full_name from public.people where slug = 'nicole-mckay'`)
    expect(renamed).toEqual([{ slug: 'nicole-mckay', full_name: 'Nicole McKay-Hart' }])
  })

  it('joins a filer\'s new ID to the same person in a later run', async () => {
    // Her House ID is not in this file; the new Senate ID matches her name and state.
    const next = CN
      .split('\n').filter(line => !line.startsWith('H6AK00029')).join('\n')
      .concat('\nS6AK00029|MCKAY-HART, NICOLE|DEM|2026|AK|S|00|C|N||||SITKA|AK|99835')
    await load(next)
    const { rows } = await db.query(`
      select p.slug, array_agg(i.value order by i.value) as ids from public.people p
      join public.person_ids i on i.person_id = p.id where p.last_name like 'McKay%' group by p.slug`)
    expect(rows).toEqual([{ slug: 'nicole-mckay', ids: ['H6AK00029', 'S6AK00029'] }])
  })

  it('links committees to candidates it created', async () => {
    await withRun(db, 'fec-committees', async (d) => {
      await loadCommittees(d, toCommittees(CM, '2026-12-16'))
      return { rows: await loadLinks(d, toLinks(CCL)), asOf: '2026-12-16' }
    })
    expect(await count('committee_candidates')).toBe(2)
  })
})
