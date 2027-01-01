import { describe, expect, it } from 'vitest'
import { readCardQuery } from '../server/utils/shareCardQuery'

describe('readCardQuery', () => {
  it('keeps a period or quarter and leaves out every other key', () => {
    expect(readCardQuery({ cycle: '2026', x: '1' })).toEqual({ cycle: '2026' })
    expect(readCardQuery({ cycle: 'career' })).toEqual({ cycle: 'career' })
    expect(readCardQuery({ quarter: '2026-q3' })).toEqual({ quarter: '2026-q3' })
    expect(readCardQuery({})).toEqual({})
  })

  it('refuses values that are not a period or quarter', () => {
    for (const cycle of ['x1', '2025', '02026', '2026.0', '', ['2026', '2024']]) expect(readCardQuery({ cycle })).toBeNull()
    for (const quarter of ['2026-q5', '9999-q1', 'latest', '']) expect(readCardQuery({ quarter })).toBeNull()
  })
})
