import type pg from 'pg'
import { parse } from 'yaml'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { loadSummaries, toSummaries } from '../../ingest/jobs/fec-summaries.ts'
import { loadPeople, toPeople } from '../../ingest/jobs/legislators.ts'
import { withRun } from '../../ingest/lib/db.ts'
import { WEBALL } from '../ingest/fec-summaries.fixtures'
import { LEGISLATORS_CURRENT, LEGISLATORS_HISTORICAL } from '../ingest/fixtures'
import { createTestDb } from './harness'

let db: pg.Client
let drop: () => Promise<void>

const load = (text: string, cycle = 2026) =>
  withRun(db, 'fec-summaries', async d => ({
    rows: await loadSummaries(d, cycle, toSummaries(text, '2026-12-13', `weball${String(cycle).slice(2)}`)),
    asOf: '2026-12-13'
  }))

beforeAll(async () => {
  ;({ db, drop } = await createTestDb())
  await withRun(db, 'legislators', async d => ({
    rows: await loadPeople(d, toPeople(parse(LEGISLATORS_CURRENT), parse(LEGISLATORS_HISTORICAL))),
    asOf: '2026-12-16'
  }))
})

afterAll(async () => {
  await drop?.()
})

describe('FEC candidate summaries load', () => {
  it('loads summaries for candidate IDs that belong to people', async () => {
    expect(await load(WEBALL)).toMatchObject({ rows: 2 })
    const { rows } = await db.query(`
      select p.slug, s.cycle, s.fec_candidate_id, s.coverage_end_on::text, s.individual_contributions::text,
        s.committee_contributions::text, s.cash_end::text, s.as_of::text, s.source_file
      from public.fec_candidate_summaries s join public.people p on p.id = s.person_id order by p.slug`)
    expect(rows).toEqual([
      {
        slug: 'john-smith', cycle: 2026, fec_candidate_id: 'H6AZ07001', coverage_end_on: '2026-11-23',
        individual_contributions: '600000.00', committee_contributions: '150000.00', cash_end: '300000.00',
        as_of: '2026-12-13', source_file: 'weball26'
      },
      {
        slug: 'maria-cantwell', cycle: 2026, fec_candidate_id: 'S8WA00194', coverage_end_on: '2026-09-30',
        individual_contributions: '4200000.00', committee_contributions: '300000.00', cash_end: '3000000.50',
        as_of: '2026-12-13', source_file: 'weball26'
      }
    ])
  })

  it('replaces only the cycle it loads', async () => {
    await load(WEBALL, 2024)
    await load(WEBALL.split('\n').filter(l => !l.startsWith('S8WA')).join('\n'))
    const { rows } = await db.query(`select cycle, fec_candidate_id from public.fec_candidate_summaries order by cycle, fec_candidate_id`)
    expect(rows).toEqual([
      { cycle: 2024, fec_candidate_id: 'H6AZ07001' },
      { cycle: 2024, fec_candidate_id: 'S8WA00194' },
      { cycle: 2026, fec_candidate_id: 'H6AZ07001' }
    ])
  })
})
