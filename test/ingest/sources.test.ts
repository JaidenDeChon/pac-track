import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'
import { toCommittees, toLinks } from '../../ingest/jobs/fec-committees.ts'
import { toPeople } from '../../ingest/jobs/legislators.ts'
import { bulkUrl, cycleOf, parsePipe } from '../../ingest/lib/fec.ts'
import { cycles } from '../../ingest/lib/fec-cycles.ts'
import { CCL, CM, LEGISLATORS_CURRENT, LEGISLATORS_HISTORICAL } from './fixtures'

describe('FEC helpers', () => {
  it('names cycles by their even year', () => {
    expect(cycleOf(new Date('2026-12-17'))).toBe(2026)
    expect(cycleOf(new Date('2027-01-02'))).toBe(2028)
  })

  it('builds bulk file URLs', () => {
    expect(bulkUrl(2026, 'cm')).toMatch(/\/bulk-downloads\/2026\/cm26\.zip$/)
  })

  it('parses pipe-delimited rows with empty fields as null', () => {
    expect(parsePipe('a||c', ['A', 'B', 'C', 'D'] as const)).toEqual([{ A: 'a', B: null, C: 'c', D: null }])
  })

  it('reads FEC_CYCLES', () => {
    expect(cycles('2024,2026,2025')).toEqual([2024, 2026])
  })
})

describe('legislators', () => {
  const people = toPeople(parse(LEGISLATORS_CURRENT), parse(LEGISLATORS_HISTORICAL))

  it('keeps people who served since 2003, current members first', () => {
    expect(people.map(p => p.bioguide)).toEqual(['C000127', 'S000001', 'S000002', 'R000001'])
  })

  it('maps terms to chambers, districts and party codes', () => {
    const cantwell = people[0]!
    expect(cantwell.terms[0]).toEqual({ chamber: 'lower', state: 'wa', district: '01', party: 'DEM', caucus: null, start: '1993-01-05', end: '1995-01-03', website: null })
    expect(cantwell.terms.at(-1)).toMatchObject({ website: 'https://www.cantwell.senate.gov' })
    expect(cantwell.terms[2]).toMatchObject({ chamber: 'upper', district: null })
    expect(people[2]!.terms[0]).toMatchObject({ district: 'at-large', party: 'IND', caucus: 'DEM' })
  })

  it('collects cross-source IDs', () => {
    expect(people[0]!.ids).toEqual([
      { scheme: 'bioguide', value: 'C000127' },
      { scheme: 'fec_candidate', value: 'S8WA00194' },
      { scheme: 'fec_candidate', value: 'H2WA01054' },
      { scheme: 'govtrack', value: '300018' },
      { scheme: 'lis', value: 'S275' },
      { scheme: 'wikidata', value: 'Q22250' }
    ])
  })

  it('offers slugs from plainest to most specific, using nicknames', () => {
    expect(people[1]!.slugCandidates).toEqual(['John Smith', 'John Smith az', 'John Smith az 07'])
    expect(people[2]!.slugCandidates[0]).toBe('John Smith')
  })

  it('builds a full name when none is given', () => {
    expect(people[3]!.fullName).toBe('Recent Q Former, Jr.')
  })
})

describe('FEC committees', () => {
  it('keeps valid rows and normalizes codes', () => {
    const rows = toCommittees(CM, '2026-12-16')
    expect(rows).toHaveLength(4)
    expect(rows[0]).toEqual({
      fec_id: 'C00000059', name: 'HALLMARK CARDS, INC. PAC (HALLPAC)', committee_type: 'Q', designation: 'B',
      org_type: 'C', connected_org: 'HALLMARK CARDS, INC.', party: 'UNK', state: 'mo', as_of: '2026-12-16'
    })
    expect(rows[1]!.party).toBeNull()
  })

  it('keeps linkage rows with a designation', () => {
    expect(toLinks(CCL)).toHaveLength(4)
  })
})
