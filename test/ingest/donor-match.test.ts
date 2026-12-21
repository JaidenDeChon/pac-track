import { describe, expect, it } from 'vitest'
import {
  AUTO_MERGE, MAX_GROUP, REVIEW, cityKey, conflict, decide, employerMatchKey, features, firstNames, nicknames, score,
  scorePairs, type DonorRecord, type ExistingMatch, type Features
} from '../../ingest/lib/donor-match.ts'

let next = 0
function rec(name: string, extra: Partial<DonorRecord> = {}): Features {
  const id = extra.id ?? `00000000-0000-4000-8000-${String(++next).padStart(12, '0')}`
  const f = features({ id, state: 'az', name, employers: [], occupations: [], cities: [], recipients: [], ...extra })
  if (!f) throw new Error(`no features for ${name}`)
  return f
}

describe('donor match keys', () => {
  it('compares employers without corporate endings and keeps placeholders apart', () => {
    expect(employerMatchKey('Acme, Inc.')).toBe('ACME')
    expect(employerMatchKey('ACME CORP')).toBe('ACME')
    expect(employerMatchKey('The Acme Co.')).toBe('ACME')
    expect(employerMatchKey('Smith & Jones LLP')).toBe('SMITH AND JONES')
    expect(employerMatchKey('Self Employed')).toBe('SELF-EMPLOYED')
    expect(employerMatchKey('INFORMATION REQUESTED PER BEST EFFORTS')).toBe('INFORMATION REQUESTED')
    expect(employerMatchKey('Group')).toBe('GROUP')
  })

  it('spells out short city words', () => {
    expect(cityKey('St. Louis')).toBe('SAINT LOUIS')
    expect(cityKey('Saint Louis')).toBe('SAINT LOUIS')
    expect(cityKey('Ft Myers')).toBe('FORT MYERS')
  })

  it('knows nicknames in both directions but not across groups', () => {
    expect(nicknames('BOB', 'ROBERT')).toBe(true)
    expect(nicknames('ROBERT', 'BOB')).toBe(true)
    expect(nicknames('PAT', 'PATRICIA')).toBe(true)
    expect(nicknames('PATRICK', 'PATRICIA')).toBe(false)
    expect(nicknames('ROBERT', 'ROBERT')).toBe(false)
  })

  it('reads first, middle and suffix from the filed name', () => {
    const f = rec('SMITH, JOHN A. JR.')
    expect([f.last, f.first, f.middle, f.suffix]).toEqual(['SMITH', 'JOHN', 'A', 'Jr.'])
    expect(rec('SMITH, J.').first).toBe('J')
    expect(rec('CRAMER, ROBERT E "BUD"').firstAlts).toEqual(['BUD'])
    expect(features({ id: 'x', state: 'az', name: 'ACME', employers: [], occupations: [], cities: [], recipients: [] })).toBeNull()
  })
})

describe('donor match rules', () => {
  it('treats different first names, middle initials and suffixes as different people', () => {
    expect(conflict(rec('SMITH, JOHN'), rec('SMITH, JAMES'))).toBe('first name')
    expect(conflict(rec('SMITH, JOHN A'), rec('SMITH, JOHN B'))).toBe('middle name')
    expect(conflict(rec('SMITH, JOHN JR'), rec('SMITH, JOHN SR'))).toBe('suffix')
    expect(conflict(rec('SMITH, JOHN'), rec('SMYTHE, JOHN'))).toBe('last name')
    expect(conflict(rec('SMITH, JOHN'), rec('SMITH, JOHN', { state: 'ca' }))).toBe('state')
    expect(score(rec('SMITH, JOHN A'), rec('SMITH, JOHN B'))).toBeNull()
  })

  it('ranks first names: equal, nickname, then initial', () => {
    expect(firstNames(rec('SMITH, JOHN'), rec('SMITH, JOHN A'))).toBe('exact')
    expect(firstNames(rec('SMITH, ROBERT'), rec('SMITH, BOB'))).toBe('nickname')
    expect(firstNames(rec('SMITH, J'), rec('SMITH, JOHN'))).toBe('initial')
    expect(firstNames(rec('CRAMER, ROBERT E "BUD"'), rec('CRAMER, BUD'))).toBe('exact')
  })

  it('scores the plan\'s example, "John Smith, Acme" and "J. Smith, ACME Inc", for review', () => {
    const e = score(
      rec('SMITH, JOHN', { employers: ['ACME'], cities: ['PHOENIX'] }),
      rec('SMITH, J.', { employers: ['ACME INC'], cities: ['Phoenix'] }))!
    expect(e.score).toBe(0.7)
    expect(e.score).toBeGreaterThanOrEqual(REVIEW)
    expect(e.score).toBeLessThan(AUTO_MERGE)
    expect(e.parts.map(p => p.rule)).toEqual(['first name initial', 'same city', 'same employer'])
  })

  it('merges one name filed under two ZIP codes in the same city at the same employer', () => {
    const e = score(
      rec('DOE, JANE M', { employers: ['Acme Corp'], cities: ['Tempe'], occupations: ['ENGINEER'] }),
      rec('DOE, JANE', { employers: ['ACME'], cities: ['TEMPE'], occupations: ['ENGINEER'] }))!
    expect(e.score).toBe(0.99) // 0.55 + 0.20 + 0.20 + 0.05 = 1.00, capped
    expect(e.score).toBeGreaterThanOrEqual(AUTO_MERGE)
  })

  it('counts a placeholder employer only a little and weighs other evidence', () => {
    const retired = { employers: ['RETIRED'], occupations: ['RETIRED'], cities: ['MESA'] }
    expect(score(rec('LEE, MARY', retired), rec('LEE, MARY', retired))!.score).toBe(0.8)
    expect(score(rec('LEE, MARY', { ...retired, recipients: ['p1'] }), rec('LEE, MARY', { ...retired, recipients: ['p1'] }))!.score).toBe(0.9)
    expect(score(rec('LEE, MARY', retired), rec('LEE, MARY', retired), true)!.score).toBe(0.7)
  })

  it('lowers the score for different employers and for a suffix on one record only', () => {
    expect(score(rec('KIM, ANN', { employers: ['ACME'], cities: ['MESA'] }), rec('KIM, ANN', { employers: ['GLOBEX'], cities: ['MESA'] }))!.score).toBe(0.65)
    expect(score(rec('KIM, PAUL JR', { cities: ['MESA'] }), rec('KIM, PAUL', { cities: ['MESA'] }))!.score).toBe(0.5)
  })

  it('pairs only records in the same state with the same last name, ordered by id', () => {
    const a = rec('DOE, JANE', { id: 'b', employers: ['ACME'], cities: ['TEMPE'] })
    const b = rec('DOE, JANE', { id: 'a', employers: ['ACME'], cities: ['TEMPE'] })
    const c = rec('DOE, JANE', { id: 'c', state: 'ca', employers: ['ACME'], cities: ['TEMPE'] })
    const d = rec('ROE, JANE', { id: 'd', employers: ['ACME'], cities: ['TEMPE'] })
    const pairs = scorePairs([a, b, c, d])
    expect(pairs.map(p => [p.a, p.b])).toEqual([['a', 'b']])
    expect(pairs[0]!.evidence.score).toBe(0.95)
  })
})

describe('match decisions', () => {
  const strong = (x: Features, y: Features) => ({ a: x.id < y.id ? x.id : y.id, b: x.id < y.id ? y.id : x.id, evidence: score(x, y)! })
  const map = (...fs: Features[]) => new Map(fs.map(f => [f.id, f]))
  const at = { employers: ['ACME'], cities: ['TEMPE'] }

  it('merges strong pairs and holds the rest for review', () => {
    const a = rec('DOE, JANE', { id: 'a', ...at })
    const b = rec('DOE, JANE', { id: 'b', ...at })
    const c = rec('DOE, J', { id: 'c', ...at })
    const out = decide([strong(a, b), strong(a, c)], [], map(a, b, c))
    expect(out.map(d => [d.a, d.b, d.status])).toEqual([['a', 'b', 'active'], ['a', 'c', 'proposed']])
  })

  it('does not chain two records that conflict into one group', () => {
    const a = rec('DOE, JANE A', { id: 'a', ...at })
    const b = rec('DOE, JANE', { id: 'b', ...at })
    const c = rec('DOE, JANE B', { id: 'c', ...at })
    const out = decide([strong(a, b), strong(b, c)], [], map(a, b, c))
    expect(out.map(d => d.status)).toEqual(['active', 'proposed'])
    expect(out[1]!.evidence!.held).toBe('conflicts with another merged record (middle name)')
  })

  it('holds a merge that would make a group too large', () => {
    const fs = Array.from({ length: MAX_GROUP + 1 }, (_, i) => rec('DOE, JANE', { id: `r${String(i).padStart(3, '0')}`, ...at }))
    const pairs = fs.slice(1).map(f => strong(fs[0]!, f))
    const out = decide(pairs, [], map(...fs))
    expect(out.filter(d => d.status === 'active')).toHaveLength(MAX_GROUP - 1)
    expect(out.filter(d => d.status === 'proposed')).toHaveLength(1)
  })

  it('keeps admin decisions and undoes rule matches the rules no longer support', () => {
    const a = rec('DOE, JANE', { id: 'a', ...at })
    const b = rec('DOE, JANE', { id: 'b', ...at })
    const existing: ExistingMatch[] = [
      { id: '1', a: 'a', b: 'b', status: 'rejected', confidence: 0.95, decided: true },
      { id: '2', a: 'a', b: 'z', status: 'active', confidence: 0.92, decided: false },
      { id: '3', a: 'b', b: 'z', status: 'proposed', confidence: 0.75, decided: false },
      { id: '4', a: 'c', b: 'z', status: 'withdrawn', confidence: 0.75, decided: false }
    ]
    const out = decide([strong(a, b)], existing, map(a, b))
    expect(out.map(d => [d.id, d.status, d.evidence === undefined])).toEqual([
      ['1', 'rejected', false],
      ['2', 'reverted', true],
      ['3', 'withdrawn', true]
    ])
  })
})
