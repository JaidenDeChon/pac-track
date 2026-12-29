import type pg from 'pg'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { syncBills } from '../../ingest/jobs/congress-bills.ts'
import { senateMenuUrl, syncVotes } from '../../ingest/jobs/congress-votes.ts'
import { prepare as electionResults } from '../../ingest/jobs/election-results.ts'
import { CongressApi } from '../../ingest/lib/congress.ts'
import { inTransaction, withRun, type JobResult } from '../../ingest/lib/db.ts'
import { recordedSkips, recordedWarnings } from '../../ingest/lib/report.ts'
import { BILL_ITEMS, BILL_LIST, fakeCongressFetch, HOUSE_MEMBER_VOTES, HOUSE_VOTES, SENATE_FILES, SUMMARIES } from '../ingest/congress.fixtures'
import { cutOffResponse } from '../ingest/fixtures'
import { createTestDb } from './harness'

// Loads that get nowhere must fail the run (test/ingest/skips.test.ts has the rest).

const NOW = new Date('2025-03-10T12:00:00Z')
const CONGRESS = 119
const HTTP_TOO_MANY_REQUESTS = 429

let db: pg.Client
let drop: () => Promise<void>

beforeAll(async () => {
  ;({ db, drop } = await createTestDb())
})

afterAll(async () => {
  await drop?.()
})

/** Skips recorded while `fn` ran. */
async function skipsFrom(fn: () => Promise<unknown>) {
  const before = recordedSkips().length
  await fn()
  return recordedSkips().slice(before)
}

describe('Congress jobs stopped by the request limit', () => {
  const limited = () => new CongressApi({ fetch: async () => new Response('', { status: HTTP_TOO_MANY_REQUESTS }) })

  it('are skips when nothing loaded', async () => {
    expect(await skipsFrom(() => syncBills(db, limited(), [CONGRESS], NOW))).toEqual([
      { source: 'congress-bills', reason: expect.stringContaining('before anything loaded') }
    ])
    const votes = { api: limited(), getText: async () => null, congresses: [CONGRESS], now: NOW }
    expect(await skipsFrom(() => syncVotes(db, votes))).toEqual([
      { source: 'congress-votes', reason: expect.stringContaining('before any House vote loaded') }
    ])
  })

  it('are not skips when the run made progress and the next one continues', async () => {
    const fake = fakeCongressFetch(BILL_ITEMS, {
      'bill/119': { key: 'bills', items: BILL_LIST },
      'summaries/119': { key: 'summaries', items: SUMMARIES }
    })
    const api = new CongressApi({ fetch: fake.fetch, maxRequests: 1 })
    expect(await skipsFrom(() => syncBills(db, api, [CONGRESS], NOW))).toEqual([])
    expect(api.exhausted).toBe(true)
    const { rows: [bills] } = await db.query<{ n: number }>('select count(*)::int as n from public.bills')
    expect(bills!.n).toBeGreaterThan(0)
  })
})

describe('a bill list that cannot be read', () => {
  const HTTP_ORIGIN_ERROR = 520

  it('fails the job, but bill details still load and are kept', async () => {
    const fake = fakeCongressFetch(BILL_ITEMS, {
      'bill/119': { key: 'bills', items: BILL_LIST },
      'summaries/119': { key: 'summaries', items: SUMMARIES }
    })
    const loaded = async () => (await db.query<{ n: number }>(`select count(*)::int as n from public.congress_sync where item like 'bill/%' and loaded_update is not null`)).rows[0]!.n
    // Bills listed by an earlier run, with no detail yet.
    await db.query('truncate public.bills, public.congress_sync cascade')
    await syncBills(db, new CongressApi({ fetch: fake.fetch, maxRequests: 2 }), [CONGRESS], NOW)
    expect(await loaded()).toBe(0)

    const listDown = async (url: string, init: { headers: Record<string, string> }) =>
      new URL(url).pathname.endsWith('/bill/119') ? new Response('', { status: HTTP_ORIGIN_ERROR }) : fake.fetch(url, init)
    const api = new CongressApi({ fetch: listDown, sleep: async () => {} })
    await expect(withRun(db, 'congress-bills', {
      prepare: d => syncBills(d, api, [CONGRESS], NOW, work => inTransaction(d, work)),
      load: async (_db, stored: JobResult) => stored
    })).rejects.toThrow('HTTP 520')
    expect(await loaded()).toBeGreaterThan(0)
  })
})

describe('Senate votes the Senate site refuses', () => {
  const refused = 'GET x: HTTP 403 (server: AkamaiGHost)'
  const menu = senateMenuUrl(CONGRESS, 1)

  /** Votes as syncVotes loads them, with senate.gov refusing every file after the first `allowed`. */
  const refusingAfter = (allowed: number) => {
    const asked: string[] = []
    const getText = async (url: string) => {
      asked.push(url)
      if (asked.length > allowed) throw new Error(refused)
      return SENATE_FILES[url] ?? null
    }
    const api = new CongressApi({ fetch: fakeCongressFetch(BILL_ITEMS, {}).fetch })
    return { asked, votes: { api, getText, congresses: [CONGRESS], chambers: new Set<'house' | 'senate'>(['senate']), now: NOW } }
  }
  const senateVotes = async () => (await db.query<{ n: number }>(`select count(*)::int as n from public.roll_calls where chamber = 'upper'`)).rows[0]!.n

  it('are a skip when none loaded', async () => {
    const { asked, votes } = refusingAfter(0)
    expect(await skipsFrom(() => syncVotes(db, votes))).toEqual([
      { source: 'congress-votes', reason: `could not read every Senate vote (${refused}), and none loaded` }
    ])
    expect(asked).toEqual([menu])
  })

  it('stop the reading, keep what loaded, and are read by the next run', async () => {
    const { asked, votes } = refusingAfter(2)
    expect(await skipsFrom(() => syncVotes(db, votes))).toEqual([])
    expect(asked).toHaveLength(3)
    expect(await senateVotes()).toBe(1)
    expect(recordedWarnings().at(-1)?.message).toContain(`could not read every Senate vote (${refused})`)

    expect(await skipsFrom(() => syncVotes(db, refusingAfter(Infinity).votes))).toEqual([])
    expect(await senateVotes()).toBe(2)
  })
})

describe('House votes that cannot be read', () => {
  const clear = () => db.query(`truncate public.roll_calls, public.votes, public.congress_sync cascade`)
  const rollCalls = async (chamber: string) => (await db.query<{ n: number }>(`select count(*)::int as n from public.roll_calls where chamber = $1`, [chamber])).rows[0]!.n
  /** The job as ingest/run.ts runs it, with `houseFetch` in place of Congress.gov. */
  const runVotes = (houseFetch: ReturnType<typeof fakeCongressFetch>['fetch']) => withRun(db, 'congress-votes', {
    prepare: d => syncVotes(d, {
      api: new CongressApi({ fetch: houseFetch, sleep: async () => {} }),
      getText: async url => SENATE_FILES[url] ?? null,
      congresses: [CONGRESS],
      now: NOW,
      write: work => inTransaction(d, work)
    }),
    load: async (_db, stored: JobResult) => stored
  })
  const fake = fakeCongressFetch({ ...BILL_ITEMS, ...HOUSE_MEMBER_VOTES }, { 'house-vote/119': { key: 'houseRollCallVotes', items: HOUSE_VOTES } })

  beforeEach(clear)

  it('leave the votes already saved, and the Senate\'s, in place when the job fails', async () => {
    const listCutOff = async (url: string, init: { headers: Record<string, string> }) =>
      new URL(url).pathname.includes('house-vote') ? cutOffResponse() : fake.fetch(url, init)
    await expect(runVotes(listCutOff)).rejects.toThrow('terminated')
    expect(await rollCalls('upper')).toBe(2)
    const { rows } = await db.query(`select status, error from public.ingest_runs order by id desc limit 1`)
    expect(rows).toEqual([{ status: 'failed', error: 'terminated' }])
  })

  it('do not stop the others, and are read by the next run', async () => {
    const oneCutOff = async (url: string, init: { headers: Record<string, string> }) =>
      new URL(url).pathname.endsWith('/11/members') ? cutOffResponse() : fake.fetch(url, init)
    expect(await skipsFrom(() => runVotes(oneCutOff))).toEqual([])
    expect(await rollCalls('lower')).toBe(1)
    expect(recordedWarnings().at(-1)?.message).toBe('1 House votes could not be read; they are left for the next run')

    await runVotes(fake.fetch)
    expect(await rollCalls('lower')).toBe(2)
  })
})

describe('election-results', () => {
  it('is a skip when there are no races to load results for', async () => {
    vi.stubEnv('ELECTION_YEARS', '2026')
    try {
      expect(await skipsFrom(() => electionResults(db))).toEqual([
        { source: 'election-results', reason: expect.stringContaining('no 2026 House or Senate races on file') }
      ])
    } finally {
      vi.unstubAllEnvs()
    }
  })
})
