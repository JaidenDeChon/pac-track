import type pg from 'pg'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { FeedItem } from '../../server/utils/rss'
import type { TableRead } from '../../server/utils/tables'
import { createTestDb } from './harness'

// The RSS feeds of a made-up representative and PAC. Runs server/utils/feedItems.ts against a real database
// with the public key's access.

let db: pg.Client
let drop: () => Promise<void>
let official: FeedItem[]
let donor: FeedItem[]
let missing: unknown

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const REP = id(1)
const PAC = id(10)
const SITE = 'https://pac-track.com'

async function asAnon<T>(work: () => Promise<T>): Promise<T> {
  await db.query('begin')
  try {
    await db.query('set local role anon')
    return await work()
  } finally {
    await db.query('rollback')
  }
}

beforeAll(async () => {
  ;({ db, drop } = await createTestDb())
  await db.query(`
    insert into public.people (id, slug, full_name, last_name) values ('${REP}', 'ray-rep', 'Ray Rep', 'Rep');
    insert into public.bills (id, jurisdiction, session, bill_type, number, slug, title, short_title, source_url, as_of) values
      ('${id(20)}', 'us', '119', 'hr', 2, 'hr-2', 'A bill with a long title', 'Short Act', 'https://www.congress.gov/x', '2026-12-01');
    insert into public.roll_calls (id, jurisdiction, chamber, session, roll_number, voted_on, question, result, bill_id, yea, nay, source_url, as_of) values
      ('${id(30)}', 'us', 'lower', '119-2', 7, '2026-10-05', 'On Passage', 'Passed', '${id(20)}', 218, 214, 'https://clerk.house.gov/7', '2026-12-01');
    insert into public.votes (roll_call_id, person_id, position) values ('${id(30)}', '${REP}', 'yea');
    insert into public.committees (id, fec_id, slug, name, committee_type, as_of, source_filing_id) values ('${PAC}', 'C00000001', 'widget-pac', 'WIDGET PAC', 'Q', '2026-12-01', '1');
    insert into public.donors (id, slug, kind, name, committee_id) values ('${id(11)}', 'widget-pac', 'committee', 'WIDGET PAC', '${PAC}');
    insert into public.donors (id, slug, kind, name) values ('${id(12)}', 'jo-donor', 'individual', 'DONOR, JO');
    insert into public.contributions (cycle, recipient_committee_id, recipient_person_id, donor_id, amount, contributed_on, filing_id, source_txn_id, as_of) values
      (2026, '${PAC}', '${REP}', '${id(11)}', 1000, '2026-10-01', '2000001', 't1', '2026-12-01'),
      (2026, '${PAC}', '${REP}', '${id(11)}', 2000, '2026-10-02', '2000001', 't2', '2026-12-01'),
      (2026, '${PAC}', '${REP}', '${id(11)}', 4000, '2026-08-01', '2000002', 't3', '2026-12-01'),
      (2026, '${PAC}', '${REP}', '${id(12)}', 3000, '2026-10-20', '2000003', 't4', '2026-12-01');
    insert into public.outside_spending (cycle, spender_committee_id, candidate_person_id, stance, amount, spent_on, disseminated_on, filing_id, source_txn_id, as_of) values
      (2026, '${PAC}', '${REP}', 'opposes', 700, null, '2026-10-30', '2000004', 'o1', '2026-12-28');
  `)

  // Nuxt imports this by name in server code.
  const { sqlQuery } = await import('../../server/utils/tables')
  vi.stubGlobal('readTable', async (_event: unknown, read: TableRead) => {
    const { text, values } = sqlQuery(read)
    return (await db.query(text, values)).rows.map(r => r.row)
  })
  const { donorFeedItems, officialFeedItems } = await import('../../server/utils/feedItems')
  await asAnon(async () => {
    official = (await officialFeedItems({} as never, SITE, 'ray-rep'))!.items
    donor = (await donorFeedItems({} as never, SITE, 'widget-pac'))!.items
    missing = await officialFeedItems({} as never, SITE, 'jo-donor')
  })
})
afterAll(async () => {
  vi.unstubAllGlobals()
  await drop?.()
})

describe('an official\'s feed', () => {
  it('has one entry per vote and per filing, newest event first', () => {
    expect(official.map(i => i.title)).toEqual([
      'Widget PAC spent $700 opposing Ray Rep',
      'Ray Rep voted Yea: H.R. 2 · Short Act',
      'Widget PAC: 2 contributions to Ray Rep',
      'Widget PAC contributed $4,000 to Ray Rep'
    ])
  })

  it('names no individual donor, and has no entry for their filing', () => {
    expect(JSON.stringify([official, donor])).not.toMatch(/DONOR, JO|jo-donor|2000003/i)
  })

  it('is missing when no one has the slug', () => {
    expect(missing).toBeNull()
  })
})

describe('a donor\'s feed', () => {
  it('lists its contributions and outside spending apart', () => {
    expect(donor.map(i => i.id)).toEqual(['outside-spending:2000004:widget-pac', 'contributions:2000001:widget-pac', 'contributions:2000002:widget-pac'])
  })
})
