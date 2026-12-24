import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  fecDate, fetchCycle, fetchRegular, ieUrl, mergeRegular, money, parseCsv, parseIeCsv, regularParams,
  toExpenditures, toRegularExpenditures, type ExpenditureRecord, type Skipped
} from '../../ingest/jobs/fec-outside-spending.ts'
import { OpenFecApi, OpenFecBudgetExhausted, PER_PAGE } from '../../ingest/lib/openfec.ts'
import { cutOffResponse } from './fixtures'
import { IE_CSV, SCHEDULE_E_ROWS } from './fec-outside-spending.fixtures'

describe('independent expenditure file', () => {
  it('builds the bulk file URL', () => {
    expect(ieUrl(2026)).toMatch(/\/bulk-downloads\/2026\/independent_expenditure_2026\.csv$/)
  })

  it('parses quoted CSV with commas, doubled quotes, line breaks and CRLF', () => {
    expect(parseCsv('a,"b, c","say ""hi"""\r\n"multi\nline",,x\r\n')).toEqual([
      ['a', 'b, c', 'say "hi"'],
      ['multi\nline', '', 'x']
    ])
    expect(parseCsv('a,b\nc,d')).toEqual([['a', 'b'], ['c', 'd']])
  })

  it('reads rows by header name, with empty fields as null', () => {
    const [row] = parseIeCsv(IE_CSV)
    expect(row).toMatchObject({ cand_id: 'S8WA00194', spe_id: 'C00000059', exp_amo: '1000', prev_file_num: null })
    expect(() => parseIeCsv('cand_id,spe_id\nx,y')).toThrow(/missing columns/)
  })

  it('reads FEC dates', () => {
    expect(fecDate('16-MAY-26')).toBe('2026-05-16')
    expect(fecDate('05-oct-98')).toBe('1998-10-05')
    expect(fecDate('05/16/2026')).toBe('2026-05-16')
    expect(fecDate('2026-05-16')).toBe('2026-05-16')
    expect(fecDate('31-FEB-26')).toBeNull()
    expect(fecDate('')).toBeNull()
    expect(fecDate('soon')).toBeNull()
  })

  it('reads amounts as filed, within the column range', () => {
    expect(money('2500.5')).toBe('2500.50')
    expect(money('-50')).toBe('-50.00')
    expect(money('.5')).toBe('0.50')
    expect(money('-.25')).toBe('-0.25')
    expect(money('.')).toBeNull()
    expect(money('1,000')).toBeNull()
    expect(money('1000000000000')).toBeNull()
  })
})

describe('counting each expenditure once', () => {
  const skipped: Skipped = {}
  const records = toExpenditures(IE_CSV, skipped)

  it('drops replaced reports and repeats, keeping the latest report', () => {
    expect(records.map(r => [r.source_txn_id, r.amount])).toEqual([
      ['1002:SE.2', '500.00'],
      ['1003:SE.1', '1200.00'],
      ['1003:SE.3', '2500.50'],
      ['1004:F57.000001', '300.00'],
      ['1005:F57.000001', '400.00'],
      ['1006:SE.9', '700.00'],
      ['1007:WFT1-1', '9000000000.00']
    ])
  })

  it('maps stance, dates, candidate IDs and text fields', () => {
    expect(records[2]).toEqual({
      spender_fec_id: 'C00000059',
      cand_id: 'S8WA00194',
      stance: 'supports',
      amount: '2500.50',
      spent_on: '2026-10-02',
      disseminated_on: '2026-10-04',
      purpose: 'TV ad, "Vote" spot',
      payee: 'VENDOR LLC',
      filing_id: '1003',
      tran_id: 'SE.3',
      source_txn_id: '1003:SE.3',
      received_on: '2026-10-05',
      report_kind: 'notice',
      image_number: '202610019000000001'
    })
    expect(records[0]!.stance).toBe('opposes')
    expect(records[3]!.cand_id).toBe('H6AZ07001')
  })

  it('counts what it skips', () => {
    expect(skipped).toEqual({
      'not House or Senate': 2,
      'no support/oppose code': 1,
      'replaced by amendment': 2,
      'repeated in a later report': 1
    })
  })
})

type FakeResponse = { status?: number, body?: unknown, retryAfter?: string }

/** A fetch that answers each call from `responses` in turn and records the URLs and headers. */
function fakeFetch(responses: FakeResponse[]) {
  const calls: { url: string, headers: Record<string, string> }[] = []
  const fn = async (url: string, init: { headers: Record<string, string> }) => {
    calls.push({ url, headers: init.headers })
    const r = responses[Math.min(calls.length - 1, responses.length - 1)]!
    const headers = new Headers(r.retryAfter ? { 'retry-after': r.retryAfter } : {})
    return new Response(JSON.stringify(r.body ?? {}), { status: r.status ?? 200, headers })
  }
  return { fn, calls }
}

const page = (n: number, lastIndexes: Record<string, unknown> | null = null) => ({
  results: Array.from({ length: n }, (_, i) => ({ sub_id: String(i) })),
  pagination: { per_page: PER_PAGE, last_indexes: lastIndexes }
})

const noSleep = async () => {}

describe('OpenFEC client', () => {
  it('sends the key as a header and repeats list parameters', async () => {
    const { fn, calls } = fakeFetch([{ body: { results: [] } }])
    await new OpenFecApi({ key: 'k', fetch: fn }).get('schedules/schedule_e/', { ...regularParams(2026), form: ['F3X', 'F5'] })
    const url = new URL(calls[0]!.url)
    expect(url.origin + url.pathname).toBe('https://api.open.fec.gov/v1/schedules/schedule_e/')
    expect(url.searchParams.getAll('form')).toEqual(['F3X', 'F5'])
    expect(Object.fromEntries([...url.searchParams].filter(([k]) => k !== 'form'))).toEqual({
      cycle: '2026', is_notice: 'false', most_recent: 'true', sort: 'expenditure_date'
    })
    expect(url.searchParams.has('api_key')).toBe(false)
    expect(calls[0]!.headers['x-api-key']).toBe('k')
  })

  it('follows last_indexes, including the null-sort cursor, until a short page', async () => {
    const { fn, calls } = fakeFetch([
      { body: page(PER_PAGE, { last_index: '100', last_expenditure_date: '2026-10-02' }) },
      { body: page(PER_PAGE, { last_index: '200', sort_null_only: true }) },
      { body: page(3, { last_index: '203', sort_null_only: true }) }
    ])
    const api = new OpenFecApi({ fetch: fn, sleep: noSleep })
    const sizes: number[] = []
    for await (const p of api.seek('schedules/schedule_e/', { cycle: 2026 })) sizes.push(p.length)
    expect(sizes).toEqual([PER_PAGE, PER_PAGE, 3])
    const params = calls.map(c => Object.fromEntries(new URL(c.url).searchParams))
    expect(params[0]).toEqual({ cycle: '2026', per_page: '100' })
    expect(params[1]).toEqual({ cycle: '2026', per_page: '100', last_index: '100', last_expenditure_date: '2026-10-02' })
    expect(params[2]).toEqual({ cycle: '2026', per_page: '100', last_index: '200', sort_null_only: 'true' })
  })

  it('stops on an empty page and refuses a cursor that does not move', async () => {
    const empty = fakeFetch([{ body: page(PER_PAGE, { last_index: '1' }) }, { body: { results: [], pagination: {} } }])
    const pages: unknown[] = []
    for await (const p of new OpenFecApi({ fetch: empty.fn, sleep: noSleep }).seek('x')) pages.push(p)
    expect(pages).toHaveLength(1)

    const stuck = fakeFetch([{ body: page(PER_PAGE, { last_index: '1' }) }])
    await expect((async () => {
      for await (const _ of new OpenFecApi({ fetch: stuck.fn, sleep: noSleep }).seek('x')) { /* read all */ }
    })()).rejects.toThrow(/did not advance/)
  })

  it('stops at the request budget', async () => {
    const budget = new OpenFecApi({ fetch: fakeFetch([{ body: {} }]).fn, maxRequests: 1 })
    await budget.get('x')
    await expect(budget.get('x')).rejects.toBeInstanceOf(OpenFecBudgetExhausted)
  })

  it('spaces its requests to stay under 60 a minute', async () => {
    const minuteMs = 60_000
    const perMinute = 60
    const sleeps: number[] = []
    const api = new OpenFecApi({ fetch: fakeFetch([{ body: {} }]).fn, sleep: async ms => void sleeps.push(ms) })
    await api.get('x')
    expect(sleeps).toEqual([])
    // No time passes in this test, so the last wait is the whole time nine requests take.
    const requests = 10
    for (let i = 1; i < requests; i++) await api.get('x')
    expect(sleeps.at(-1)! / (requests - 1)).toBeGreaterThan(minuteMs / perMinute)
  })

  it('waits out HTTP 429, and stops when it does not clear', async () => {
    const sleeps: number[] = []
    const sleep = async (ms: number) => void sleeps.push(ms)
    const busy = fakeFetch([{ status: 429, retryAfter: '7' }, { body: { ok: 1 } }])
    expect(await new OpenFecApi({ fetch: busy.fn, sleep, intervalMs: 0 }).get('x')).toEqual({ ok: 1 })
    expect(sleeps).toEqual([7000])
    const full = new OpenFecApi({ fetch: fakeFetch([{ status: 429 }]).fn, sleep: noSleep })
    await expect(full.get('x')).rejects.toBeInstanceOf(OpenFecBudgetExhausted)
  })

  it('asks again when the connection closes partway through a response', async () => {
    const responses = [cutOffResponse(), new Response('{"ok":1}')]
    expect(await new OpenFecApi({ fetch: async () => responses.shift()!, sleep: noSleep }).get('x')).toEqual({ ok: 1 })
  })

  it('retries server errors and explains a refused key', async () => {
    const flaky = fakeFetch([{ status: 502 }, { body: { ok: 1 } }])
    expect(await new OpenFecApi({ fetch: flaky.fn, sleep: noSleep }).get('x')).toEqual({ ok: 1 })
    expect(flaky.calls).toHaveLength(2)
    await expect(new OpenFecApi({ fetch: fakeFetch([{ status: 403 }]).fn }).get('x')).rejects.toThrow(/API_DATA_GOV_KEY/)
    await expect(new OpenFecApi({ fetch: fakeFetch([{ status: 400 }]).fn, sleep: noSleep }).get('x')).rejects.toThrow(/HTTP 400/)
  })

  it('reads its settings from the environment', () => {
    const api = OpenFecApi.fromEnv({ API_DATA_GOV_KEY: 'k', OPENFEC_MAX_REQUESTS: '10' })
    expect([api.key, api.maxRequests]).toEqual(['k', 10])
    expect(OpenFecApi.fromEnv({}).key).toBeUndefined()
  })
})

describe('regular-report rows', () => {
  const skipped: Skipped = {}
  const regular = toRegularExpenditures(SCHEDULE_E_ROWS, skipped)

  it('maps rows and keeps transaction-based IDs stable and unique', () => {
    expect(regular.map(r => [r.source_txn_id, r.amount])).toEqual([
      ['2001:REG.5', '2500.50'],
      ['2001:REG.6', '2500.50'],
      ['2001:REG.7', '75.00'],
      ['2001:SE.1', '1200.00'],
      ['2001:SE.2', '550.00'],
      ['2002:sub6', '300.00'],
      ['2002:sub7', '400.00'],
      ['2004:AM.1', '999.00']
    ])
    expect(regular.find(r => r.source_txn_id === '2001:REG.5')).toEqual({
      spender_fec_id: 'C00000059',
      cand_id: 'S8WA00194',
      stance: 'supports',
      amount: '2500.50',
      spent_on: '2026-10-02',
      disseminated_on: '2026-10-04',
      purpose: 'TV AD',
      payee: 'VENDOR LLC',
      filing_id: '2001',
      tran_id: 'REG.5',
      source_txn_id: '2001:REG.5',
      received_on: '2026-10-15',
      report_kind: 'regular',
      image_number: '20261023'
    })
    expect(regular.find(r => r.source_txn_id === '2002:sub7')!.cand_id).toBe('H6AZ07001')
    expect(regular.find(r => r.source_txn_id === '2001:SE.1')!.disseminated_on).toBe('2026-09-30')
  })

  it('counts what it skips', () => {
    expect(skipped).toEqual({
      'memo entry': 1,
      'not House or Senate': 1,
      'notice in regular-report feed': 1,
      'replaced by amendment': 2
    })
  })

  it('uses the sub ID when a row has no transaction ID', () => {
    const [row] = toRegularExpenditures([{ ...SCHEDULE_E_ROWS[0]!, transaction_id: null, sub_id: '42' }])
    expect(row!.source_txn_id).toBe('2001:sub42')
  })
})

describe('counting a notice and its regular-report copy once', () => {
  it('replaces matched notices with regular rows, one for one', () => {
    const skipped: Skipped = {}
    const notices = toExpenditures(IE_CSV)
    const { records, unmatchedCovered } = mergeRegular(notices, toRegularExpenditures(SCHEDULE_E_ROWS), skipped)
    expect(records.map(r => [r.source_txn_id, r.report_kind])).toEqual([
      ['1006:SE.9', 'notice'],
      ['1007:WFT1-1', 'notice'],
      ['2001:REG.5', 'regular'],
      ['2001:REG.6', 'regular'],
      ['2001:REG.7', 'regular'],
      ['2001:SE.1', 'regular'],
      ['2001:SE.2', 'regular'],
      ['2002:sub6', 'regular'],
      ['2002:sub7', 'regular'],
      ['2004:AM.1', 'regular']
    ])
    expect(skipped).toEqual({
      'notice on a regular report (transaction ID)': 4,
      'notice on a regular report (amount and date)': 1
    })
    expect(unmatchedCovered).toBe(0)
  })

  const notice = (over: Partial<ExpenditureRecord>): ExpenditureRecord => ({
    spender_fec_id: 'C00000059', cand_id: 'S8WA00194', stance: 'supports', amount: '100.00', spent_on: null,
    disseminated_on: '2026-10-01', purpose: null, payee: null, filing_id: '1', tran_id: 'A', source_txn_id: '1:A',
    received_on: '2026-10-02', report_kind: 'notice', image_number: null, ...over
  })
  const regular = (over: Partial<ExpenditureRecord>) => notice({ filing_id: '9', report_kind: 'regular', ...over })

  it('drops a notice when the regular feed holds the same row', () => {
    const skipped: Skipped = {}
    const same = regular({ filing_id: '1', source_txn_id: '1:A' })
    expect(mergeRegular([notice({})], [same], skipped).records).toEqual([same])
    expect(skipped).toEqual({ 'notice on a regular report (same row)': 1 })
  })

  it('keeps a notice whose copy differs in candidate, stance, or amount and date', () => {
    const n = notice({})
    const others = [
      regular({ source_txn_id: '9:A', cand_id: 'S8WA00195' }),
      regular({ source_txn_id: '9:B', stance: 'opposes' }),
      regular({ source_txn_id: '9:C', tran_id: 'C', amount: '101.00' }),
      regular({ source_txn_id: '9:D', tran_id: 'D', disseminated_on: '2026-10-02' })
    ]
    const { records, unmatchedCovered } = mergeRegular([n], others)
    expect(records).toHaveLength(5)
    expect(unmatchedCovered).toBe(1)
  })

  it('matches a transaction ID only with the same amount or date', () => {
    const r = regular({ source_txn_id: '9:A', amount: '120.00', disseminated_on: '2026-10-09' })
    expect(mergeRegular([notice({})], [r]).records).toHaveLength(2)
    expect(mergeRegular([notice({ spent_on: '2026-10-09' })], [r]).records).toEqual([r])
  })

  it('prefers a transaction ID match over an amount and date match', () => {
    const byTran = regular({ source_txn_id: '9:A', tran_id: 'A', amount: '90.00' })
    const byAmount = regular({ source_txn_id: '9:Z', tran_id: 'Z' })
    const first = notice({ source_txn_id: '1:A', tran_id: 'A' })
    const second = notice({ filing_id: '2', source_txn_id: '2:B', tran_id: 'B' })
    // Without tier order, 1:A would take 9:Z by amount and date, leaving 2:B unmatched.
    expect(mergeRegular([first, second], [byAmount, byTran]).records.map(r => r.source_txn_id)).toEqual(['9:A', '9:Z'])
  })
})

describe('reading regular reports', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('keeps what it read when the budget runs out', async () => {
    const { fn } = fakeFetch([{ body: { results: SCHEDULE_E_ROWS.slice(0, 2), pagination: { last_indexes: { last_index: '2' } } } }])
    const api = new OpenFecApi({ fetch: fn, maxRequests: 1 })
    const read = await fetchRegular(api, 2026)
    expect(read).toEqual({ rows: SCHEDULE_E_ROWS.slice(0, 2), complete: true })

    const full = Array.from({ length: PER_PAGE }, () => SCHEDULE_E_ROWS[0]!)
    const partial = await fetchRegular(new OpenFecApi({
      fetch: fakeFetch([{ body: { results: full, pagination: { last_indexes: { last_index: '100' } } } }]).fn, maxRequests: 1
    }), 2026)
    expect(partial.complete).toBe(false)
    expect(partial.rows).toHaveLength(PER_PAGE)
  })

  it('loads notices alone without a key', async () => {
    vi.stubGlobal('fetch', async () => new Response(IE_CSV, { headers: { 'last-modified': 'Wed, 16 Dec 2026 10:00:00 GMT' } }))
    const data = await fetchCycle(2026, new OpenFecApi({ fetch: () => Promise.reject(new Error('no call expected')) }))
    expect(data.asOf).toBe('2026-12-16')
    expect(data.regularAsOf).toBeNull()
    expect(data.records.every(r => r.report_kind === 'notice')).toBe(true)
    expect(data.records).toHaveLength(7)
    expect(data.notes).toEqual(['regular-report rows skipped: API_DATA_GOV_KEY is not set; notices only'])
  })

  it('merges regular rows with a key, and says when the read was cut short', async () => {
    vi.stubGlobal('fetch', async () => new Response(IE_CSV))
    const full = Array.from({ length: PER_PAGE }, (_, i) => ({ ...SCHEDULE_E_ROWS[4]!, sub_id: `x${i}`, transaction_id: `X.${i}` }))
    const api = new OpenFecApi({
      key: 'k', maxRequests: 1,
      fetch: fakeFetch([{ body: { results: full, pagination: { last_indexes: { last_index: '100' } } } }]).fn
    })
    const data = await fetchCycle(2026, api)
    expect(data.records.filter(r => r.report_kind === 'regular')).toHaveLength(PER_PAGE)
    expect(data.regularAsOf).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(data.notes[0]).toBe('100 regular-report rows read in 1 OpenFEC requests')
    expect(data.notes[1]).toMatch(/INCOMPLETE/)
  })
})
