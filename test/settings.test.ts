import { describe, expect, it } from 'vitest'
import { DEFAULT_ISSUES, MAX_ISSUES } from '../app/utils/issues'
import { DEFAULT_SETTINGS, parseSettings } from '../app/utils/settings'

describe('parseSettings', () => {
  it('falls back to defaults for empty or broken input', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS)
    expect(parseSettings('{oops')).toEqual(DEFAULT_SETTINGS)
    expect(parseSettings('42')).toEqual(DEFAULT_SETTINGS)
  })

  it('defaults to the top 3 issues by Pew rank', () => {
    expect(parseSettings(null).issues).toEqual(DEFAULT_ISSUES)
    expect(DEFAULT_ISSUES).toHaveLength(MAX_ISSUES)
  })

  it('keeps known issues only, without duplicates, up to the limit', () => {
    const s = parseSettings(JSON.stringify({ issues: ['gun-policy', 'nope', 'gun-policy', 'housing', 'crime', 'jobs-wages'] }))
    expect(s.issues).toEqual(['gun-policy', 'housing', 'crime'])
  })

  it('rejects unknown rule and period values', () => {
    const s = parseSettings(JSON.stringify({ cardBill: 'random', period: '1999' }))
    expect(s.cardBill).toBe('latest-vote')
    expect(s.period).toBe('2026')
  })

  it('keeps valid choices', () => {
    const s = parseSettings(JSON.stringify({ cardBill: 'most-money', period: 'career' }))
    expect(s.cardBill).toBe('most-money')
    expect(s.period).toBe('career')
  })
})
