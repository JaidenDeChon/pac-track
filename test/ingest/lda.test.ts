import { describe, expect, it } from 'vitest'
import { coveredPosition, day, FILING_TYPE, maxReadingMs, money, toFilingBatch, toReportBatch, years } from '../../ingest/jobs/lda.ts'
import { ldaClient, listUrl, paginate, retryAfterMs, type ApiFiling } from '../../ingest/lib/lda.ts'
import { cutOffResponse } from './fixtures'
import {
  CONTRIBUTIONS_PAGE, FILINGS_PAGE_1, FILINGS_PAGE_2, fixtureApi, LIVE_CONTRIBUTIONS_PAGE, LIVE_FILINGS_PAGE
} from './lda.fixtures'

const filings = [...FILINGS_PAGE_1.results, ...FILINGS_PAGE_2.results]

describe('LDA helpers', () => {
  it('builds list URLs on lda.gov with the page size set', () => {
    expect(listUrl('filings', { filing_year: 2026, filing_dt_posted_after: undefined, ordering: 'dt_posted' }))
      .toBe('https://lda.gov/api/v1/filings/?filing_year=2026&ordering=dt_posted&page_size=25')
    expect(listUrl('contributions', { filing_year: 2025, filing_dt_posted_after: '2026-12-16' }, 'https://example.test/api/v1/'))
      .toBe('https://example.test/api/v1/contributions/?filing_year=2025&filing_dt_posted_after=2026-12-16&page_size=25')
  })

  it('reads LDA_YEARS, defaulting to the current and previous year', () => {
    expect(years(undefined, new Date('2026-12-17'))).toEqual([2025, 2026])
    expect(years('2026, 2024,x,2026')).toEqual([2024, 2026])
  })

  it('reads LDA_MAX_MINUTES, defaulting to 150 minutes', () => {
    expect(maxReadingMs(undefined)).toBe(9_000_000)
    expect(maxReadingMs('')).toBe(9_000_000)
    expect(maxReadingMs('10')).toBe(600_000)
  })

  it('keeps amounts as reported decimal strings', () => {
    expect(money('40000.00')).toBe('40000.00')
    expect(money(1250.5)).toBe('1250.5')
    expect(money('$1,000.00')).toBe('1000.00')
    expect(money(null)).toBeNull()
    expect(() => money('n/a')).toThrow(/Not an amount/)
  })

  it('takes the posted date as written, in the filer\'s time zone', () => {
    expect(day('2026-04-15T23:30:00-04:00')).toBe('2026-04-15')
    expect(day('2026-03-14')).toBe('2026-03-14')
    expect(day(null)).toBeNull()
  })

  it('parses Retry-After in seconds or as a date', () => {
    expect(retryAfterMs('12')).toBe(12_000)
    expect(retryAfterMs('Thu, 17 Dec 2026 12:00:30 GMT', Date.parse('2026-12-17T12:00:00Z'))).toBe(30_000)
    expect(retryAfterMs(null)).toBe(60_000)
  })
})

describe('LDA client', () => {
  const response = (status: number, body: unknown = {}, headers: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), { status, headers })

  it('sends the API key as a token and paces requests', async () => {
    const seen: { url: string, auth: string | null }[] = []
    const sleeps: number[] = []
    const get = ldaClient({
      apiKey: 'k123',
      intervalMs: 1000,
      sleep: async (ms) => { sleeps.push(ms) },
      fetch: (async (url: string, init: RequestInit) => {
        seen.push({ url, auth: new Headers(init.headers).get('authorization') })
        return response(200, { ok: true })
      }) as typeof fetch
    })
    await get('https://lda.gov/api/v1/filings/')
    await get('https://lda.gov/api/v1/filings/?page=2')
    expect(seen.map(s => s.auth)).toEqual(['Token k123', 'Token k123'])
    expect(sleeps).toHaveLength(1)
  })

  it('sends no key when none is set', async () => {
    let auth: string | null = 'unset'
    const get = ldaClient({
      intervalMs: 0,
      fetch: (async (_url: string, init: RequestInit) => {
        auth = new Headers(init.headers).get('authorization')
        return response(200, {})
      }) as typeof fetch
    })
    await get('https://lda.gov/api/v1/filings/')
    expect(auth).toBeNull()
  })

  it('waits out 429 and retries 5xx, but not other errors', async () => {
    const sleeps: number[] = []
    const statuses = [429, 503, 200]
    const get = ldaClient({
      intervalMs: 0,
      sleep: async (ms) => { sleeps.push(ms) },
      fetch: (async () => response(statuses.shift()!, { done: true }, { 'retry-after': '7' })) as unknown as typeof fetch
    })
    await expect(get('https://lda.gov/api/v1/filings/')).resolves.toEqual({ done: true })
    expect(sleeps).toEqual([7000, 4000])

    const notFound = ldaClient({ intervalMs: 0, fetch: (async () => response(404)) as unknown as typeof fetch })
    await expect(notFound('https://lda.gov/api/v1/nope/')).rejects.toThrow(/HTTP 404/)
  })

  it('asks again when the connection closes partway through a response', async () => {
    const responses = [cutOffResponse(), response(200, { done: true })]
    const get = ldaClient({ intervalMs: 0, sleep: async () => {}, fetch: (async () => responses.shift()!) as unknown as typeof fetch })
    await expect(get('https://lda.gov/api/v1/filings/')).resolves.toEqual({ done: true })
  })

  it('follows next links', async () => {
    const { get, requested } = fixtureApi()
    const pages: ApiFiling[][] = []
    for await (const page of paginate<ApiFiling>(get, listUrl('filings', { filing_year: 2026, ordering: 'dt_posted' }))) pages.push(page.results)
    expect(pages.map(p => p.length)).toEqual([2, 2])
    expect(requested).toHaveLength(2)
    expect(requested[1]).toContain('page=2')
  })
})

describe('LD-1/LD-2 transform', () => {
  const b = toFilingBatch(filings)

  it('keeps each filing with its own UUID, type, period and amount as reported', () => {
    expect(b.filings.map(f => [f.filing_uuid, f.filing_type, f.filing_period, f.income, f.expenses, f.as_of])).toEqual([
      ['0a1b2c3d-0000-4000-8000-000000000004', 'RR', 'first_quarter', null, null, '2026-02-01'],
      ['0a1b2c3d-0000-4000-8000-000000000001', 'Q1', 'first_quarter', '40000.00', null, '2026-04-15'],
      ['0a1b2c3d-0000-4000-8000-000000000003', 'Q1', 'first_quarter', null, '1250000.00', '2026-04-18'],
      ['0a1b2c3d-0000-4000-8000-000000000002', '1A', 'first_quarter', '45000.00', null, '2026-05-02']
    ])
    expect(b.filings[1]!.document_url).toBe('https://lda.gov/filings/public/filing/0a1b2c3d-0000-4000-8000-000000000001/print/')
  })

  it('takes registrant and client details from the newest filing', () => {
    expect(b.registrants.map(r => [r.id, r.as_of])).toEqual([[401103, '2026-05-02'], [402200, '2026-04-18']])
    const acme = b.clients.find(c => c.id === 1550001)!
    expect(acme).toMatchObject({ name: 'ACME WIDGETS INC', registrant_id: 401103, client_number: 12, source_filing_uuid: '0a1b2c3d-0000-4000-8000-000000000002' })
  })

  it('splits activities, issue codes, entities and lobbyists with covered positions', () => {
    expect(b.activities.map(a => [a.filing_uuid.slice(-1), a.position, a.issue_code])).toEqual([
      ['4', 1, 'HCR'], ['1', 1, 'TAX'], ['1', 2, 'TRD'], ['3', 1, 'TAX'], ['2', 1, 'TAX']
    ])
    expect(b.activities[1]!.foreign_entity_issues).toBeNull()
    expect(b.issueCodes).toEqual([
      { code: 'HCR', name: 'Health Issues' },
      { code: 'TAX', name: 'Taxation/Internal Revenue Code' },
      { code: 'TRD', name: 'Trade (Domestic/Foreign)' }
    ])
    expect(b.entities.map(e => e.id)).toEqual([1, 2, 41])
    expect(b.lobbyists.map(l => [l.id, l.first_name, l.last_name, l.suffix])).toEqual([[77002, 'JOHN', 'DOE', 'JR'], [77001, 'JANE', 'ROE', null]])
    expect(b.activityLobbyists.find(l => l.lobbyist_id === 77001)).toMatchObject({
      covered_position: 'Legislative Director, Rep. Example, 2015-2019', is_new: false
    })
    expect(b.activityLobbyists).toHaveLength(6)
    expect(b.activityEntities).toHaveLength(6)
  })

  it('skips a filing seen twice in one batch', () => {
    expect(toFilingBatch([...filings, filings[0]!]).filings).toHaveLength(4)
  })
})

describe('LD-203 transform', () => {
  const b = toReportBatch(CONTRIBUTIONS_PAGE.results)

  it('keeps reports with filer type, lobbyist and PACs', () => {
    expect(b.reports.map(r => [r.filing_uuid.slice(-1), r.filing_type, r.filer_type, r.lobbyist_id, r.no_contributions, r.pacs])).toEqual([
      ['2', 'MM', 'organization', null, true, ['ACME WIDGETS INC PAC']],
      ['1', 'MM', 'lobbyist', 77001, false, []]
    ])
  })

  it('keeps each item with its amount, date, type and filing', () => {
    expect(b.items).toEqual([
      { filing_uuid: '0b000000-0000-4000-8000-000000000001', position: 1, contribution_type: 'feca', contribution_type_display: 'FECA',
        contributor_name: 'JANE Q ROE', payee_name: 'Example for Senate', honoree_name: 'Sen. Example Person',
        amount: '2500.00', contributed_on: '2026-03-14', as_of: '2026-07-30' },
      { filing_uuid: '0b000000-0000-4000-8000-000000000001', position: 2, contribution_type: 'he', contribution_type_display: 'Honorary Expenses',
        contributor_name: 'JANE Q ROE', payee_name: 'Example Foundation', honoree_name: 'Rep. Other Person',
        amount: '1000.00', contributed_on: '2026-05-01', as_of: '2026-07-30' }
    ])
  })

  it('treats a lobbyist filer with no lobbyist as the organization', () => {
    const report = { ...CONTRIBUTIONS_PAGE.results[1]!, lobbyist: null }
    expect(toReportBatch([report]).reports[0]).toMatchObject({ filer_type: 'organization', lobbyist_id: null })
  })
})

describe('LDA shapes seen live', () => {
  it('accepts every published filing type, termination amendments included', () => {
    const published = ['RR', 'RA', 'Q1', 'Q1Y', '1T', '1TY', '1A', '1AY', '1@', '1@Y', 'Q4', '4@Y',
      'MM', 'MMY', 'MT', 'MTY', 'MA', 'MAY', 'M@', 'M@Y', 'YY', 'YYY', 'YT', 'YTY', 'YA', 'YAY', 'Y@', 'Y@Y']
    expect(published.filter(t => !FILING_TYPE.test(t))).toEqual([])
    expect(FILING_TYPE.test('Q1-X')).toBe(false)
  })

  it('loads termination amendments and no-activity reports with their amounts as reported', () => {
    const b = toFilingBatch(LIVE_FILINGS_PAGE.results)
    expect(b.filings.map(f => [f.filing_type, f.filing_period, f.income, f.termination_date])).toEqual([
      ['RR', 'first_quarter', null, null],
      ['2T', 'second_quarter', '10000.00', '2026-05-31'],
      ['2@', 'second_quarter', '20000.00', '2026-05-31'],
      ['Q3Y', 'third_quarter', '20000.00', null]
    ])
    // The no-activity report lists no activities; the others keep theirs.
    expect(b.activities.map(a => a.filing_uuid.slice(0, 8))).toEqual(['0a1b2c3d', 'c7f2e937', 'c7f2e937'])
    expect(b.activities[1]!.foreign_entity_issues).toBeNull()
  })

  it('reads "N/A" as no covered position', () => {
    expect(coveredPosition('N/A')).toBeNull()
    expect(coveredPosition(' n/a ')).toBeNull()
    expect(coveredPosition('None')).toBeNull()
    expect(coveredPosition('')).toBeNull()
    expect(coveredPosition('Chief of Staff, Sen. Example')).toBe('Chief of Staff, Sen. Example')
    const b = toFilingBatch(LIVE_FILINGS_PAGE.results)
    expect(b.activityLobbyists.map(l => l.covered_position)).toEqual([null, null, null])
  })

  it('reads organization LD-203 filers shown as "Registrant", and amendments', () => {
    const b = toReportBatch(LIVE_CONTRIBUTIONS_PAGE.results)
    expect(b.reports.map(r => [r.filing_type, r.filer_type, r.lobbyist_id, r.no_contributions])).toEqual([
      ['YY', 'organization', null, true],
      ['MA', 'lobbyist', 77001, false]
    ])
    expect(b.items).toEqual([{
      filing_uuid: '0b000000-0000-4000-8000-000000000003', position: 1, contribution_type: 'feca', contribution_type_display: 'FECA',
      contributor_name: 'SELF', payee_name: 'EXAMPLE FOR CONGRESS', honoree_name: 'Example Honoree',
      amount: '1000.00', contributed_on: '2026-09-15', as_of: '2026-12-02'
    }])
  })

  it('still rejects a filing type outside the published pattern', () => {
    const odd = { ...LIVE_FILINGS_PAGE.results[1]!, filing_type: 'Q2 X' }
    expect(() => toFilingBatch([odd])).toThrow(/missing type/)
  })
})
