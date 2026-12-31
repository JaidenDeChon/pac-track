import { describe, expect, it } from 'vitest'
import type { LatestVote } from '../shared/types/latest'
import { congressOn } from '../shared/utils/congress'
import { mappedSeatKey, parseSeatList } from '../shared/utils/seats'
import { emptyReason, formatAmount, listDate, voteOutcome, voteSource, voteSubject } from '../app/utils/latest'
import { restQuery, sqlQuery, type TableRead } from '../server/utils/tables'

const vote: LatestVote = {
  position: 'yea', chamber: 'lower', session: '119-2', roll_number: 382, voted_on: '2026-12-21',
  question: 'On Motion to Suspend the Rules and Pass', result: 'Passed', yea: 331, nay: 0,
  source_url: 'https://clerk.house.gov/evs/2026/roll382.xml', as_of: '2026-12-22',
  bill: { bill_type: 's', number: 6088, title: 'Export Controls Modernization Act of 2026' }
}

describe('seats as text', () => {
  it('reads back what it writes', () => {
    const seats = [{ congress: 119, state: 'az', district: '07' }, { congress: 120, state: 'wy', district: 'at-large' }]
    expect(parseSeatList(seats.map(mappedSeatKey).join(','))).toEqual(seats)
  })

  it('refuses anything else', () => {
    for (const value of [undefined, '', 'az-07', '119-az-7', '119-az-07,', '119-az-07;drop', Array.from({ length: 17 }, () => '119-az-07').join(',')]) {
      expect(parseSeatList(value)).toBeNull()
    }
  })

  it('changes Congress on January 3 of odd years', () => {
    const at = (day: string) => congressOn(new Date(`${day}T00:00:00Z`))
    expect([at('2026-12-29'), at('2027-01-02'), at('2027-01-03'), at('2028-01-01')]).toEqual([119, 119, 120, 120])
  })
})

describe('vote labels', () => {
  it('names the bill, then the outcome and question', () => {
    expect(voteSubject(vote)).toBe('S. 6088 · Export Controls Modernization Act of 2026')
    expect(voteOutcome(vote)).toBe('331–0 · Passed · On Motion to Suspend the Rules and Pass')
    expect(voteSource(vote)).toBe('House roll call 382, 119-2')
  })

  it('names the question when the vote is not on a bill', () => {
    const nomination = { ...vote, bill: null, question: 'On the Nomination PN1429-2', result: 'Nomination Confirmed', yea: 51, nay: 47 }
    expect(voteSubject(nomination)).toBe('On the Nomination PN1429-2')
    expect(voteOutcome(nomination)).toBe('51–47 · Nomination Confirmed')
  })

  it('says what is missing', () => {
    expect(voteOutcome({ ...vote, bill: null, question: null, result: null, yea: null })).toBe('Result unavailable')
  })
})

describe('lists and amounts', () => {
  it('tells a list that failed from one with nothing in it, and never says zero', () => {
    expect(emptyReason({ rows: null, as_of: '2026-12-20' })).toBe('Unavailable')
    expect(emptyReason({ rows: [], as_of: null })).toBe('Unavailable')
    expect(emptyReason({ rows: [], as_of: '2026-12-20' })).toBe('None on file as of Dec 20, 2026')
    expect(emptyReason({ rows: [vote], as_of: '2026-12-20' })).toBeNull()
  })

  it('dates a list by its source, so an official\'s old rows do not make it look out of date', () => {
    expect(listDate({ rows: [vote], as_of: '2026-12-29' })).toBe('2026-12-29')
    expect(listDate({ rows: [vote], as_of: null })).toBe('2026-12-22')
    expect(listDate({ rows: null, as_of: null })).toBeNull()
  })

  it('does not round cents to $0', () => {
    expect([formatAmount(0.18), formatAmount(-1000), formatAmount(991.35)]).toEqual(['Under $1', '-$1,000', '$991'])
  })
})

describe('table reads', () => {
  const read: TableRead = {
    table: 'contributions',
    columns: ['id', 'amount'],
    join: { as: 'donor', table: 'donors', on: 'donor_id', columns: ['slug'] },
    where: [{ column: 'recipient_person_id', op: 'eq', value: 'x' }, { column: 'donor.kind', op: 'in', value: ['committee', 'a"b,c'] }],
    order: [{ column: 'contributed_on', desc: true }, { column: 'donor.slug' }],
    limit: 3
  }

  it('writes a REST query', () => {
    expect(restQuery(read)).toEqual({
      'select': 'id,amount,donor:donors!donor_id!inner(slug)',
      'recipient_person_id': 'eq.x',
      'donor.kind': 'in.("committee","a\\"b,c")',
      'order': 'contributed_on.desc.nullslast,donor(slug).asc.nullslast',
      'limit': '3'
    })
    expect(restQuery({ table: 'zcta_districts', columns: ['zcta'], where: [{ column: 'zcta', op: 'startsWith', value: '850' }], limit: 1 })).toMatchObject({ zcta: 'like.850*' })
  })

  it('refuses names that are not plain identifiers', () => {
    expect(() => sqlQuery({ ...read, table: 'people; drop table people' })).toThrow('Invalid name')
    expect(() => restQuery({ ...read, columns: ['id)'] })).toThrow('Invalid name')
    expect(() => sqlQuery({ ...read, where: [{ column: 'other.kind', op: 'eq', value: 1 }] })).toThrow('Unknown join')
  })
})
