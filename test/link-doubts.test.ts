import { describe, expect, it } from 'vitest'
import { doubtSourceUrl, shownDoubts, type LinkDoubt } from '../app/utils/linkDoubts'

const doubt = (value: string, reason: LinkDoubt['reason'], status: LinkDoubt['status'] = 'open'): LinkDoubt =>
  ({ scheme: 'fec_candidate', value, reason, note: `${value} note`, status, as_of: '2026-12-17' })

describe('link doubts', () => {
  it('shows open doubts and filings found to belong to someone else, in a stable order', () => {
    const list = [doubt('H6FL24111', 'listed_on_thin_evidence'), doubt('H0CA36011', 'party_differs'), doubt('H2CA36001', 'party_differs', 'confirmed'), doubt('H8CA36002', 'party_differs', 'wrong')]
    expect(shownDoubts(list).map(d => d.value)).toEqual(['H0CA36011', 'H6FL24111', 'H8CA36002'])
  })

  it('links an FEC candidate ID to its FEC page, and nothing else', () => {
    expect(doubtSourceUrl({ scheme: 'fec_candidate', value: 'H0CA36011' })).toBe('https://www.fec.gov/data/candidate/H0CA36011/')
    expect(doubtSourceUrl({ scheme: 'fec_candidate', value: 'x/../y' })).toBeNull()
    expect(doubtSourceUrl({ scheme: 'bioguide', value: 'F000001' })).toBeNull()
  })
})
