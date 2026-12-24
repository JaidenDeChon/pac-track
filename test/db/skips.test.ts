import type pg from 'pg'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { syncBills } from '../../ingest/jobs/congress-bills.ts'
import { syncVotes } from '../../ingest/jobs/congress-votes.ts'
import { prepare as electionResults } from '../../ingest/jobs/election-results.ts'
import { CongressApi } from '../../ingest/lib/congress.ts'
import { recordedSkips } from '../../ingest/lib/report.ts'
import { BILL_ITEMS, BILL_LIST, fakeCongressFetch, SUMMARIES } from '../ingest/congress.fixtures'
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
