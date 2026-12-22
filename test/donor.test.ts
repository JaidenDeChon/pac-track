import { describe, expect, it } from 'vitest'
import type { DonorRecipient } from '../shared/types/donor'
import { axisSteps, byChamber, byParty, byState, giftSeries, recipientSlices, seatLabel, spendSeries } from '../app/utils/donor'
import { DEFAULT_DONOR_QUERY, donorQueryToRoute, parseDonorQuery } from '../shared/utils/donors'

const rec = (over: Partial<DonorRecipient>): DonorRecipient => ({
  slug: 'a', full_name: 'A', first_name: 'A', last_name: 'A', party: 'DEM', jurisdiction: 'us', chamber: 'lower',
  state: 'az', district: '07', in_office: true, direct: 0, direct_count: 0, jfc: 0, jfc_count: 0, first_on: null,
  last_on: null, gift_as_of: null, gift_filing_id: null, supports: 0, supports_count: 0, opposes: 0, opposes_count: 0,
  spend_as_of: null, spend_filing_id: null, ...over
})

describe('seatLabel', () => {
  it('names the chamber and the seat', () => {
    expect(seatLabel(rec({}))).toBe('House · AZ-07')
    expect(seatLabel(rec({ chamber: 'upper', district: null }))).toBe('Senate · AZ')
    expect(seatLabel(rec({ district: '00' }))).toBe('House · AZ at large')
    expect(seatLabel(rec({ jurisdiction: 'az', chamber: 'upper' }))).toBe('AZ State Senate')
    expect(seatLabel(rec({ state: null }))).toBe('Office not listed')
  })
})

describe('groupings keep one kind of money', () => {
  const list = [
    rec({ slug: 'd', party: 'DEM', direct: 5000, supports: 90000 }),
    rec({ slug: 'r', party: 'REP', chamber: 'upper', state: 'tx', direct: 2500, opposes: 40000 }),
    rec({ slug: 'i', party: 'IND', direct: 1000 }),
    rec({ slug: 'refund', party: 'REP', direct: -500 })
  ]
  it('splits direct gifts by party without outside spending, leaving refunds out', () => {
    const p = byParty(list, r => r.direct)
    expect(p.dem).toEqual({ amount: 5000, count: 1 })
    expect(p.rep).toEqual({ amount: 2500, count: 1 })
    expect(p.oth).toEqual({ amount: 1000, count: 1 })
    expect(byParty(list, r => r.supports).dem.amount).toBe(90000)
  })
  it('groups by office and by state', () => {
    const c = byChamber(list, r => r.direct)
    expect(c.find(g => g.key === 'house')).toMatchObject({ amount: 6000, count: 2 })
    expect(c.find(g => g.key === 'senate')).toMatchObject({ amount: 2500, count: 1 })
    expect(byState(list, r => r.direct)).toEqual({ az: 6000, tx: 2500 })
  })
})

describe('recipientSlices', () => {
  it('gives $10,000 or more its own slice and groups the rest in $1,000 ranges', () => {
    const s = recipientSlices([
      rec({ slug: 'big', full_name: 'Big', direct: 10000 }),
      rec({ slug: 'm1', full_name: 'M1', direct: 5000 }),
      rec({ slug: 'm2', full_name: 'M2', direct: 5500 }),
      rec({ slug: 's', full_name: 'S', direct: 1000 }),
      rec({ slug: 'neg', full_name: 'Neg', direct: -200 })
    ])
    expect(s.solo.map(r => r.slug)).toEqual(['big'])
    expect(s.bands.map(b => [b.label, b.members.length, b.amount])).toEqual([
      ['$5,000 to $5,999', 2, 10500],
      ['Under $2,000', 1, 1000]
    ])
    expect(s.given).toBe(21500)
    expect(s.refunds.map(r => r.slug)).toEqual(['neg'])
  })
})

describe('time series', () => {
  it('shows every month of a cycle, with zero bars for gaps', () => {
    const bars = giftSeries([
      { month: '2025-03', amount: 1000, count: 1, as_of: '2026-12-20', filing_id: '1' },
      { month: '2026-10', amount: 2000, count: 2, as_of: '2026-12-20', filing_id: '2' }
    ], 2026)
    expect(bars).toHaveLength(24)
    expect(bars[0]).toMatchObject({ key: '2025-01', label: 'Jan 2025', tick: 'Jan 2025', value: 0 })
    expect(bars.find(b => b.key === '2026-10')).toMatchObject({ value: 2000, count: 2, tick: 'Oct' })
  })
  it('adds months into quarters for career', () => {
    const bars = giftSeries([
      { month: '2023-02', amount: 1000, count: 1, as_of: '2024-12-31', filing_id: '1' },
      { month: '2023-03', amount: 500, count: 1, as_of: '2024-12-31', filing_id: '2' },
      { month: '2023-05', amount: 200, count: 1, as_of: '2024-12-31', filing_id: '3' }
    ], null)
    expect(bars.map(b => [b.label, b.value])).toEqual([['Q1 2023', 1500], ['Q2 2023', 200]])
  })
  it('keeps supporting and opposing apart', () => {
    const months = [{ month: '2026-09', supports: 100, opposes: 40, count: 3, as_of: '2026-12-21', filing_id: '9' }]
    expect(spendSeries(months, 'supports', 2026).find(b => b.key === '2026-09')?.value).toBe(100)
    expect(spendSeries(months, 'opposes', 2026).find(b => b.key === '2026-09')?.value).toBe(40)
  })
  it('picks four or fewer readable gridlines', () => {
    expect(axisSteps(0)).toEqual([])
    expect(axisSteps(123_000)).toEqual([50_000, 100_000, 150_000])
    expect(axisSteps(9000).length).toBeLessThanOrEqual(4)
  })
})

describe('donor directory query', () => {
  it('reads the URL and falls back to defaults', () => {
    expect(parseDonorQuery({})).toEqual(DEFAULT_DONOR_QUERY)
    expect(parseDonorQuery({ kind: 'super', state: 'VA', sort: 'opposes', q: ' realtors ' }))
      .toEqual({ kind: 'super', state: 'va', q: 'realtors', sort: 'opposes', desc: true })
    expect(parseDonorQuery({ kind: 'nope', sort: 'nope', state: 'virginia' })).toEqual(DEFAULT_DONOR_QUERY)
    expect(parseDonorQuery({ sort: 'name' }).desc).toBe(false)
  })
  it('writes only what differs from the defaults', () => {
    expect(donorQueryToRoute(DEFAULT_DONOR_QUERY)).toEqual({})
    expect(donorQueryToRoute({ ...DEFAULT_DONOR_QUERY, kind: 'party', sort: 'name', desc: true })).toEqual({ kind: 'party', sort: 'name', dir: 'desc' })
  })
})
