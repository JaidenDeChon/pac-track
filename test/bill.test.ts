import { describe, expect, it } from 'vitest'
import { billFixture } from '../server/fixtures/bill-us-119-s-1582'
import { billTimeline, daysBetween, ldaTypeLabel, ordinal, tally } from '../app/utils/bill'

describe('bill helpers', () => {
  it('names LDA filing types', () => {
    expect(ldaTypeLabel('Q2')).toBe('Q2 report')
    expect(ldaTypeLabel('4A')).toBe('Q4 amendment')
    expect(ldaTypeLabel('3T')).toBe('Q3 termination')
    expect(ldaTypeLabel('RR')).toBe('Registration')
  })

  it('writes ordinals and tallies', () => {
    expect(ordinal(119)).toBe('119th')
    expect(ordinal(101)).toBe('101st')
    expect(ordinal(112)).toBe('112th')
    expect(tally({ yea: 68, nay: 30 })).toBe('68–30')
  })

  it('counts days between dates', () => {
    expect(daysBetween('2025-03-19', '2025-06-17')).toBe(90)
  })
})

describe('bill fixture (design draft)', () => {
  it('has member positions that match each roll call tally', () => {
    for (const rc of billFixture.roll_calls) {
      if (!rc.members.length) continue
      for (const p of ['yea', 'nay', 'present', 'not_voting'] as const) {
        expect(rc.members.filter(m => m.position === p).length, `${rc.key} ${p}`).toBe(rc[p])
      }
      const byParty = rc.by_party.reduce((s, r) => s + r.yea + r.nay + r.present + r.not_voting, 0)
      expect(byParty, rc.key).toBe(rc.yea + rc.nay + rc.present + rc.not_voting)
    }
  })

  it('ties every LD-203 contribution to a member and a filing', () => {
    const senate = billFixture.roll_calls.find(r => r.key === 'senate-119-1-318')!
    const keys = new Set(senate.members.map(m => m.key))
    const reports = new Set(billFixture.contribution_reports.map(r => r.filing_uuid))
    for (const c of billFixture.contributions) {
      expect(keys.has(c.member_key), c.member_key).toBe(true)
      expect(reports.has(c.filing_uuid)).toBe(true)
      expect(c.as_of).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    }
  })

  it('puts every lobbying filing in one tab', () => {
    for (const f of billFixture.lobbying.list) expect(['current', 'earlier', 'after']).toContain(f.version)
  })

  it('builds the timeline from the actions, with phases per chamber run', () => {
    const t = billTimeline(billFixture)
    expect(t.events).toHaveLength(billFixture.actions.length)
    expect(t.phases.map(p => p.label)).toEqual(['In the Senate', 'In the House', 'Becoming law'])
    expect(t.phases[0]!.from).toBe('2025-05-01')
    expect(t.phases[0]!.to).toBe('2025-06-17')
  })
})
