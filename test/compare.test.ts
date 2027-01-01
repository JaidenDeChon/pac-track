import { describe, expect, it } from 'vitest'
import type { CampaignSummary, CommitteeDonor, MoneyTotals, StateTotal } from '../shared/types/official'
import type { DonorRecipient, DonorTotals } from '../shared/types/donor'
import { compareQueryToRoute, DEFAULT_COMPARE_QUERY, parseCompareQuery } from '../shared/utils/compare'
import {
  barWidth, chosenFilings, cyclesLabel, donorGroups, donorPeriodNotes, filingOptions, homeStateRows, officialGroups,
  officialPeriodNotes, partyRows, receiptRows, sharedPacs, sharedRecipients, sortShared, type ComparedDonor, type ComparedOfficial
} from '../app/utils/compare'

const totals = (over: Partial<MoneyTotals> = {}): MoneyTotals => ({
  direct_individual: 0, direct_individual_count: 0, direct_pac: 0, direct_pac_count: 0, direct_party: 0, direct_party_count: 0,
  direct_as_of: '2026-12-20', direct_filing_id: '100',
  earmarked: 0, earmarked_count: 0, earmarked_as_of: '2026-12-20', earmarked_filing_id: '101',
  outside_support: 0, outside_support_count: 0, outside_oppose: 0, outside_oppose_count: 0, outside_as_of: null, outside_filing_id: null,
  candidate_contributions: 0, candidate_contributions_count: 0, candidate_loans: 0, candidate_loans_count: 0,
  candidate_loan_repayments: 0, candidate_loan_repayments_count: 0, self_as_of: '2026-12-20', self_filing_id: null,
  jfc_transfers: 0, jfc_transfers_count: 0, jfc_as_of: '2026-12-20', jfc_filing_id: null,
  coordinated_party: 0, coordinated_party_count: 0, coordinated_as_of: '2026-12-20', coordinated_filing_id: null,
  own_committee_transfers: 0, own_committee_transfers_count: 0, own_transfers_as_of: '2026-12-20', own_transfers_filing_id: null, ...over
})
const report = (over: Partial<CampaignSummary> = {}): CampaignSummary => ({
  cycle: 2026, fec_candidate_id: 'S0AA00001', coverage_end_on: '2026-09-30', receipts: 1000, individual_contributions: 1000,
  committee_contributions: 0, party_contributions: 0, candidate_contributions: 0, candidate_loans: 0, other_loans: 0,
  transfers_from_authorized: 0, individual_refunds: 0, committee_refunds: 0, disbursements: 400, cash_start: 0, cash_end: 600,
  debts: 0, as_of: '2026-12-29', source_file: 'weball26', ...over
})
const pac = (slug: string, direct: number, over: Partial<CommitteeDonor> = {}): CommitteeDonor => ({
  slug, name: slug.toUpperCase(), fec_id: null, committee_type: 'Q', designation: null, org_type: null, connected_org: null,
  state: 'dc', is_party: false, direct, direct_count: 1, jfc: 0, jfc_count: 0, earmarked: 0, earmarked_count: 0,
  first_on: null, last_on: null, as_of: '2026-12-20', filing_id: `f-${slug}`, ...over
})
const fromState = (state: string, direct: number, earmarked = 0): StateTotal => ({
  state, direct, direct_count: 1, earmarked, earmarked_count: 1, as_of: '2026-12-20', filing_id: '1'
})
const official = (slug: string, over: Partial<ComparedOfficial> = {}): ComparedOfficial => ({
  person: { slug, full_name: slug, first_name: null, last_name: slug, suffix: null, nickname: null, photo_path: null, photo_credit: null, photo_source_url: null },
  cycle: 2026, cycles: [2026], terms: [], candidacies: [], doubts: [], summaries: [report()],
  money: [{ jurisdiction: 'us', totals: totals(), pacs: [], states: [] }], ...over
})
const withMoney = (slug: string, money: Partial<ComparedOfficial['money'][number]>, over: Partial<ComparedOfficial> = {}) =>
  official(slug, { money: [{ jurisdiction: 'us', totals: totals(), pacs: [], states: [], ...money }], ...over })

const recipient = (slug: string, over: Partial<DonorRecipient> = {}): DonorRecipient => ({
  slug, full_name: slug, first_name: null, last_name: slug, party: 'DEM', jurisdiction: 'us', chamber: 'upper', state: 'az', district: null,
  in_office: true, direct: 0, direct_count: 0, jfc: 0, jfc_count: 0, first_on: null, last_on: null, gift_as_of: '2026-12-20', gift_filing_id: `g-${slug}`,
  supports: 0, supports_count: 0, opposes: 0, opposes_count: 0, spend_as_of: '2026-12-28', spend_filing_id: `s-${slug}`, ...over
})
const donor = (slug: string, recipients: DonorRecipient[], over: Partial<DonorTotals> = {}): ComparedDonor => ({
  committee: {
    slug, name: slug.toUpperCase(), fec_id: null, jurisdiction: 'us', state_filer_id: null, committee_type: 'Q', designation: null, org_type: null,
    connected_org: null, party: null, state: null, website: null, kind: 'pac', as_of: '2026-12-29', source_filing_id: null, logo_path: null
  },
  cycle: 2026, cycles: [2026], recipients,
  totals: {
    direct: 0, direct_count: 0, direct_recipients: 0, direct_as_of: '2026-12-20', direct_filing_id: '7', jfc: 0, jfc_count: 0, jfc_recipients: 0,
    jfc_as_of: null, jfc_filing_id: null, supports: 0, supports_count: 0, supports_recipients: 0, opposes: 0, opposes_count: 0, opposes_recipients: 0,
    outside_as_of: null, outside_filing_id: null, ...over
  }
})

describe('comparison in the URL', () => {
  it('reads and writes the same comparison', () => {
    const query = { type: 'donors', a: 'one-pac', b: 'two-pac', kind: 'opposes', sort: 'b' }
    expect(compareQueryToRoute(parseCompareQuery(query))).toEqual(query)
  })
  it('leaves defaults out and drops malformed values', () => {
    expect(compareQueryToRoute(DEFAULT_COMPARE_QUERY)).toEqual({})
    expect(parseCompareQuery({ type: 'bills', a: '../x', b: ['mark-kelly', 'y'], filings: 'usa', sort: '1' }))
      .toEqual({ ...DEFAULT_COMPARE_QUERY, b: 'mark-kelly' })
  })
})

describe('two officials', () => {
  const row = (sides: { a: ComparedOfficial, b: ComparedOfficial }, key: string) =>
    officialGroups(sides, 'us').flatMap(g => g.rows).find(r => r.key === key)

  it('shows each kind on its own line with its data date and filing', () => {
    const sides = { a: withMoney('a', { totals: totals({ direct_pac: 5000 }) }), b: withMoney('b', { totals: totals({ direct_pac: 200 }) }) }
    expect(row(sides, 'pac')).toMatchObject({
      label: 'From PACs', a: { amount: 5000, exact: '$5,000', asOf: '2026-12-20', source: 'FEC filing 100' }, b: { amount: 200 }
    })
  })
  it('keeps a kind that is not loaded apart from zero', () => {
    const sides = { a: official('a'), b: withMoney('b', { totals: totals({ outside_as_of: '2026-12-28' }) }) }
    expect(row(sides, 'ofor')).toMatchObject({ a: null, b: { amount: 0, text: '$0' } })
  })
  it('lists other campaigns\' money as its own kind, and only when a side has some', () => {
    const plain = { a: official('a'), b: official('b') }
    expect(row(plain, 'own')).toBeUndefined()
    const moved = { ...plain, b: withMoney('b', { totals: totals({ own_committee_transfers: 300 }) }) }
    expect(row(moved, 'own')).toMatchObject({ label: 'From the candidate\'s other campaigns', a: { amount: 0 }, b: { amount: 300 } })
    expect(row(moved, 'pac')?.b?.amount).toBe(0)
  })
  it('shows each campaign\'s receipts as shares of its own total', () => {
    const rows = receiptRows({
      a: official('a', { summaries: [report({ individual_contributions: 750, candidate_loans: 250 })] }), b: official('b', { summaries: [] })
    }, 'us')
    expect(rows).toMatchObject([
      { key: 'individual_contributions', a: { text: '75.0%', note: '$750', source: 'FEC file weball26' }, b: null },
      { key: 'candidate_loans', a: { text: '25.0%' }, b: null }
    ])
  })
  it('compares the share from each person\'s own state', () => {
    const sides = {
      a: withMoney('a', { states: [fromState('az', 300), fromState('ca', 600), fromState('', 100)] }),
      b: withMoney('b', { states: [fromState('tx', 50, 10)] })
    }
    const [direct, conduits] = homeStateRows(sides, { a: 'az', b: 'tx' }, 'us')
    expect(direct).toMatchObject({ a: { text: '30.0%', note: 'Arizona, of $1,000' }, b: { text: '100.0%' } })
    expect(conduits).toMatchObject({ a: null, b: { text: '100.0%' } })
  })
  it('finds PACs that gave to both, leaving out parties and net refunds', () => {
    const shared = sharedPacs({
      a: withMoney('a', { pacs: [pac('x', 5000), pac('y', 100), pac('z', 1), pac('party', 9, { is_party: true })] }),
      b: withMoney('b', { pacs: [pac('x', 1000), pac('y', -50), pac('party', 9, { is_party: true })] })
    }, 'us')
    expect(shared).toMatchObject({ onlyA: 2, onlyB: 0, rows: [{ key: 'x', to: '/donors/x', a: { amount: 5000, source: 'FEC filing f-x' }, b: { amount: 1000 } }] })
  })
  it('picks filings both people have, else the reader\'s choice', () => {
    const state = { jurisdiction: 'az', totals: totals(), pacs: [], states: [] }
    const sides = { a: official('a', { money: [...official('a').money, state] }), b: official('b', { money: [state] }) }
    expect(filingOptions(sides)).toEqual(['us', 'az'])
    expect(chosenFilings(sides, null)).toBe('az')
    expect(chosenFilings(sides, 'us')).toBe('us')
    expect(chosenFilings(sides, 'tx')).toBe('az')
    expect(officialGroups(sides, 'az').flatMap(g => g.rows).find(r => r.key === 'raised')).toMatchObject({ a: null, b: null })
  })
})

describe('two donors', () => {
  it('keeps giving and outside spending on separate lines', () => {
    const rows = donorGroups({
      a: donor('a', [], { direct: 10_000, direct_recipients: 2 }),
      b: donor('b', [], { supports: 7000, supports_recipients: 1, outside_as_of: '2026-12-28', outside_filing_id: '8' })
    }).flatMap(g => g.rows)
    expect(rows.map(r => [r.key, r.a?.amount ?? null, r.b?.amount ?? null])).toEqual([['direct', 10_000, 0], ['supports', null, 7000], ['opposes', null, 0]])
    expect(rows[0]?.a?.note).toBe('2 candidates')
  })
  it('splits each donor\'s own giving by party', () => {
    const [dem, rep] = partyRows({
      a: donor('a', [recipient('p', { direct: 750 }), recipient('q', { direct: 250, party: 'REP' })]),
      b: donor('b', [recipient('q', { direct: 90, party: 'REP' })])
    })
    expect(dem).toMatchObject({ label: 'Democratic', a: { text: '75.0%', note: '$750 to 1 candidate' }, b: { text: '0.0%' } })
    expect(rep).toMatchObject({ a: { text: '25.0%' }, b: { text: '100.0%' } })
  })
  it('lists candidates in common for one kind of money at a time', () => {
    const sides = {
      a: donor('a', [recipient('p', { direct: 500, supports: 90 }), recipient('q', { opposes: 10 })]),
      b: donor('b', [recipient('p', { direct: 100 }), recipient('q', { opposes: 20 })])
    }
    expect(sharedRecipients(sides, 'direct').rows.map(r => r.key)).toEqual(['p'])
    expect(sharedRecipients(sides, 'supports')).toEqual({ rows: [], onlyA: 1, onlyB: 0 })
    expect(sharedRecipients(sides, 'opposes').rows[0]).toMatchObject({ key: 'q', sub: 'Senate · AZ', b: { amount: 20, asOf: '2026-12-28', source: 'FEC filing s-q' } })
  })
})

describe('periods', () => {
  it('says nothing when both sides cover the same period', () => {
    expect(officialPeriodNotes({ a: official('a'), b: official('b') }, 2026, 'us')).toEqual([])
    expect(donorPeriodNotes({ a: donor('a', []), b: donor('b', []) }, 2026)).toEqual([])
  })
  it('names the dates when the campaigns\' reports end on different ones', () => {
    const [note] = officialPeriodNotes({ a: official('a'), b: official('b', { summaries: [report({ coverage_end_on: '2026-11-23' })] }) }, 2026, 'us')
    expect(note).toContain('a, Sep 30, 2026; b, Nov 23, 2026')
  })
  it('names the years on file for career, and a side with nothing', () => {
    expect(donorPeriodNotes({ a: { ...donor('a', []), cycles: [2026, 2024] }, b: donor('b', []) }, null)[0]).toContain('A, 2024 to 2026; B, 2026')
    expect(officialPeriodNotes({ a: official('a', { money: [], summaries: [] }), b: official('b') }, 2026, 'us'))
      .toEqual(['No campaign finance filings on file for a for 2026.'])
  })
  it('labels cycles, naming each when some are missing', () => {
    expect(cyclesLabel([2026, 2022, 2024])).toBe('2022 to 2026')
    expect(cyclesLabel([2026, 2018])).toBe('2018, 2026')
    expect(cyclesLabel([])).toBe('none on file')
  })
})

describe('bars and order', () => {
  const value = (amount: number) => ({ amount, text: '', exact: '', asOf: null, source: null })
  it('draws nothing for refunds and missing values, and a sliver for small amounts', () => {
    expect([barWidth(null, 10), barWidth(value(-5), 10), barWidth(value(5), 10), barWidth(value(1), 1_000_000)]).toEqual([0, 0, 50, 1])
  })
  it('sorts by either side, the larger amount or name', () => {
    const rows = [
      { key: 'n', label: 'N', a: value(1), b: value(9) },
      { key: 'm', label: 'M', a: value(5), b: value(2) }
    ]
    const order = (sort: Parameters<typeof sortShared>[1]) => sortShared(rows, sort).map(r => r.key).join('')
    expect([order('largest'), order('a'), order('b'), order('name')]).toEqual(['nm', 'mn', 'nm', 'mn'])
  })
})
