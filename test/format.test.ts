import { describe, expect, it } from 'vitest'
import { formatCount, formatDate, formatStamp, formatUsd } from '../app/utils/format'

describe('formatUsd', () => {
  it('formats whole dollars', () => {
    expect(formatUsd(412300)).toBe('$412,300')
    expect(formatUsd(0)).toBe('$0')
  })
  it('rounds cents', () => {
    expect(formatUsd(1999.6)).toBe('$2,000')
  })
})

describe('formatStamp', () => {
  it('includes the data date and the source filing', () => {
    expect(formatStamp('2026-10-15', 'FEC filing 1849570')).toBe('As of Oct 15, 2026 · FEC filing 1849570')
  })
  it('rejects bad dates', () => {
    expect(() => formatDate('not-a-date')).toThrow()
  })
})

describe('formatCount', () => {
  it('groups thousands', () => {
    expect(formatCount(20817)).toBe('20,817')
  })
})
