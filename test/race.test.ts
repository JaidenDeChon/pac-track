import { describe, expect, it } from 'vitest'
import type { CampaignSummary, MoneyTotals } from '../shared/types/official'
import type { Race, RaceCandidate } from '../shared/types/race'
import {
  COMPARE_KINDS, fecRaceUrl, hasMoney, inStateShare, parseRaceSort, raceEyebrow, raceTitle,
  candidateResult, reportedReceipts, sortCandidates, splitCandidates, splitFinalists
} from '../app/utils/race'

const race = (over: Partial<Race> = {}): Race => ({
  jurisdiction: 'us', state: 'az', chamber: 'lower', district: '06', year: 2026,
  election_type: 'general', election_date: null, office_slug: 'house-06', ...over
})

const totals = (over: Partial<MoneyTotals> = {}): MoneyTotals => ({
  direct_individual: 0, direct_individual_count: 0, direct_pac: 0, direct_pac_count: 0, direct_party: 0, direct_party_count: 0,
  direct_as_of: '2026-12-13', direct_filing_id: '1200', earmarked: 0, earmarked_count: 0, earmarked_as_of: null, earmarked_filing_id: null,
  outside_support: 0, outside_support_count: 0, outside_oppose: 0, outside_oppose_count: 0, outside_as_of: null, outside_filing_id: null,
  candidate_contributions: 0, candidate_contributions_count: 0, candidate_loans: 0, candidate_loans_count: 0,
  candidate_loan_repayments: 0, candidate_loan_repayments_count: 0, self_as_of: null, self_filing_id: null,
  jfc_transfers: 0, jfc_transfers_count: 0, jfc_as_of: null, jfc_filing_id: null,
  coordinated_party: 0, coordinated_party_count: 0, coordinated_as_of: null, coordinated_filing_id: null, ...over
})

const summary = (receipts: number, over: Partial<CampaignSummary> = {}): CampaignSummary => ({
  cycle: 2026, fec_candidate_id: 'H6AZ06001', coverage_end_on: '2026-11-23', receipts, individual_contributions: receipts,
  committee_contributions: 0, party_contributions: 0, candidate_contributions: 0, candidate_loans: 0, other_loans: 0,
  transfers_from_authorized: 0, individual_refunds: 0, committee_refunds: 0, disbursements: receipts / 2,
  cash_start: 0, cash_end: receipts / 2, debts: 0, as_of: '2026-12-19', source_file: 'weball26', ...over
})

const cand = (slug: string, over: Partial<RaceCandidate> = {}): RaceCandidate => ({
  slug, full_name: slug, first_name: slug.split('-')[0]!, last_name: slug.split('-')[1]!, suffix: null, photo_path: null,
  party: 'DEM', status: 'challenger', on_ballot: null, withdrew_on: null, result: null, holds_seat: false,
  totals: null, summaries: [], in_state: null, call: null, ...over
})

describe('race labels', () => {
  it('names House, at-large, Senate, special and state races', () => {
    expect(raceTitle(race())).toBe('Arizona\'s 6th District')
    expect(raceEyebrow(race())).toBe('U.S. House · AZ-06 · 2026')
    expect(raceTitle(race({ state: 'ak', district: 'at-large' }))).toBe('Alaska at large')
    expect(raceTitle(race({ chamber: 'upper', district: null }))).toBe('U.S. Senate in Arizona')
    expect(raceEyebrow(race({ chamber: 'upper', district: null }))).toBe('U.S. Senate · AZ · 2026')
    expect(raceTitle(race({ state: 'oh', chamber: 'upper', district: null, election_type: 'special' }))).toBe('U.S. Senate in Ohio, special election')
    expect(raceTitle(race({ jurisdiction: 'az', chamber: 'upper', district: '12' }))).toBe('Arizona State Senate District 12')
    expect(raceTitle(race({ district: '11' }))).toBe('Arizona\'s 11th District')
  })

  it('links the FEC\'s own race page for federal races only', () => {
    expect(fecRaceUrl(race())).toBe('https://www.fec.gov/data/elections/house/AZ/06/2026/')
    expect(fecRaceUrl(race({ state: 'ak', district: 'at-large' }))).toBe('https://www.fec.gov/data/elections/house/AK/00/2026/')
    expect(fecRaceUrl(race({ chamber: 'upper', district: null }))).toBe('https://www.fec.gov/data/elections/senate/AZ/2026/')
    expect(fecRaceUrl(race({ jurisdiction: 'az' }))).toBeNull()
  })
})

describe('candidates', () => {
  const a = cand('jo-adams', { summaries: [summary(500_000)], party: 'REP' })
  const b = cand('kim-baker', { summaries: [summary(900_000)] })
  const c = cand('lee-cole', { totals: totals({ outside_oppose: 1_000, outside_as_of: '2026-12-19' }), party: 'LIB' })
  const d = cand('max-dunn')

  it('knows who has money of any kind on file', () => {
    expect([a, b, c, d].map(hasMoney)).toEqual([true, true, true, false])
    expect(hasMoney(cand('ned-eve', { totals: totals() }))).toBe(false)
    expect(splitCandidates([a, b, c, d])).toEqual({ withMoney: [a, b, c], without: [d] })
  })

  it('orders by reported receipts, name or party', () => {
    expect(reportedReceipts(b)).toBe(900_000)
    expect(sortCandidates([a, b, c, d], 'raised').map(x => x.slug)).toEqual(['kim-baker', 'jo-adams', 'lee-cole', 'max-dunn'])
    expect(sortCandidates([d, c, b, a], 'name').map(x => x.slug)).toEqual(['jo-adams', 'kim-baker', 'lee-cole', 'max-dunn'])
    expect(sortCandidates([a, b, c, d], 'party').map(x => x.slug)).toEqual(['kim-baker', 'max-dunn', 'jo-adams', 'lee-cole'])
    expect(parseRaceSort('name')).toBe('name')
    expect(parseRaceSort('total')).toBe('raised')
    expect(parseRaceSort(undefined)).toBe('raised')
  })
})

describe('compare kinds', () => {
  const c = cand('jo-adams', {
    totals: totals({ direct_pac: 10_000, direct_pac_count: 4, direct_individual: 3_000, earmarked: 2_000, earmarked_as_of: '2026-12-13', earmarked_filing_id: '1201' }),
    summaries: [summary(50_000)]
  })
  const value = (key: string) => COMPARE_KINDS.find(k => k.key === key)!.value(c, 'us')

  it('gives each kind its own amount, data date and source', () => {
    expect(value('pac')).toEqual({ amount: 10_000, count: 4, asOf: '2026-12-13', source: 'FEC filing 1200' })
    expect(value('ind')).toMatchObject({ amount: 3_000, source: 'FEC filing 1200' })
    expect(value('conduit')).toMatchObject({ amount: 2_000, source: 'FEC filing 1201' })
    expect(value('raised')).toEqual({ amount: 50_000, count: null, asOf: '2026-12-19', source: 'FEC file weball26' })
    expect(value('cash')).toMatchObject({ amount: 25_000 })
  })

  it('reports a kind as not on file rather than zero when its data is missing', () => {
    expect(value('ofor')).toBeNull()
    expect(COMPARE_KINDS.find(k => k.key === 'raised')!.value(cand('x-y'), 'us')).toBeNull()
  })

  it('has no kind that adds other kinds together', () => {
    expect(COMPARE_KINDS.map(k => k.key)).not.toContain('total')
    expect(new Set(COMPARE_KINDS.map(k => k.key)).size).toBe(COMPARE_KINDS.length)
  })
})

describe('inStateShare', () => {
  it('shares one kind of itemized individual money from the race state', () => {
    const c = cand('jo-adams', {
      in_state: { direct: 3_000, direct_count: 2, earmarked: 500, earmarked_count: 1, all_direct: 4_000, all_earmarked: 2_000,
        unknown_direct: 0, unknown_earmarked: 0, as_of: '2026-12-13', filing_id: '1200' }
    })
    expect(inStateShare(c, 'direct')).toEqual({ inState: 3_000, whole: 4_000, share: 0.75 })
    expect(inStateShare(c, 'earmarked')).toEqual({ inState: 500, whole: 2_000, share: 0.25 })
    expect(inStateShare(cand('x-y'), 'direct')).toEqual({ inState: 0, whole: 0, share: null })
  })
})

describe('splitFinalists', () => {
  it('shows one group until results or ballot data are on file', () => {
    const list = [cand('jo-adams'), cand('kim-baker')]
    expect(splitFinalists(list)).toEqual({ finalists: [], others: list })
  })

  it('leads with finalists, the winner first, and leaves out withdrawn candidates', () => {
    const a = cand('jo-adams', { result: 'lost' })
    const b = cand('kim-baker', { result: 'won' })
    const c = cand('lee-cole', { on_ballot: true, withdrew_on: '2026-09-01' })
    const d = cand('max-dunn')
    const e = cand('ned-eve', { on_ballot: true })
    expect(splitFinalists([a, b, c, d, e])).toEqual({ finalists: [b, a, e], others: [c, d] })
  })
})

describe('candidateResult', () => {
  const call = (over: Partial<NonNullable<RaceCandidate['call']>>) => ({
    source: 'civicapi' as const, source_race_id: '1', votes: 10, pct: 50, percent_reporting: 99, winner: true,
    confirmed: true, result: 'won' as const, confirm_source_url: 'x', confirm_as_of: '2026-11-07', as_of: '2026-11-20', unofficial: true, ...over
  })

  it('shows Won or Lost only for a confirmed call', () => {
    expect(candidateResult(cand('jo-adams', { call: call({}) }))).toBe('won')
    expect(candidateResult(cand('jo-adams', { call: call({ confirmed: false, result: null }) }))).toBeNull()
    expect(candidateResult(cand('jo-adams', { result: 'won' }))).toBe('won')
  })

  it('counts anyone with a general-election result on file as a finalist, the confirmed winner first', () => {
    const a = cand('jo-adams', { call: call({ winner: false, result: 'lost' }) })
    const b = cand('kim-baker', { call: call({}) })
    const c = cand('lee-cole', { call: call({ confirmed: false, result: null, winner: false }) })
    const d = cand('max-dunn')
    expect(splitFinalists([a, b, c, d])).toEqual({ finalists: [b, a, c], others: [d] })
  })
})
