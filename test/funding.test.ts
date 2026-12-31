import { describe, expect, it } from 'vitest'
import type { DonorFunding, FundingList } from '../shared/types/donor'
import { funderJob, funderName, fundingFigures, fundingGap, largestList } from '../app/utils/funding'

const list = (over: Partial<FundingList>): FundingList => ({
  giver: 'individual', money: 'direct', amount: 1000, gifts: 1, funders: 1, last_on: '2026-09-30', as_of: '2026-12-27', filing_id: '900',
  rows: [{ name: 'DOE, JANE', amount: 1000, gifts: 1 }], ...over
})
const funding = (over: Partial<DonorFunding>): DonorFunding => ({
  cycle: 2026, jurisdiction: 'us', loaded_as_of: '2026-12-27', candidate: null,
  reported: { receipts: 5000, coverage_end_on: '2026-11-23', as_of: '2026-12-29', source_file: 'webk26' }, lists: [], ...over
})

describe('fundingFigures', () => {
  const figures = fundingFigures([
    list({ amount: 9000, gifts: 2, filing_id: '1000' }),
    list({ giver: 'employer', amount: 500, gifts: 4, filing_id: '999' }),
    list({ money: 'earmarked', amount: 300 }),
    list({ giver: 'committee', money: 'transfer', amount: 80000, as_of: '2026-12-26' })
  ])
  const of = (key: string) => figures.find(f => f.key === key)!

  it('adds named and unnamed people, and no two kinds of money', () => {
    expect(of('individuals')).toMatchObject({ amount: 9500, gifts: 6, filing: '1000', asOf: '2026-12-27' })
    expect(of('conduits').amount).toBe(300)
    expect(of('transfers')).toMatchObject({ amount: 80000, asOf: '2026-12-26' })
  })

  it('leaves a kind with nothing on file empty, not zero', () => {
    expect(of('organizations').amount).toBeNull()
    expect(of('committees').amount).toBeNull()
  })
})

describe('largestList', () => {
  it('is the list with the most money that has rows', () => {
    const big = list({ giver: 'organization', amount: 50000 })
    expect(largestList([list({}), big, list({ giver: 'committee', amount: 90000, rows: [] })])).toBe(big)
    expect(largestList([])).toBeNull()
  })
})

describe('fundingGap', () => {
  const text = (f: DonorFunding | null, type: string | null = 'Q') => fundingGap(f, type, '2026')?.text

  it('says nothing when there are lists', () => {
    expect(fundingGap(funding({ lists: [list({})] }), 'Q', '2026')).toBeNull()
  })

  it('says why there is nothing to show', () => {
    expect(text(null)).toMatch(/^Unavailable: .*could not be loaded/)
    expect(text(funding({ loaded_as_of: null }))).toMatch(/^Unavailable: .*2026 are not loaded yet/)
    expect(text(funding({ jurisdiction: 'az' }))).toMatch(/^Unavailable: state filings/)
    expect(text(funding({}), 'I')).toMatch(/^Unavailable: this filer reports its spending/)
    expect(text(funding({ reported: null }))).toMatch(/^Unavailable: .*no report of receipts/)
    expect(text(funding({}))).toMatch(/reported \$5,000 in total receipts through Nov 23, 2026/)
  })

  it('says a committee had no receipts only when its reports say so', () => {
    expect(text(funding({ reported: { receipts: 0, coverage_end_on: null, as_of: '2026-12-29', source_file: 'webk26' } })))
      .toBe('This committee reported no receipts.')
  })

  it('sends readers of a campaign committee to the candidate', () => {
    const candidate = { slug: 'jane-doe', full_name: 'Jane Doe' }
    expect(fundingGap(funding({ candidate, reported: null }), 'H', '2026')).toMatchObject({ candidate })
  })
})

describe('names as filed', () => {
  const row = { name: 'WYNN, STEPHEN A. III', amount: 1, gifts: 1 }
  it('puts people in mixed case, and keeps initials of organizations', () => {
    expect(funderName(row, 'individual')).toBe('Wynn, Stephen A. III')
    expect(funderName({ ...row, name: 'O\'BRIEN-LEE, PAT' }, 'individual')).toBe('O\'Brien-Lee, Pat')
    expect(funderName({ ...row, name: 'NRCC' }, 'committee')).toBe('NRCC')
    expect(funderName({ ...row, name: '' }, 'employer')).toBe('No employer listed')
  })
  it('says a repeated occupation and employer once', () => {
    expect(funderJob({ ...row, occupation: 'RETIRED', employer: 'RETIRED' })).toBe('Retired')
    expect(funderJob({ ...row, occupation: 'PHYSICIAN', employer: 'ACME CLINIC' })).toBe('Physician, Acme Clinic')
    expect(funderJob(row)).toBe('')
  })
})
