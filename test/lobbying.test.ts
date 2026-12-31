import { describe, expect, it } from 'vitest'
import type { LobbyReport } from '../shared/types/lobbying'
import {
  amountOf, billNumbers, buildDirectory, buildFirm, buildOrganization, DEFAULT_LOBBY_QUERY, lobbyQueryToRoute, markReplaced, parseLobbyQuery, periodsOf,
  pickPeriod, type LobbyData
} from '../shared/utils/lobbying'
import { billLink, congressOf, filerName, lobbyFilingLabel, lobbyistName, officeName, quarterBars } from '../app/utils/lobbying'
import { lobbyingFixture } from '../server/fixtures/lobbying'

const FIRM = 1
const OTHER_FIRM = 2
const SELF = 9

const report = (over: Partial<LobbyReport>): LobbyReport => ({
  filing_uuid: 'a', filing_type: 'Q3', year: 2026, quarter: 3, registrant_id: FIRM, client_id: 10, client_name: 'ACME, INC.', organization: 'acme',
  income: null, expenses: null, posted_on: '2026-10-20', issue_codes: ['TAX'], activities: null, lobbyists: null, ...over
})
const data = (reports: LobbyReport[]): LobbyData => ({
  registrants: { [FIRM]: 'FIRM ONE LLC', [OTHER_FIRM]: 'FIRM TWO LLC', [SELF]: 'ACME, INC.' },
  organizations: [{ slug: 'acme', name: 'Acme', state: 'OH', registrant_id: SELF, pac: null, issues_complete: true }],
  reports, contributions: {}, firms: [{ registrant_id: FIRM, slug: 'firm-one' }], list_periods: [{ key: '2026-q3', year: 2026, quarter: 3 }], sample: null
})

describe('reports in effect', () => {
  it('lets the newest report for the same filer, client, quarter and kind replace the others', () => {
    const marked = markReplaced([
      report({ filing_uuid: 'q3', posted_on: '2026-10-20' }),
      report({ filing_uuid: 'reg', filing_type: 'RR', posted_on: '2026-08-01' }),
      report({ filing_uuid: 'amend', filing_type: '3A', posted_on: '2026-10-20' }),
      report({ filing_uuid: 'other', client_id: 11 }),
      report({ filing_uuid: 'q2', filing_type: 'Q2', quarter: 2 })
    ])
    expect(Object.fromEntries(marked.map(r => [r.filing_uuid, r.superseded_by]))).toEqual({ q3: 'amend', reg: null, amend: null, other: null, q2: null })
  })

  it('keeps a missing amount apart from zero', () => {
    expect(amountOf([], 'income')).toBeNull()
    expect(amountOf([report({})], 'income')).toMatchObject({ amount: null, reports: 1 })
    expect(amountOf([report({ income: 0 }), report({ filing_uuid: 'b', posted_on: '2026-10-21' })], 'income')).toMatchObject({ amount: 0, reports: 2, filing_uuid: 'b' })
  })
})

describe('organization page', () => {
  const profile = buildOrganization(data([
    report({ filing_uuid: 'own', registrant_id: SELF, client_id: 90, expenses: 6_580_000, posted_on: '2026-10-20' }),
    report({ filing_uuid: 'own-amended', filing_type: '3A', registrant_id: SELF, client_id: 90, expenses: 2_320_000, posted_on: '2026-10-21' }),
    report({ filing_uuid: 'reg', filing_type: 'RR', posted_on: '2026-08-01' }),
    report({ filing_uuid: 'one', income: 60_000 }),
    report({ filing_uuid: 'two', filing_type: '3T', registrant_id: OTHER_FIRM, client_id: 20, income: 40_000 }),
    report({ filing_uuid: 'sub', registrant_id: OTHER_FIRM, client_id: 21, client_name: 'FIRM ONE LLC ON BEHALF OF ACME, INC.', income: 30_000 }),
    report({ filing_uuid: 'q2', filing_type: 'Q2', quarter: 2, income: 50_000, posted_on: '2026-07-20' })
  ]), 'acme', undefined)!

  it('opens on the newest quarter and counts an amendment once', () => {
    expect(profile.period.key).toBe('2026-q3')
    expect(profile.own).toMatchObject({ amount: 2_320_000, reports: 1, filing_uuid: 'own-amended', replaced: { amount: 6_580_000, filing_uuid: 'own' } })
  })
  it('never adds own expenses to what firms were paid, and leaves out firms working through another firm', () => {
    expect(profile.firms_paid).toMatchObject({ amount: 100_000, reports: 2 })
    expect(profile.through.map(f => f.income.amount)).toEqual([30_000])
    expect(profile.quarters.map(q => [q.key, q.own?.amount ?? null, q.firms_paid?.amount])).toEqual([['2026-q2', null, 50_000], ['2026-q3', 2_320_000, 100_000]])
  })
  it('marks new and ended engagements', () => {
    expect(profile.firms.map(f => [f.name, f.change])).toEqual([['FIRM ONE LLC', 'new'], ['FIRM TWO LLC', 'ended']])
  })
  it('is null for an organization not on file', () => {
    expect(buildOrganization(data([]), 'acme', undefined)).toBeNull()
    expect(buildOrganization(data([]), 'nobody', undefined)).toBeNull()
  })
  it('takes a position from an earlier report when the newest leaves it out', () => {
    const p = buildOrganization(data([
      report({ filing_uuid: 'q2', filing_type: 'Q2', quarter: 2, posted_on: '2026-07-20', lobbyists: [{ name: 'JANE ROE', position: 'Counsel, Senate committee' }] }),
      report({ filing_uuid: 'q3', lobbyists: [{ name: 'JANE ROE', position: null }] })
    ]), 'acme', '2026-q3')!
    expect(p.lobbyists).toEqual([expect.objectContaining({ name: 'JANE ROE', position: 'Counsel, Senate committee', position_filing: 'q2' })])
  })
})

describe('lists', () => {
  const list = data([
    report({ filing_uuid: 'own', registrant_id: SELF, client_id: 90, expenses: 500_000, issue_codes: ['TAX', 'TRD'] }),
    report({ filing_uuid: 'one', income: 60_000 }),
    report({ filing_uuid: 'two', registrant_id: OTHER_FIRM, client_id: 20, issue_codes: ['HCR'] })
  ])
  it('lists organizations with their two amounts apart', () => {
    const d = buildDirectory(list, DEFAULT_LOBBY_QUERY, undefined)
    expect(d.organizations).toEqual([expect.objectContaining({ slug: 'acme', firms: 2, issue_codes: ['TAX', 'HCR', 'TRD'] })])
    expect(d.organizations[0]).toMatchObject({ own: { amount: 500_000 }, firms_paid: { amount: 60_000 } })
  })
  it('lists firms without organizations that file for themselves, and filters by issue', () => {
    const q = parseLobbyQuery({ view: 'firms' })
    expect(buildDirectory(list, q, undefined).firms.map(f => [f.name, f.income?.amount, f.slug])).toEqual([['FIRM ONE LLC', 60_000, 'firm-one'], ['FIRM TWO LLC', null, null]])
    expect(buildDirectory(list, { ...q, issue: 'HCR' }, undefined).firms.map(f => f.name)).toEqual(['FIRM TWO LLC'])
  })
  it('reads the URL, falls back to defaults and writes only what differs', () => {
    expect(parseLobbyQuery({ view: 'nope', sort: 'income', issue: 'taxes' })).toEqual(DEFAULT_LOBBY_QUERY)
    expect(parseLobbyQuery({ view: 'firms' })).toMatchObject({ view: 'firms', sort: 'income', desc: true })
    expect(lobbyQueryToRoute(DEFAULT_LOBBY_QUERY)).toEqual({})
    expect(lobbyQueryToRoute(parseLobbyQuery({ view: 'firms', sort: 'name', issue: 'TAX' }))).toEqual({ view: 'firms', sort: 'name', issue: 'tax' })
  })
  it('picks the quarter asked for, else the newest', () => {
    const periods = periodsOf([report({}), report({ quarter: 1 }), report({ filing_type: 'RR', quarter: 4 })])
    expect(periods.map(p => p.key)).toEqual(['2026-q1', '2026-q3'])
    expect(pickPeriod(periods, '2026-Q1')?.key).toBe('2026-q1')
    expect(pickPeriod(periods, '1999-q1')?.key).toBe('2026-q3')
  })
})

describe('labels', () => {
  it('finds bill numbers in a filer\'s words', () => {
    expect(billNumbers('S. 890/H.R. 1981 and HR 1777; P.L. 119-27 (S. 1582); U.S. 50')).toEqual(['S.890', 'H.R.1981', 'H.R.1777', 'S.1582'])
    expect(billNumbers(null)).toEqual([])
  })
  it('links a bill to its Congress', () => {
    expect([congressOf(2025), congressOf(2026), congressOf(2027)]).toEqual([119, 119, 120])
    expect(billLink('H.R.3633', 2026)).toEqual({ label: 'H.R. 3633', url: 'https://www.congress.gov/bill/119th-congress/house-bill/3633' })
    expect(billLink('S.1582', 2026).url).toBe('https://www.congress.gov/bill/119th-congress/senate-bill/1582')
  })
  it('names filing types, offices and lobbyists', () => {
    expect(['Q3', '3A', '2T', '2@', 'Q2Y', 'RR', 'MM'].map(lobbyFilingLabel)).toEqual(['Q3 report', 'Q3 amendment', 'Q2 termination', 'Q2 termination amendment', 'Q2 report, no activity', 'Registration', 'MM'])
    expect(['HOUSE OF REPRESENTATIVES', 'Treasury, Dept of', 'Housing & Urban Development, Dept of (HUD)', 'Natl Economic Council (NEC)', 'Army, Dept of (Corps of Engineers)'].map(officeName))
      .toEqual(['House of Representatives', 'Department of the Treasury', 'Department of Housing and Urban Development', 'National Economic Council', 'Department of the Army (Corps of Engineers)'])
    expect([lobbyistName('SHANNON MCGAHN'), lobbyistName('ASHLEY O\'SULLIVAN')]).toEqual(['Shannon McGahn', 'Ashley O\'Sullivan'])
    expect(['ACG ADVOCACY', 'THE MCMANUS GROUP', 'AD HOC LABS, INC.', 'FORBES-TATE'].map(filerName)).toEqual(['ACG Advocacy', 'The McManus Group', 'Ad Hoc Labs, Inc.', 'Forbes-Tate'])
  })
  it('gives every quarter a bar, with gaps empty', () => {
    const amount = { amount: 5, reports: 1, as_of: '2026-01-20', filing_uuid: 'x' }
    const bars = quarterBars([{ key: '2025-q3', year: 2025, quarter: 3, own: amount, firms_paid: null, firms: 0 }, { key: '2026-q1', year: 2026, quarter: 1, own: amount, firms_paid: null, firms: 0 }], 'own')
    expect(bars.map(b => [b.label, b.value])).toEqual([['Q3 2025', 5], ['Q4 2025', null], ['Q1 2026', 5]])
  })
})

describe('the sample', () => {
  it('holds distinct filings, each with an amount of at most one kind', () => {
    const ids = lobbyingFixture.reports.map(r => r.filing_uuid)
    expect(new Set(ids).size).toBe(ids.length)
    expect(lobbyingFixture.reports.filter(r => r.income !== null && r.expenses !== null)).toEqual([])
  })
  it('uses the amended amounts', () => {
    const rows = buildDirectory(lobbyingFixture, DEFAULT_LOBBY_QUERY, undefined).organizations
    const own = (slug: string) => rows.find(r => r.slug === slug)?.own
    expect(own('huntington-ingalls-industries')).toMatchObject({ amount: 1_130_000, replaced: { amount: 11_300_000 } })
    expect(own('gilead-sciences')).toMatchObject({ amount: 2_320_000, replaced: { amount: 6_580_000 } })
  })
  it('builds the firm page from all of its reports', () => {
    const firm = buildFirm(lobbyingFixture, 'franklin-square-group', undefined)!
    expect(firm.clients).toHaveLength(27)
    expect(firm.clients.filter(c => c.change === 'new')).toHaveLength(4)
    expect(firm.clients.filter(c => c.change === 'ended')).toHaveLength(2)
    expect(firm.clients.find(c => c.path)?.path).toBe('/lobbying/coinbase')
  })
})
