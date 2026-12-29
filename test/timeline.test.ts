import { describe, expect, it } from 'vitest'
import { assignLanes, axisTicks, chapterize, cursorFor, dayOf, isoOfDay, lerp, phaseOf, positionForPct, roman, sortEvents, timeScale } from '../app/utils/timeline'

const events = [
  { date: '2025-06-17', title: 'Passed the Senate' },
  { date: '2025-05-01', title: 'Introduced' },
  { date: '2025-07-18', title: 'Law' }
]
const phases = [
  { id: 's', label: 'In the Senate', from: '2025-05-01', to: '2025-06-17' },
  { id: 'h', label: 'In the House', from: '2025-06-23', to: '2025-07-17' },
  { id: 'l', label: 'Becoming law', from: '2025-07-18', to: '2025-07-18' }
]

describe('timeline helpers (ported)', () => {
  it('parses and formats days', () => {
    expect(isoOfDay(dayOf('2025-07-18')!)).toBe('2025-07-18')
    expect(dayOf('nope')).toBeNull()
  })

  it('sorts by date, stable, undated last', () => {
    expect(sortEvents([...events, { date: '', title: 'x' }]).map(e => e.title)).toEqual(['Introduced', 'Passed the Senate', 'Law', 'x'])
  })

  it('spans whole months and labels month ticks', () => {
    const s = timeScale(events)
    expect(isoOfDay(s.min)).toBe('2025-05-01')
    expect(isoOfDay(s.max)).toBe('2025-08-01')
    const majors = axisTicks(s).filter(t => t.major).map(t => t.label)
    expect(majors).toEqual(['May 2025', 'Jun', 'Jul', 'Aug'])
  })

  it('finds the phase for a day and closes gaps into the preceding phase', () => {
    expect(phaseOf(dayOf('2025-06-01'), phases)?.id).toBe('s')
    expect(phaseOf(dayOf('2025-06-20'), phases)).toBeNull()
    const ch = chapterize(sortEvents([...events, { date: '2025-06-20', title: 'Gap' }]), phases)
    expect(ch.map(c => [c.label, c.events.length])).toEqual([['In the Senate', 3], ['Becoming law', 1]])
  })

  it('stacks nearby positions into lanes', () => {
    expect(assignLanes([10, 11, 30, 30.5, null], 2)).toEqual([0, 1, 0, 1, 0])
  })

  it('moves the reading cursor between entries and back', () => {
    expect(cursorFor(150, [100, 200, 400])).toEqual({ index: 0, t: 0.5 })
    expect(positionForPct(30, [10, 50, 90])).toEqual({ index: 0, t: 0.5 })
    expect(lerp(0, 10, 2)).toBe(10)
  })

  it('writes roman numerals', () => {
    expect([1, 3, 4, 9, 14].map(roman)).toEqual(['I', 'III', 'IV', 'IX', 'XIV'])
  })
})
