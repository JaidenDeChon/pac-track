import { describe, expect, it } from 'vitest'
import { doubtSourceUrl } from '../app/utils/linkDoubts'

describe('link doubts', () => {
  it('links an FEC candidate ID to its FEC page, and nothing else', () => {
    expect(doubtSourceUrl({ scheme: 'fec_candidate', value: 'H0CA36011' })).toBe('https://www.fec.gov/data/candidate/H0CA36011/')
    expect(doubtSourceUrl({ scheme: 'fec_candidate', value: 'x/../y' })).toBeNull()
    expect(doubtSourceUrl({ scheme: 'bioguide', value: 'F000001' })).toBeNull()
  })
})
