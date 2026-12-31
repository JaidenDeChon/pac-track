import type pg from 'pg'
import { parse } from 'yaml'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { syncBills } from '../../ingest/jobs/congress-bills.ts'
import { senateMenuUrl, syncVotes } from '../../ingest/jobs/congress-votes.ts'
import { loadPeople, toPeople } from '../../ingest/jobs/legislators.ts'
import { CongressApi } from '../../ingest/lib/congress.ts'
import { withRun } from '../../ingest/lib/db.ts'
import { slugify } from '../../ingest/lib/slug.ts'
import {
  BILL_ITEMS, BILL_LIST, EXTRA_MEMBERS, fakeCongressFetch, HOUSE_MEMBER_VOTES, HOUSE_VOTES, SENATE_FILES, SUMMARIES
} from '../ingest/congress.fixtures'
import { LEGISLATORS_CURRENT, LEGISLATORS_HISTORICAL } from '../ingest/fixtures'
import { createTestDb } from './harness'

let db: pg.Client
let drop: () => Promise<void>

const NOW = new Date('2025-03-10T12:00:00Z')
const count = async (table: string) => Number((await db.query(`select count(*) from public.${table}`)).rows[0].count)

// Mutable copies so tests can change what the API reports.
const billList = BILL_LIST.map(b => ({ ...b }))
const fake = fakeCongressFetch({ ...BILL_ITEMS, ...HOUSE_MEMBER_VOTES }, {
  'bill/119': { key: 'bills', items: billList },
  'summaries/119': { key: 'summaries', items: SUMMARIES },
  'house-vote/119': { key: 'houseRollCallVotes', items: HOUSE_VOTES }
})
const senateCalls: string[] = []
const getText = async (url: string) => {
  senateCalls.push(url)
  return SENATE_FILES[url] ?? null
}

/** Runs a job like ingest/run.ts does and returns the API requests it made. */
async function runBills(now = NOW) {
  const api = new CongressApi({ fetch: fake.fetch })
  const before = fake.calls.length
  const result = await withRun(db, 'congress-bills', d => syncBills(d, api, [119], now))
  return { result, calls: fake.calls.slice(before) }
}

async function runVotes() {
  const api = new CongressApi({ fetch: fake.fetch })
  const before = fake.calls.length
  const senateBefore = senateCalls.length
  const result = await withRun(db, 'congress-votes', d => syncVotes(d, { api, getText, congresses: [119], now: NOW }))
  return { result, calls: fake.calls.slice(before), senate: senateCalls.slice(senateBefore) }
}

async function addMember(bioguide: string, lis: string | null, name: string) {
  const { rows } = await db.query(
    `insert into public.people (slug, full_name, last_name) values ($1, $2, $3) returning id`,
    [slugify(name), name, name.split(' ').at(-1)])
  await db.query(`insert into public.person_ids (scheme, value, person_id) values ('bioguide', $1, $2)`, [bioguide, rows[0].id])
  if (lis) await db.query(`insert into public.person_ids (scheme, value, person_id) values ('lis', $1, $2)`, [lis, rows[0].id])
}

beforeAll(async () => {
  ;({ db, drop } = await createTestDb())
  await loadPeople(db, toPeople(parse(LEGISLATORS_CURRENT), parse(LEGISLATORS_HISTORICAL)))
  for (const m of EXTRA_MEMBERS) await addMember(m.bioguide, m.lis, m.name)
})

afterAll(async () => {
  await drop?.()
})

describe('congress-bills', () => {
  let first: Awaited<ReturnType<typeof runBills>>

  beforeAll(async () => {
    first = await runBills()
  })

  it('reads lists newest first, then each bill once, and titles only when there may be a short title', () => {
    expect(first.calls.slice(0, 3)).toEqual([
      'bill/119?offset=0',
      'summaries/119?offset=0',
      // The summary of H.R. 9999 names a bill no list returned: it is fetched (and is not found).
      'bill/119/hr/9999'
    ])
    // Details run concurrently, so their order varies.
    expect(first.calls.slice(3).sort()).toEqual(['bill/119/hr/2', 'bill/119/hr/2/titles', 'bill/119/hres/10', 'bill/119/s/5'])
    expect(first.result.asOf).toBe('2025-03-02')
  })

  it('loads bills with sponsor, titles, text and source', async () => {
    const { rows } = await db.query(`
      select b.slug, b.session, b.bill_type, b.number, b.title, b.short_title, b.introduced_on::text, b.latest_action_on::text,
        p.slug as sponsor, b.text_url, b.source_url, b.as_of::text
      from public.bills b left join public.people p on p.id = b.sponsor_person_id order by b.slug`)
    expect(rows).toEqual([
      {
        slug: 'hr-2', session: '119', bill_type: 'hr', number: 2, title: 'Example Act', short_title: 'Example Act',
        introduced_on: '2025-01-03', latest_action_on: '2025-03-01', sponsor: 'john-smith',
        text_url: 'https://www.congress.gov/bill/119th-congress/house-bill/2/text',
        source_url: 'https://www.congress.gov/bill/119th-congress/house-bill/2', as_of: '2025-03-02'
      },
      {
        slug: 'hres-10', session: '119', bill_type: 'hres', number: 10,
        title: 'Providing for consideration of the bill (H.R. 2) to require examples.', short_title: null,
        introduced_on: '2025-01-09', latest_action_on: '2025-01-09', sponsor: null,
        text_url: 'https://www.congress.gov/bill/119th-congress/house-resolution/10/text',
        source_url: 'https://www.congress.gov/bill/119th-congress/house-resolution/10', as_of: '2025-01-10'
      },
      {
        slug: 's-5', session: '119', bill_type: 's', number: 5, title: 'Senate Example Act', short_title: null,
        introduced_on: '2025-01-06', latest_action_on: '2025-02-10', sponsor: 'maria-cantwell',
        text_url: null, source_url: 'https://www.congress.gov/bill/119th-congress/senate-bill/5', as_of: '2025-02-11'
      }
    ])
  })

  it('stores CRS summaries and CBO estimates as published', async () => {
    const { rows } = await db.query(`
      select b.slug, d.kind, d.version_code, d.action, d.action_on::text, d.title, d.url, d.text_html, d.as_of::text
      from public.bill_documents d join public.bills b on b.id = d.bill_id order by d.kind, d.version_code`)
    expect(rows).toEqual([
      {
        slug: 'hr-2', kind: 'cbo_estimate', version_code: null,
        action: 'As ordered reported by the House Committee on Ways and Means on February 12, 2025', action_on: null,
        title: 'H.R. 2, Example Act', url: 'https://www.cbo.gov/publication/60001', text_html: null, as_of: '2025-03-02'
      },
      {
        slug: 'hr-2', kind: 'crs_summary', version_code: '00', action: 'Introduced in House', action_on: '2025-01-03', title: null,
        url: 'https://www.congress.gov/bill/119th-congress/house-bill/2/summary/00',
        text_html: '<p><strong>Example Act</strong></p><p>This bill requires examples.</p>', as_of: '2025-01-20'
      },
      {
        slug: 'hr-2', kind: 'crs_summary', version_code: '55', action: 'Passed House', action_on: '2025-03-01', title: null,
        url: 'https://www.congress.gov/bill/119th-congress/house-bill/2/summary/55',
        text_html: '<p><strong>Example Act</strong></p><p>This bill requires examples &amp; tests.</p>', as_of: '2025-03-05'
      }
    ])
  })

  it('is incremental and idempotent', async () => {
    const second = await runBills()
    // The lists are read back to their cursors (less two days), so the H.R. 9999 summary is not read again.
    expect(second.calls).toEqual(['bill/119?offset=0', 'summaries/119?offset=0'])
    expect(await count('bills')).toBe(3)
    expect(await count('bill_documents')).toBe(3)

    // A bill Congress.gov reports as updated is fetched again; its titles are not (same count).
    const hr2 = billList.find(b => b.number === '2')!
    hr2.updateDate = '2025-03-12'
    hr2.updateDateIncludingText = '2025-03-12'
    const third = await runBills(new Date('2025-03-13T00:00:00Z'))
    expect(third.calls).toEqual(['bill/119?offset=0', 'summaries/119?offset=0', 'bill/119/hr/2'])
    const { rows } = await db.query(`select short_title, as_of::text from public.bills where slug = 'hr-2'`)
    expect(rows).toEqual([{ short_title: 'Example Act', as_of: '2025-03-12' }])
  })
})

describe('congress-votes', () => {
  let first: Awaited<ReturnType<typeof runVotes>>

  beforeAll(async () => {
    first = await runVotes()
  })

  it('reads the House list, each vote once, and new Senate votes', () => {
    expect(first.calls[0]).toBe('house-vote/119?offset=0')
    expect(first.calls.slice(1).sort()).toEqual(['house-vote/119/1/10/members', 'house-vote/119/1/11/members'])
    expect(first.senate).toEqual([
      'https://www.senate.gov/legislative/LIS/roll_call_lists/vote_menu_119_1.xml',
      'https://www.senate.gov/legislative/LIS/roll_call_votes/vote1191/vote_119_1_00002.xml',
      'https://www.senate.gov/legislative/LIS/roll_call_votes/vote1191/vote_119_1_00001.xml'
    ])
    expect(first.result.asOf).toBe('2025-03-02')
  })

  it('loads roll calls linked to the bill voted on', async () => {
    const { rows } = await db.query(`
      select rc.chamber, rc.session, rc.roll_number, rc.voted_on::text, rc.question, rc.result, b.slug as bill,
        rc.yea, rc.nay, rc.present, rc.not_voting, rc.source_url, rc.as_of::text
      from public.roll_calls rc left join public.bills b on b.id = rc.bill_id order by rc.chamber, rc.roll_number`)
    expect(rows).toEqual([
      {
        chamber: 'lower', session: '119-1', roll_number: 10, voted_on: '2025-03-01', question: 'On Passage', result: 'Passed',
        bill: 'hr-2', yea: 3, nay: 3, present: 0, not_voting: 0, source_url: 'https://clerk.house.gov/evs/2025/roll010.xml', as_of: '2025-03-02'
      },
      {
        chamber: 'lower', session: '119-1', roll_number: 11, voted_on: '2025-03-01', question: 'On Agreeing to the Amendment',
        result: 'Agreed to', bill: null, yea: 4, nay: 1, present: 1, not_voting: 1,
        source_url: 'https://clerk.house.gov/evs/2025/roll011.xml', as_of: '2025-03-02'
      },
      {
        chamber: 'upper', session: '119-1', roll_number: 1, voted_on: '2025-02-10', question: 'On Passage of the Bill (S. 5 as Amended)',
        result: 'Bill Passed', bill: 's-5', yea: 3, nay: 1, present: 0, not_voting: 1,
        source_url: 'https://www.senate.gov/legislative/LIS/roll_call_votes/vote1191/vote_119_1_00001.xml', as_of: '2025-02-10'
      },
      {
        chamber: 'upper', session: '119-1', roll_number: 2, voted_on: '2025-02-11', question: 'On the Amendment S.Amdt. 3 to S. 5',
        result: 'Amendment Rejected', bill: null, yea: 1, nay: 3, present: 0, not_voting: 0,
        source_url: 'https://www.senate.gov/legislative/LIS/roll_call_votes/vote1191/vote_119_1_00002.xml', as_of: '2025-02-11'
      }
    ])
  })

  it('records each member vote with the party at the time, by Bioguide (House) and LIS (Senate) ID', async () => {
    const { rows } = await db.query(`
      select p.slug, v.position, v.party from public.votes v
      join public.roll_calls rc on rc.id = v.roll_call_id join public.people p on p.id = v.person_id
      where rc.chamber = 'upper' and rc.roll_number = 1 order by p.slug`)
    expect(rows).toEqual([
      { slug: 'maria-cantwell', position: 'yea', party: 'DEM' },
      { slug: 'senate-dem-three', position: 'yea', party: 'DEM' },
      { slug: 'senate-rep-one', position: 'nay', party: 'REP' },
      { slug: 'senate-rep-two', position: 'yea', party: 'REP' }
    ])
    expect(await count('votes')).toBe(20)
  })

  it('computes votes with party from yea and nay votes only', async () => {
    const { rows } = await db.query(`
      select p.slug, s.chamber, s.votes_cast, s.votes_with_party, s.first_vote_on::text, s.last_vote_on::text, s.as_of::text
      from public.person_vote_stats s join public.people p on p.id = s.person_id where not s.by_caucus order by s.chamber, p.slug`)
    expect(rows).toEqual([
      { slug: 'house-dem-three', chamber: 'lower', votes_cast: 2, votes_with_party: 2, first_vote_on: '2025-03-01', last_vote_on: '2025-03-01', as_of: '2025-03-02' },
      { slug: 'house-dem-two', chamber: 'lower', votes_cast: 2, votes_with_party: 2, first_vote_on: '2025-03-01', last_vote_on: '2025-03-01', as_of: '2025-03-02' },
      { slug: 'house-rep-one', chamber: 'lower', votes_cast: 1, votes_with_party: 1, first_vote_on: '2025-03-01', last_vote_on: '2025-03-01', as_of: '2025-03-02' },
      // Smith (REP): roll 11 is left out, the two Republicans split 1-1.
      { slug: 'john-smith', chamber: 'lower', votes_cast: 1, votes_with_party: 1, first_vote_on: '2025-03-01', last_vote_on: '2025-03-01', as_of: '2025-03-02' },
      // Former (DEM): yea against the Democrats' nay on roll 10; present on roll 11 is left out.
      { slug: 'recent-former', chamber: 'lower', votes_cast: 1, votes_with_party: 0, first_vote_on: '2025-03-01', last_vote_on: '2025-03-01', as_of: '2025-03-02' },
      { slug: 'maria-cantwell', chamber: 'upper', votes_cast: 1, votes_with_party: 1, first_vote_on: '2025-02-10', last_vote_on: '2025-02-10', as_of: '2025-02-11' },
      { slug: 'senate-dem-three', chamber: 'upper', votes_cast: 1, votes_with_party: 1, first_vote_on: '2025-02-10', last_vote_on: '2025-02-10', as_of: '2025-02-11' },
      { slug: 'senate-rep-one', chamber: 'upper', votes_cast: 1, votes_with_party: 1, first_vote_on: '2025-02-11', last_vote_on: '2025-02-11', as_of: '2025-02-11' },
      { slug: 'senate-rep-two', chamber: 'upper', votes_cast: 1, votes_with_party: 1, first_vote_on: '2025-02-11', last_vote_on: '2025-02-11', as_of: '2025-02-11' }
    ])
  })

  it('compares an independent with the party they caucus with', async () => {
    const { rows } = await db.query(`
      select p.slug, s.votes_cast, s.votes_with_party, s.compared_party, s.by_caucus
      from public.person_vote_stats s join public.people p on p.id = s.person_id where s.by_caucus`)
    // S000002 (IND, caucuses DEM): nay with the Democrats on roll 10, yea with them on roll 11.
    expect(rows).toEqual([{ slug: 'john-smith-ak', votes_cast: 2, votes_with_party: 2, compared_party: 'DEM', by_caucus: true }])
  })

  it('retries votes with unknown members until they resolve, then stops fetching', async () => {
    const second = await runVotes()
    expect(second.calls).toEqual(['house-vote/119?offset=0', 'house-vote/119/1/11/members'])
    expect(second.senate).toHaveLength(2) // menu + vote 1 (S999 unknown)
    expect(await count('roll_calls')).toBe(4)
    expect(await count('votes')).toBe(20)

    await addMember('N000001', null, 'New Member')
    await addMember('I000001', 'S999', 'Ann Indy')
    const third = await runVotes()
    expect(await count('votes')).toBe(22)
    expect(third.senate).toHaveLength(2)

    const fourth = await runVotes()
    expect(fourth.calls).toEqual(['house-vote/119?offset=0'])
    expect(fourth.senate).toEqual(['https://www.senate.gov/legislative/LIS/roll_call_lists/vote_menu_119_1.xml'])
    expect(await count('votes')).toBe(22)
    expect(await count('person_vote_stats')).toBe(10)
  })

  it('fetches Senate votes again for a week after the vote, picking up corrections', async () => {
    const vote1 = 'https://www.senate.gov/legislative/LIS/roll_call_votes/vote1191/vote_119_1_00001.xml'
    // A later edit of vote 1: Cantwell's vote recorded as nay, modify date moved.
    const corrected = SENATE_FILES[vote1]!
      .replace('<modify_date>February 10, 2025,  06:02 PM</modify_date>', '<modify_date>February 12, 2025,  10:00 AM</modify_date>')
      .replace(/(<last_name>Cantwell<\/last_name>[\s\S]*?<vote_cast>)Yea/, '$1Nay')
      .replace('<yeas>3</yeas>', '<yeas>2</yeas>').replace('<nays>1</nays>', '<nays>2</nays>')
    const calls: string[] = []
    const get = async (url: string) => {
      calls.push(url)
      return url === vote1 ? corrected : SENATE_FILES[url] ?? null
    }
    const sync = (now: Date) => syncVotes(db, {
      api: new CongressApi({ fetch: fake.fetch }), getText: get, congresses: [119], chambers: new Set(['senate']), now
    })

    // Two days after vote 2: both votes are within the week and fetched again.
    await sync(new Date('2025-02-13T12:00:00Z'))
    expect(calls.slice(1).sort()).toEqual([vote1, vote1.replace('00001', '00002')])
    const { rows } = await db.query(`
      select rc.yea, rc.nay, rc.as_of::text, v.position from public.roll_calls rc
      join public.votes v on v.roll_call_id = rc.id join public.people p on p.id = v.person_id
      where rc.chamber = 'upper' and rc.roll_number = 1 and p.slug = 'maria-cantwell'`)
    expect(rows).toEqual([{ yea: 2, nay: 2, as_of: '2025-02-12', position: 'nay' }])

    // A vote never loaded is read before the ones fetched again.
    await db.query(`update public.congress_sync set loaded_update = null where item = 'senate-vote/119/1/2'`)
    calls.length = 0
    await sync(new Date('2025-02-14T12:00:00Z'))
    expect(calls.slice(1)).toEqual([vote1.replace('00001', '00002'), vote1])

    // Every run in the week fetches them again; after it, only the menu is read.
    calls.length = 0
    await sync(new Date('2025-02-16T12:00:00Z'))
    expect(calls).toHaveLength(3)
    calls.length = 0
    await sync(new Date('2025-02-20T12:00:00Z'))
    expect(calls).toEqual([senateMenuUrl(119, 1)])
  })
})

describe('access', () => {
  async function asAnon<T>(fn: () => Promise<T>): Promise<T> {
    await db.query('begin')
    try {
      await db.query('set local role anon')
      return await fn()
    } finally {
      await db.query('rollback')
    }
  }

  it('lets readers see bill documents but not the sync bookkeeping', async () => {
    const { rows } = await asAnon(() => db.query(`select count(*)::int as n from public.bill_documents`))
    expect(rows).toEqual([{ n: 3 }])
    await expect(asAnon(() => db.query(`select * from public.congress_sync`))).rejects.toThrow(/permission denied/)
    await expect(asAnon(() => db.query(`delete from public.bill_documents`))).rejects.toThrow(/permission denied/)
  })

  it('records each run', async () => {
    const { rows } = await db.query(`select source, status, count(*)::int as n from public.ingest_runs group by 1, 2 order by 1`)
    expect(rows).toEqual([
      { source: 'congress-bills', status: 'succeeded', n: 3 },
      { source: 'congress-votes', status: 'succeeded', n: 4 }
    ])
  })
})
