import type pg from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { load, prepare } from '../../ingest/jobs/donor-resolution.ts'
import { withRun } from '../../ingest/lib/db.ts'
import { createTestDb } from './harness'

// Made-up donors. Jane Doe is filed under two ZIP codes in Tempe (two records,
// merged by the rules); "Doe, J" at Acme waits for review; Jane B. Doe would
// match the first record but conflicts with Jane M. Doe; John Roe and John
// Roe Jr. may be father and son, so they wait for review.
const ADMIN = '00000000-0000-4000-8000-000000000001'
const P1 = '30000000-0000-4000-8000-000000000001'
const P2 = '30000000-0000-4000-8000-000000000002'
const D = (n: number) => `70000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const AS_OF = '2026-12-14'

let db: pg.Client
let drop: () => Promise<void>

const run = () => withRun(db, 'donor-resolution', { prepare, load })

async function as<T>(role: 'anon' | 'authenticated', sub: string | null, fn: () => Promise<T>, commit = false): Promise<T> {
  await db.query('begin')
  try {
    await db.query(`set local role ${role}`)
    if (sub) await db.query(`select set_config('request.jwt.claim.sub', $1, true)`, [sub])
    const out = await fn()
    await db.query(commit ? 'commit' : 'rollback')
    return out
  } catch (error) {
    await db.query('rollback')
    throw error
  }
}

const matches = async () => (await db.query(`
  select donor_a, donor_b, status, confidence::float as confidence, method
  from public.donor_matches order by donor_a, donor_b`)).rows
const canonical = async () => (await db.query(`select donor_id, canonical_id from public.donor_canonical order by donor_id`)).rows
const events = async (a: string, b: string) => (await db.query(`
  select e.event, e.from_status, e.to_status, e.actor_kind, e.actor_name
  from public.donor_match_events e join public.donor_matches m on m.id = e.match_id
  where m.donor_a = $1 and m.donor_b = $2 order by e.id`, [a, b])).rows
const matchId = async (a: string, b: string) => (await db.query(
  `select id from public.donor_matches where donor_a = $1 and donor_b = $2`, [a, b])).rows[0]!.id as string

beforeAll(async () => {
  ;({ db, drop } = await createTestDb())
  await db.query(`insert into auth.users (id) values ($1)`, [ADMIN])
  await db.query(`insert into public.admins (user_id, display_name, role) values ($1, 'Maintainer', 'maintainer')`, [ADMIN])
  await db.query(`
    insert into public.people (id, slug, full_name, last_name) values
      ($1, 'nora-field', 'Nora Field', 'Field'), ($2, 'ann-hall', 'Ann Hall', 'Hall')`, [P1, P2])
  // created_at decides each group's canonical record: the oldest.
  await db.query(`
    insert into public.donors (id, slug, kind, name, employer, occupation, city, state, source_key, created_at) values
      ('${D(1)}', 'jane-doe', 'individual', 'DOE, JANE', 'ACME CORP', 'ENGINEER', 'TEMPE', 'az', 'fec-indiv:1', '2026-12-01'),
      ('${D(2)}', 'jane-doe-az', 'individual', 'DOE, JANE M.', 'Acme', 'ENGINEER', 'Tempe', 'az', 'fec-indiv:2', '2026-12-02'),
      ('${D(3)}', 'j-doe', 'individual', 'DOE, J', 'ACME INC', null, 'TEMPE', 'az', 'fec-indiv:3', '2026-12-03'),
      ('${D(4)}', 'jane-b-doe', 'individual', 'DOE, JANE B', 'ACME', 'ENGINEER', 'TEMPE', 'az', 'fec-indiv:4', '2026-12-04'),
      ('${D(5)}', 'john-roe-jr', 'individual', 'ROE, JOHN JR', 'GLOBEX', null, 'MESA', 'az', 'fec-indiv:5', '2026-12-05'),
      ('${D(6)}', 'john-roe', 'individual', 'ROE, JOHN', 'GLOBEX', null, 'MESA', 'az', 'fec-indiv:6', '2026-12-06'),
      ('${D(7)}', 'jane-doe-ca', 'individual', 'DOE, JANE', 'ACME', 'ENGINEER', 'TEMPE', 'ca', 'fec-indiv:7', '2026-12-07')`)
  await db.query(`
    insert into public.recipient_donor_totals (person_id, donor_id, cycle, direct, direct_count, earmarked, earmarked_count,
      first_on, last_on, as_of, source_filing_id) values
      ($1, '${D(1)}', 2026, 1500, 2, 0, 0, '2025-03-01', '2025-06-01', $3, '1849570'),
      ($1, '${D(2)}', 2026, 0, 0, 1200, 3, '2025-02-01', '2025-09-01', $3, '1912345'),
      ($2, '${D(2)}', 2026, 2000, 1, 0, 0, '2025-04-01', '2025-04-01', $3, '1850000'),
      ($1, '${D(3)}', 2026, 1000, 1, 0, 0, '2025-05-01', '2025-05-01', $3, '1849999')`, [P1, P2, AS_OF])
  await run()
})

afterAll(async () => {
  await drop()
})

describe('donor resolution job', () => {
  it('merges strong pairs, proposes weaker ones, and leaves conflicts and other states apart', async () => {
    expect(await matches()).toEqual([
      { donor_a: D(1), donor_b: D(2), status: 'active', confidence: 0.99, method: 'rule' },
      { donor_a: D(1), donor_b: D(3), status: 'proposed', confidence: 0.8, method: 'rule' },
      // Held: D4 (middle B) would join D2 (middle M) in one group.
      { donor_a: D(1), donor_b: D(4), status: 'proposed', confidence: 0.99, method: 'rule' },
      { donor_a: D(2), donor_b: D(3), status: 'proposed', confidence: 0.8, method: 'rule' },
      { donor_a: D(3), donor_b: D(4), status: 'proposed', confidence: 0.7, method: 'rule' },
      { donor_a: D(5), donor_b: D(6), status: 'proposed', confidence: 0.7, method: 'rule' }
    ])
    expect(await canonical()).toEqual([{ donor_id: D(2), canonical_id: D(1) }])
    const { rows: [held] } = await db.query(`select evidence->>'held' as held from public.donor_matches where donor_b = $1 and donor_a = $2`, [D(4), D(1)])
    expect(held.held).toBe('conflicts with another merged record (middle name)')
    const { rows } = await db.query(`select evidence from public.donor_matches where donor_a = $1 and donor_b = $2`, [D(1), D(3)])
    expect(rows[0].evidence.parts.map((p: { rule: string }) => p.rule)).toEqual(['first name initial', 'same city', 'same employer', 'same recipient'])
    const { rows: [run] } = await db.query(`select status, data_as_of::text from public.ingest_runs where source = 'donor-resolution'`)
    expect(run).toEqual({ status: 'succeeded', data_as_of: AS_OF })
  })

  it('combines merged records per recipient without adding kinds of money together', async () => {
    const { rows } = await db.query(`
      select person_id, donor_id, direct::float, direct_count, earmarked::float, earmarked_count, jfc::float,
        first_on::text, last_on::text, as_of::text, source_filing_id, records
      from public.recipient_donor_entity_totals order by person_id, donor_id`)
    expect(rows).toEqual([
      { person_id: P1, donor_id: D(1), direct: 1500, direct_count: 2, earmarked: 1200, earmarked_count: 3, jfc: 0,
        first_on: '2025-02-01', last_on: '2025-09-01', as_of: AS_OF, source_filing_id: '1912345', records: 2 },
      { person_id: P1, donor_id: D(3), direct: 1000, direct_count: 1, earmarked: 0, earmarked_count: 0, jfc: 0,
        first_on: '2025-05-01', last_on: '2025-05-01', as_of: AS_OF, source_filing_id: '1849999', records: 1 },
      { person_id: P2, donor_id: D(1), direct: 2000, direct_count: 1, earmarked: 0, earmarked_count: 0, jfc: 0,
        first_on: '2025-04-01', last_on: '2025-04-01', as_of: AS_OF, source_filing_id: '1850000', records: 1 }
    ])
    const { rows: entities } = await db.query(`select entity_id from public.donor_entities where donor_id = $1`, [D(2)])
    expect(entities[0].entity_id).toBe(D(1))
  })

  it('records every match in the history', async () => {
    expect(await events(D(1), D(2))).toEqual([
      { event: 'activated', from_status: null, to_status: 'active', actor_kind: 'system', actor_name: null }
    ])
  })

  it('is stable when run again', async () => {
    const before = await matches()
    await run()
    expect(await matches()).toEqual(before)
    expect(await events(D(1), D(2))).toHaveLength(1)
  })
})

describe('reviewing and undoing merges', () => {
  it('lets an admin undo a merge at once, logs it by name, and keeps it undone on later runs', async () => {
    const id = await matchId(D(1), D(2))
    await as('authenticated', ADMIN, () => db.query(`update public.donor_matches set status = 'reverted', note = 'Different people' where id = $1`, [id]), true)
    expect(await canonical()).toEqual([])
    expect((await events(D(1), D(2))).at(-1)).toEqual(
      { event: 'reverted', from_status: 'active', to_status: 'reverted', actor_kind: 'admin', actor_name: 'Maintainer' })
    await run()
    const rows = await matches()
    expect(rows.find(m => m.donor_a === D(1) && m.donor_b === D(2))!.status).toBe('reverted')
    // With D2 apart, nothing holds back D4 any more.
    expect(rows.find(m => m.donor_a === D(1) && m.donor_b === D(4))!.status).toBe('active')
    expect(await canonical()).toEqual([{ donor_id: D(4), canonical_id: D(1) }])
  })

  it('lets an admin confirm a proposal and merge two records by hand', async () => {
    const id = await matchId(D(1), D(3))
    await as('authenticated', ADMIN, async () => {
      await db.query(`update public.donor_matches set status = 'active' where id = $1`, [id])
      // Given in either order; stored ordered.
      await db.query(`insert into public.donor_matches (donor_a, donor_b, status) values ($1, $2, 'active')`, [D(6), D(1)])
    }, true)
    const rows = await matches()
    expect(rows.find(m => m.donor_a === D(1) && m.donor_b === D(6))).toEqual(
      { donor_a: D(1), donor_b: D(6), status: 'active', confidence: 1, method: 'admin' })
    expect(await canonical()).toEqual([
      { donor_id: D(3), canonical_id: D(1) },
      { donor_id: D(4), canonical_id: D(1) },
      { donor_id: D(6), canonical_id: D(1) }
    ])
    expect((await events(D(1), D(3))).at(-1)!.event).toBe('confirmed')
    // The admin's own merge is undone, so the next test starts clean.
    await as('authenticated', ADMIN, () => db.query(`update public.donor_matches set status = 'reverted' where donor_b = $1`, [D(6)]), true)
  })

  it('keeps scores and evidence the ingest\'s, and statuses to the admin set', async () => {
    const id = await matchId(D(2), D(3))
    await expect(as('authenticated', ADMIN, () => db.query(`update public.donor_matches set confidence = 0.1 where id = $1`, [id])))
      .rejects.toThrow(/permission denied/)
    await expect(as('authenticated', ADMIN, () => db.query(`update public.donor_matches set status = 'withdrawn' where id = $1`, [id])))
      .rejects.toThrow(/admins set a donor match/)
  })

  it('removes a record\'s matches when the record is removed below the threshold', async () => {
    await db.query(`delete from public.recipient_donor_totals where donor_id = $1`, [D(2)])
    await db.query(`delete from public.donors where id = $1`, [D(2)])
    expect((await matches()).some(m => m.donor_a === D(2) || m.donor_b === D(2))).toBe(false)
    expect(await canonical()).toEqual([{ donor_id: D(3), canonical_id: D(1) }, { donor_id: D(4), canonical_id: D(1) }])
  })
})

describe('reporting a bad merge', () => {
  it('lets anyone report an active match, without reading reports or evidence', async () => {
    const id = await matchId(D(1), D(3))
    await as('anon', null, () => db.query(`insert into public.donor_match_reports (match_id, message, contact_email, page_url)
      values ($1, 'These are two different people.', 'reader@example.org', 'https://pac-track.com/donors/jane-doe')`, [id]), true)
    const { rows } = await as('anon', null, () => db.query(`select id, confidence::float, method, status from public.donor_matches`))
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.every(r => r.status === 'active')).toBe(true)
    for (const sql of ['select * from public.donor_match_reports', 'select evidence from public.donor_matches', 'select * from public.donor_match_events']) {
      await expect(as('anon', null, () => db.query(sql))).rejects.toThrow(/permission denied/)
    }
    expect((await events(D(1), D(3))).at(-1)).toEqual(
      { event: 'reported', from_status: null, to_status: 'active', actor_kind: 'public', actor_name: null })
  })

  it('refuses reports on matches that are not active, and fields readers do not set', async () => {
    const proposed = await matchId(D(3), D(4))
    await expect(as('anon', null, () => db.query(
      `insert into public.donor_match_reports (match_id, message) values ($1, 'Wrong')`, [proposed])))
      .rejects.toThrow(/row-level security/)
    const active = await matchId(D(1), D(3))
    await expect(as('anon', null, () => db.query(
      `insert into public.donor_match_reports (match_id, message, status) values ($1, 'Wrong', 'accepted')`, [active])))
      .rejects.toThrow(/permission denied/)
    await expect(as('anon', null, () => db.query(
      `insert into public.donor_match_reports (match_id, message) values ($1, ' ')`, [active])))
      .rejects.toThrow(/check constraint/)
  })

  it('lets admins read reports, and settles open reports when the match is undone', async () => {
    const id = await matchId(D(1), D(3))
    const reports = await as('authenticated', ADMIN, async () => (await db.query(
      `select message, contact_email, status from public.donor_match_reports`)).rows)
    expect(reports).toEqual([{ message: 'These are two different people.', contact_email: 'reader@example.org', status: 'new' }])
    await as('authenticated', ADMIN, () => db.query(`update public.donor_matches set status = 'reverted' where id = $1`, [id]), true)
    const { rows } = await db.query(`select status, reviewed_by from public.donor_match_reports`)
    expect(rows).toEqual([{ status: 'accepted', reviewed_by: ADMIN }])
    expect(await canonical()).toEqual([{ donor_id: D(4), canonical_id: D(1) }])
  })
})
