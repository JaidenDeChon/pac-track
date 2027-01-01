import { describe, expect, it } from 'vitest'
import { formatCount, formatDate, formatStamp, formatUsd } from '../app/utils/format'

describe('formatCount', () => {
  it('separates thousands', () => {
    expect(formatCount(1234)).toBe('1,234')
    expect(formatCount(7)).toBe('7')
  })
})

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
