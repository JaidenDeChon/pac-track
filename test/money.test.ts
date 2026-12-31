import { describe, expect, it } from 'vitest'
import type { CommitteeDonor, LinkedCampaignSummary } from '../shared/types/official'
import {
  campaignReport, compactUsd, donutPaths, formatShare, mapBin, mapThresholds, pacSlices, signedUsd, sumUsd
} from '../app/utils/money'

const pac = (name: string, direct: number, over: Partial<CommitteeDonor> = {}): CommitteeDonor => ({
  slug: name.toLowerCase().replace(/\W+/g, '-'), name, fec_id: null, committee_type: 'Q', designation: null,
  org_type: null, connected_org: null, state: 'dc', is_party: false, direct, direct_count: 1, jfc: 0, jfc_count: 0,
  earmarked: 0, earmarked_count: 0, first_on: null, last_on: null, as_of: '2026-12-13', filing_id: '1', ...over
})

describe('money formats', () => {
  it('shortens big amounts', () => {
    expect(compactUsd(4_840_000)).toBe('$4.84M')
    expect(compactUsd(503_162.83)).toBe('$503K')
    expect(compactUsd(9000)).toBe('$9,000')
    expect(compactUsd(-25_000)).toBe('−$25K')
  })
  it('signs refunds and formats shares', () => {
    expect(signedUsd(-1000)).toBe('−$1,000')
    expect(formatShare(1, 3)).toBe('33.3%')
    expect(formatShare(1, 0)).toBe('0.0%')
  })
  it('adds in cents', () => {
    expect(sumUsd([0.1, 0.2])).toBe(0.3)
  })
})

describe('pacSlices', () => {
  it('gives $10,000 givers their own slice and groups the rest in $1,000 ranges', () => {
    const s = pacSlices([
      pac('A', 10_000), pac('B', 15_000), pac('C', 5_000), pac('D', 5_999), pac('E', 2_500),
      pac('F', 1_999), pac('G', 500), pac('Party', 30_000, { is_party: true }), pac('Refund', -1_000)
    ])
    expect(s.solo.map(p => p.name)).toEqual(['B', 'A'])
    expect(s.bands.map(b => [b.label, b.members.length, b.amount])).toEqual([
      ['$5,000 to $5,999', 2, 10_999],
      ['$2,000 to $2,999', 1, 2_500],
      ['Under $2,000', 2, 2_499]
    ])
    expect(s.given).toBe(40_998)
    expect(s.refunds.map(p => p.name)).toEqual(['Refund'])
  })
  it('caps own slices and puts the remaining large givers in one group', () => {
    const many = Array.from({ length: 15 }, (_, i) => pac(`P${String(i).padStart(2, '0')}`, 10_000))
    const s = pacSlices(many)
    expect(s.solo).toHaveLength(12)
    expect(s.bands).toEqual([expect.objectContaining({ label: '$10,000 or more', amount: 30_000 })])
  })
})

const summary = (over: Partial<LinkedCampaignSummary>): LinkedCampaignSummary => ({
  cycle: 2026, fec_candidate_id: 'S4AZ00139', coverage_end_on: '2026-09-30', receipts: 1000,
  individual_contributions: 600, committee_contributions: 300, party_contributions: 0,
  candidate_contributions: 0, candidate_loans: 0, other_loans: 0, transfers_from_authorized: 50,
  individual_refunds: 0, committee_refunds: 0, disbursements: 800, cash_start: 0, cash_end: 400, debts: 10,
  as_of: '2026-12-19', source_file: 'weball26', ...over
})

describe('campaignReport', () => {
  it('lists the reported parts and the rest of receipts as other', () => {
    const r = campaignReport([summary({})])!
    expect(r.receipts).toBe(1000)
    expect(r.parts.find(p => p.key === 'other')?.amount).toBe(50)
    expect(r.cashEnd).toBe(400)
  })
  it('adds flows across cycles and keeps cash from the newest report', () => {
    const r = campaignReport([
      summary({ cycle: 2024, coverage_end_on: '2024-12-31', receipts: 500, individual_contributions: 500, committee_contributions: 0, transfers_from_authorized: 0, cash_end: 90 }),
      summary({})
    ])!
    expect(r.receipts).toBe(1500)
    expect(r.cashEnd).toBe(400)
    expect(r.parts.find(p => p.key === 'individual_contributions')?.amount).toBe(1100)
  })
  it('counts a campaign once when the FEC lists it under two candidate IDs', () => {
    const r = campaignReport([summary({ fec_candidate_id: 'H0AZ07043' }), summary({ fec_candidate_id: 'S0AZ00139' })])!
    expect(r.receipts).toBe(1000)
    expect(r.disbursements).toBe(800)
    expect(r.parts.find(p => p.key === 'committee_contributions')?.amount).toBe(300)
    expect(r.candidateIds).toEqual(['H0AZ07043', 'S0AZ00139'])
  })
  it('keeps the fuller row when one candidate ID also covers a second committee', () => {
    const r = campaignReport([
      summary({ fec_candidate_id: 'H0AZ07043', cash_start: 200 }),
      summary({ fec_candidate_id: 'S0AZ00139', cash_start: 200, receipts: 1300, individual_contributions: 900, cash_end: 450 })
    ])!
    expect(r.receipts).toBe(1300)
    expect(r.cashEnd).toBe(450)
  })
  it('adds two campaigns that raised their own money in one cycle', () => {
    const house = summary({ fec_candidate_id: 'H0AZ07043', receipts: 250, individual_contributions: 200, committee_contributions: 50, cash_end: 10 })
    expect(campaignReport([summary({}), house])!.receipts).toBe(1250)
  })
  it('does not treat zeros as a match', () => {
    const house = summary({ fec_candidate_id: 'H0AZ07043', receipts: 250, individual_contributions: 250, committee_contributions: 0, cash_end: 0 })
    const senate = summary({ receipts: 700, individual_contributions: 700, committee_contributions: 0, cash_end: 0 })
    expect(campaignReport([house, senate])!.receipts).toBe(950)
  })
  it('goes by the committees when the FEC links both candidate IDs to some', () => {
    const first = summary({ fec_candidate_id: 'H6VA11249', committee_ids: ['principal', 'authorized'], receipts: 1000, individual_contributions: 700, cash_end: 400 })
    const second = summary({ fec_candidate_id: 'H6VA11264', committee_ids: ['authorized'], receipts: 250, individual_contributions: 250, committee_contributions: 0, cash_end: 0 })
    expect(campaignReport([first, second])!.receipts).toBe(1000)
  })
  it('adds two campaigns with their own committees, even when they report an equal amount', () => {
    const house = summary({ fec_candidate_id: 'H8TX32098', committee_ids: ['house'], receipts: 250 })
    const senate = summary({ fec_candidate_id: 'S4TX00722', committee_ids: ['senate'] })
    expect(campaignReport([house, senate])!.receipts).toBe(1250)
  })
  it('goes by the amounts when one candidate ID has no committee', () => {
    const old = summary({ fec_candidate_id: 'H4AZ07043', committee_ids: [] })
    const current = summary({ fec_candidate_id: 'S4AZ00139', committee_ids: ['gallego'] })
    const separate = summary({ fec_candidate_id: 'H8IA01094', committee_ids: [], receipts: 250, individual_contributions: 200, committee_contributions: 50, cash_end: 10 })
    expect(campaignReport([old, current])!.receipts).toBe(1000)
    expect(campaignReport([separate, current])!.receipts).toBe(1250)
  })
  it('returns null with no reports', () => {
    expect(campaignReport([])).toBeNull()
  })
})

describe('donutPaths', () => {
  it('draws positive slices only and a full ring for one slice', () => {
    const paths = donutPaths([3, 0, 1])
    expect(paths[0]).toMatch(/^M/)
    expect(paths[1]).toBeNull()
    expect(donutPaths([5])[0]!.match(/M/g)).toHaveLength(2)
  })
})

describe('map shading', () => {
  it('rounds thresholds and bins values', () => {
    const t = mapThresholds([100_000, 3000, 0])
    expect(t).toEqual([5000, 20_000, 50_000, 100_000])
    expect(mapBin(0, t)).toBe(0)
    expect(mapBin(4000, t)).toBe(1)
    expect(mapBin(100_000, t)).toBe(5)
    expect(mapThresholds([])).toEqual([])
  })
})

describe('labels and grouping', async () => {
  const { committeeTypeLabel, employerLabel, totalsBy } = await import('../app/utils/money')
  it('names committee types and empty employers', () => {
    expect(committeeTypeLabel('O')).toBe('Super PAC')
    expect(committeeTypeLabel(null)).toBe('Type not listed')
    expect(employerLabel('')).toBe('No employer listed')
  })
  it('sums one amount per key', () => {
    expect(totalsBy([{ s: 'dc', a: 0.1 }, { s: 'dc', a: 0.2 }, { s: 'az', a: 1 }], r => r.s, r => r.a)).toEqual({ dc: 0.3, az: 1 })
  })
})

describe('pacSizeGroups', async () => {
  const { pacSizeGroups } = await import('../app/utils/money')
  it('puts every $10,000 giver in one group and the rest in $1,000 ranges', () => {
    const many = [...Array.from({ length: 14 }, (_, i) => pac(`P${i}`, 10_000)), pac('S', 5_500), pac('T', 800), pac('Party', 9_000, { is_party: true })]
    expect(pacSizeGroups(many)).toEqual([
      { key: 'r10000', label: '$10,000 or more', amount: 140_000, count: 14 },
      { key: 'r5000', label: '$5,000 to $5,999', amount: 5_500, count: 1 },
      { key: 'r0', label: 'Under $2,000', amount: 800, count: 1 }
    ])
  })
})
