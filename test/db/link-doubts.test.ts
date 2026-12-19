import type pg from 'pg'
import { parse } from 'yaml'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { loadCandidates, partyDoubtNote, THIN_EVIDENCE } from '../../ingest/jobs/fec-candidates.ts'
import { loadPeople, toPeople } from '../../ingest/jobs/legislators.ts'
import { withRun } from '../../ingest/lib/db.ts'
import { createTestDb } from './harness'

// A Democratic member with a Republican namesake in the same state, and a
// former member joined from the hand-checked list on thin evidence. The
// namesake is made up; the thin-evidence entry uses its listed IDs.
const CURRENT = `
- id: { bioguide: F000001, fec: [H2CA36001] }
  name: { first: Nora, last: Field }
  terms:
  - { type: rep, start: '2023-01-03', end: '2027-01-03', state: CA, district: 36, party: Democrat }
`
const HISTORICAL = `
- id: { bioguide: M001148 }
  name: { first: Kendrick, last: Meek }
  terms:
  - { type: rep, start: '2003-01-07', end: '2011-01-03', state: FL, district: 17, party: Democrat }
`
const ROWS = [
  'H2CA36001|FIELD, NORA|DEM|2026|CA|H|36|I|C||||PALM DESERT|CA|92260',
  // Same name, same state, the other major party: grouped with the member.
  'H0CA36011|FIELD, NORA|REP|2020|CA|H|36|C|C||||INDIO|CA|92201',
  'H6FL24111|MEEK, KENDRICK|DEM|2026|FL|H|24|C|C||||MIAMI|FL|33101'
]
const TODAY = '2026-12-17'

let db: pg.Client
let drop: () => Promise<void>

const load = (rows = ROWS) => withRun(db, 'fec-candidates', async (d) => {
  await loadCandidates(d, [{ cycle: 2026, text: rows.join('\n') }], TODAY)
  return { rows: 1, asOf: TODAY }
})
const doubts = async () => (await db.query(`
  select d.value, p.slug, d.reason, d.note, d.status, d.as_of::text
  from public.link_doubts d join public.people p on p.id = d.person_id
  order by d.value collate "C", d.reason collate "C"`)).rows

beforeAll(async () => {
  ;({ db, drop } = await createTestDb())
  await withRun(db, 'legislators', async d => ({
    rows: await loadPeople(d, toPeople(parse(CURRENT), parse(HISTORICAL))),
    asOf: '2026-12-16'
  }))
  await load()
})

afterAll(async () => {
  await drop()
})

describe('link doubts', () => {
  it('keeps each link and records what is doubtful about it, for the person\'s page', async () => {
    expect(await doubts()).toEqual([
      {
        value: 'H0CA36011', slug: 'nora-field', reason: 'party_differs',
        note: partyDoubtNote('H0CA36011', 'REP', 'DEM'), status: 'open', as_of: TODAY
      },
      {
        value: 'H6FL24111', slug: 'kendrick-meek', reason: 'listed_on_thin_evidence',
        note: THIN_EVIDENCE.H6FL24111, status: 'open', as_of: TODAY
      }
    ])
    expect(partyDoubtNote('H0CA36011', 'REP', 'DEM')).toBe('FEC filing H0CA36011 lists the Republican Party, while this person\'s '
      + 'other records list the Democratic Party. It may belong to someone else with the same name.')
    const { rows } = await db.query(`
      select array_agg(i.value order by i.value) as ids from public.person_ids i join public.people p on p.id = i.person_id
      where p.slug = 'nora-field' and i.scheme = 'fec_candidate'`)
    expect(rows[0].ids).toEqual(['H0CA36011', 'H2CA36001'])
  })

  it('leaves a doubt an admin settled as it is, and clears an open one that no longer applies', async () => {
    await db.query(`update public.link_doubts set status = 'confirmed', reviewed_on = '2026-12-18' where value = 'H6FL24111'`)
    await load(ROWS.map(r => r.replace('|REP|2020|', '|DEM|2020|')))
    expect(await doubts()).toEqual([
      expect.objectContaining({ value: 'H6FL24111', status: 'confirmed', reason: 'listed_on_thin_evidence' })
    ])
  })

  it('lets anyone read doubts and only admins settle them', async () => {
    await db.query('begin')
    try {
      await db.query('set local role anon')
      expect((await db.query('select value from public.link_doubts')).rows).toHaveLength(1)
      await expect(db.query(`update public.link_doubts set status = 'wrong'`)).rejects.toThrow()
    } finally {
      await db.query('rollback')
    }
  })
})
