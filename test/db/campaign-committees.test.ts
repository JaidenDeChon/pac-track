import type pg from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { campaignReport } from '../../app/utils/money'
import { addCommittees, committeeLinks, hasRepeatedCycle, type CommitteeLink } from '../../server/utils/campaignCommittees'
import { sqlQuery } from '../../server/utils/tables'
import type { LinkedCampaignSummary, OfficialRecord } from '../../shared/types/official'
import { createTestDb } from './harness'

// Made-up candidates with two FEC candidate IDs, read as the site reads them, with the public key's access.

let db: pg.Client
let drop: () => Promise<void>

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const ONE_COMMITTEE = id(1)
const TWO_COMMITTEES = id(2)
const OLD_ID_DROPPED = id(3)

async function asAnon<T>(work: () => Promise<T>): Promise<T> {
  await db.query('begin')
  try {
    await db.query('set local role anon')
    return await work()
  } finally {
    await db.query('rollback')
  }
}

async function summariesOf(slug: string): Promise<LinkedCampaignSummary[]> {
  return await asAnon(async () => {
    const { rows } = await db.query('select public.official_record($1, 2026::smallint) as r', [slug])
    const { summaries } = rows[0].r as OfficialRecord
    const { text, values } = sqlQuery(committeeLinks([slug]))
    const links = (await db.query(text, values)).rows.map(r => r.row as CommitteeLink)
    addCommittees(summaries, links)
    return summaries
  })
}

beforeAll(async () => {
  ;({ db, drop } = await createTestDb())
  await db.query(`
    insert into public.people (id, slug, full_name, first_name, last_name) values
      ('${ONE_COMMITTEE}', 'avery-lane', 'Avery Lane', 'Avery', 'Lane'),
      ('${TWO_COMMITTEES}', 'blake-moss', 'Blake Moss', 'Blake', 'Moss'),
      ('${OLD_ID_DROPPED}', 'casey-nolan', 'Casey Nolan', 'Casey', 'Nolan');
    insert into public.committees (id, fec_id, jurisdiction, slug, name, as_of) values
      ('${id(11)}', 'C00000011', 'us', 'lane-2026', 'LANE 2026', '2026-12-19'),
      ('${id(12)}', 'C00000012', 'us', 'lane', 'LANE', '2026-12-19'),
      ('${id(13)}', 'C00000013', 'us', 'lane-victory', 'LANE VICTORY', '2026-12-19'),
      ('${id(21)}', 'C00000021', 'us', 'moss-house', 'MOSS FOR HOUSE', '2026-12-19'),
      ('${id(22)}', 'C00000022', 'us', 'moss-senate', 'MOSS FOR SENATE', '2026-12-19'),
      ('${id(23)}', 'C00000023', 'us', 'moss-joint', 'MOSS JOINT FUND', '2026-12-19'),
      ('${id(31)}', 'C00000031', 'us', 'nolan', 'NOLAN', '2026-12-19');
    insert into public.committee_candidates (committee_id, person_id, cycle, designation, fec_candidate_ids) values
      ('${id(11)}', '${ONE_COMMITTEE}', 2026, 'P', '{H6ZZ01001}'),
      ('${id(12)}', '${ONE_COMMITTEE}', 2026, 'A', '{H6ZZ01001,H6ZZ02001}'),
      ('${id(21)}', '${TWO_COMMITTEES}', 2026, 'P', '{H6ZZ03001}'),
      ('${id(22)}', '${TWO_COMMITTEES}', 2026, 'P', '{S6ZZ00001}'),
      ('${id(23)}', '${TWO_COMMITTEES}', 2026, 'J', '{H6ZZ03001,S6ZZ00001}'),
      ('${id(31)}', '${OLD_ID_DROPPED}', 2026, 'P', '{S6ZZ00002}');
    insert into public.fec_candidate_summaries (person_id, cycle, fec_candidate_id, coverage_end_on, receipts, individual_contributions, as_of, source_file) values
      ('${ONE_COMMITTEE}', 2026, 'H6ZZ01001', '2026-09-30', 40000, 30000, '2026-12-19', 'weball26'),
      ('${ONE_COMMITTEE}', 2026, 'H6ZZ02001', '2026-09-30', 5000, 4000, '2026-12-19', 'weball26'),
      ('${TWO_COMMITTEES}', 2026, 'H6ZZ03001', '2026-09-30', 700, 500, '2026-12-19', 'weball26'),
      ('${TWO_COMMITTEES}', 2026, 'S6ZZ00001', '2026-09-30', 900, 500, '2026-12-19', 'weball26'),
      ('${OLD_ID_DROPPED}', 2026, 'H2ZZ04001', '2026-09-30', 8000, 6000, '2026-12-19', 'weball26'),
      ('${OLD_ID_DROPPED}', 2026, 'S6ZZ00002', '2026-09-30', 8000, 6000, '2026-12-19', 'weball26');
  `)
})

afterAll(async () => {
  await drop?.()
})

describe('campaign committees', () => {
  it('names the campaign committees behind each report, not joint fundraising ones', async () => {
    const committees = async (slug: string) =>
      Object.fromEntries((await summariesOf(slug)).map(s => [s.fec_candidate_id, [...s.committee_ids!].sort()]))
    expect(await committees('avery-lane')).toEqual({ H6ZZ01001: [id(11), id(12)], H6ZZ02001: [id(12)] })
    expect(await committees('blake-moss')).toEqual({ H6ZZ03001: [id(21)], S6ZZ00001: [id(22)] })
    expect(await committees('casey-nolan')).toEqual({ H2ZZ04001: [], S6ZZ00002: [id(31)] })
  })

  it('counts a shared committee once, adds separate ones, and matches a dropped ID by amount', async () => {
    const raised = async (slug: string) => campaignReport(await summariesOf(slug))!.receipts
    expect(await raised('avery-lane')).toBe(40000)
    expect(await raised('blake-moss')).toBe(1600)
    expect(await raised('casey-nolan')).toBe(8000)
  })

  it('asks only for people with more than one report in a cycle', async () => {
    const summaries = await summariesOf('avery-lane')
    expect(hasRepeatedCycle(summaries)).toBe(true)
    expect(hasRepeatedCycle(summaries.slice(1))).toBe(false)
    expect(hasRepeatedCycle([{ ...summaries[0]!, cycle: 2024 }, summaries[1]!])).toBe(false)
  })
})
