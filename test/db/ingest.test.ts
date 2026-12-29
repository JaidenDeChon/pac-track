import type pg from 'pg'
import { parse } from 'yaml'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { loadCommittees, loadLinks, toCommittees, toLinks } from '../../ingest/jobs/fec-committees.ts'
import { loadPeople, toPeople } from '../../ingest/jobs/legislators.ts'
import { withRun } from '../../ingest/lib/db.ts'
import { CCL, CM, LEGISLATORS_CURRENT, LEGISLATORS_HISTORICAL } from '../ingest/fixtures'
import { createTestDb } from './harness'

let db: pg.Client
let drop: () => Promise<void>

const people = () => toPeople(parse(LEGISLATORS_CURRENT), parse(LEGISLATORS_HISTORICAL))
const count = async (table: string) => Number((await db.query(`select count(*) from public.${table}`)).rows[0].count)

beforeAll(async () => {
  ;({ db, drop } = await createTestDb())
  await withRun(db, 'legislators', async d => ({ rows: await loadPeople(d, people()), asOf: '2026-12-16' }))
  await withRun(db, 'fec-committees', async (d) => {
    const rows = await loadCommittees(d, toCommittees(CM, '2026-12-16'))
    return { rows: rows + await loadLinks(d, toLinks(CCL)), asOf: '2026-12-16' }
  })
})

afterAll(async () => {
  await drop?.()
})

describe('legislators ingest', () => {
  it('loads people with unique slugs', async () => {
    const { rows } = await db.query(`
      select p.slug from public.people p join public.person_ids i on i.person_id = p.id and i.scheme = 'bioguide'
      order by i.value`)
    expect(rows.map(r => r.slug)).toEqual(['maria-cantwell', 'recent-former', 'john-smith', 'john-smith-ak'])
  })

  it('loads terms and IDs', async () => {
    expect(await count('terms')).toBe(6)
    expect(await count('person_ids')).toBe(11)
  })

  it('is idempotent and keeps slugs', async () => {
    await db.query(`update public.people set slug = 'maria-cantwell-wa' where slug = 'maria-cantwell'`)
    await withRun(db, 'legislators', async d => ({ rows: await loadPeople(d, people()), asOf: '2026-12-17' }))
    expect(await count('people')).toBe(4)
    expect(await count('terms')).toBe(6)
    const { rows } = await db.query(`select slug from public.people where full_name = 'Maria Cantwell'`)
    expect(rows).toEqual([{ slug: 'maria-cantwell-wa' }])
  })
})

describe('legislators ingest after FEC candidates', () => {
  it('reuses a person first created from FEC filings', async () => {
    await db.query(`
      insert into public.people (id, slug, full_name, last_name) values ('70000000-0000-4000-8000-000000000001', 'pat-new', 'Pat New', 'New');
      insert into public.person_ids (scheme, value, person_id) values ('fec_candidate', 'H6ZZ01001', '70000000-0000-4000-8000-000000000001')`)
    const winner = toPeople(parse(`
- id: { bioguide: N000009, fec: [H6ZZ01001] }
  name: { first: Pat, last: New }
  terms:
  - { type: rep, start: '2027-01-03', end: '2029-01-03', state: ZZ, district: 1, party: Democrat }`), [])
    const before = await count('people')
    await withRun(db, 'legislators', async d => ({ rows: await loadPeople(d, winner), asOf: '2026-12-17' }))
    expect(await count('people')).toBe(before)
    const { rows } = await db.query(`select p.id, p.slug from public.person_ids i join public.people p on p.id = i.person_id where i.value = 'N000009'`)
    expect(rows).toEqual([{ id: '70000000-0000-4000-8000-000000000001', slug: 'pat-new' }])
  })
})

describe('FEC committees ingest', () => {
  it('loads committees with unique slugs and the file date', async () => {
    const { rows } = await db.query(`select fec_id, slug, as_of::text from public.committees order by fec_id`)
    expect(rows).toEqual([
      { fec_id: 'C00000059', slug: 'hallmark-cards-inc-pac-hallpac', as_of: '2026-12-16' },
      { fec_id: 'C00000060', slug: 'hallmark-cards-inc-pac-hallpac-c00000060', as_of: '2026-12-16' },
      { fec_id: 'C00100001', slug: 'cantwell-for-senate', as_of: '2026-12-16' },
      { fec_id: 'C00100002', slug: 'smith-for-congress', as_of: '2026-12-16' }
    ])
  })

  it('links committees to known candidates only', async () => {
    const { rows } = await db.query(`
      select c.fec_id, p.slug, cc.cycle, cc.designation from public.committee_candidates cc
      join public.committees c on c.id = cc.committee_id join public.people p on p.id = cc.person_id
      order by c.fec_id`)
    expect(rows).toEqual([
      { fec_id: 'C00100001', slug: 'maria-cantwell-wa', cycle: 2026, designation: 'P' },
      { fec_id: 'C00100002', slug: 'john-smith', cycle: 2026, designation: 'P' }
    ])
  })

  it('keeps both candidate IDs of a person who ran for two offices with one committee', async () => {
    const candidateIds = async () => (await db.query<{ ids: string[] }>(`
      select fec_candidate_ids as ids from public.committee_candidates cc
      join public.committees c on c.id = cc.committee_id where c.fec_id = 'C00100002'`)).rows.map(r => r.ids)
    expect(await candidateIds()).toEqual([['H6AZ07001']])

    const senateRun = 'S6AZ00999'
    await db.query('begin')
    await db.query(`insert into public.person_ids (scheme, value, person_id)
      select 'fec_candidate', $1, person_id from public.person_ids where value = 'H6AZ07001'`, [senateRun])
    await loadLinks(db, toLinks(`${CCL}\n${senateRun}|2026|2026|C00100002|S|P|6`))
    expect(await candidateIds()).toEqual([['H6AZ07001', senateRun]])
    await db.query('rollback')
  })
})

describe('ingest runs', () => {
  it('records successes and rolls back failures', async () => {
    await expect(withRun(db, 'broken', async (d) => {
      await d.query(`delete from public.committee_candidates`)
      throw new Error('boom')
    })).rejects.toThrow('boom')
    expect(await count('committee_candidates')).toBe(2)
    const { rows } = await db.query(`select source, status, error from public.ingest_runs order by id`)
    expect(rows).toEqual([
      { source: 'legislators', status: 'succeeded', error: null },
      { source: 'fec-committees', status: 'succeeded', error: null },
      { source: 'legislators', status: 'succeeded', error: null },
      { source: 'legislators', status: 'succeeded', error: null },
      { source: 'broken', status: 'failed', error: 'boom' }
    ])
  })
})
