import { describe, expect, it } from 'vitest'
import type { OfficialCandidacy, OfficialTerm } from '../shared/types/official'
import {
  currentTerm, districtLabel, homeStateOf, inOfficeSince, initialsOf, officeLabel, officialProfile, officialStatus, partyInfo,
  raceLabel, resourceLinks, titleCaseName
} from '../app/utils/record'
import { CURRENT_CYCLE, cycleParam, parseCycle } from '../shared/utils/period'

const term = (over: Partial<OfficialTerm>): OfficialTerm => ({
  jurisdiction: 'us', chamber: 'lower', state: 'az', district: '07', party: 'DEM', caucus: null,
  start: '2023-01-03', end: '2025-01-03', website: null, ...over
})

const race = (over: Partial<OfficialCandidacy>): OfficialCandidacy => ({
  year: 2026, jurisdiction: 'us', state: 'az', chamber: 'lower', district: '07', office_slug: 'house-07',
  election_type: 'general', election_date: null, party: 'DEM', status: 'challenger', on_ballot: true,
  withdrew_on: null, result: null, ...over
})

describe('officialStatus', () => {
  const terms = [term({ start: '2025-01-03', end: '2027-01-03' })]
  it('is incumbent while a term is in effect', () => {
    expect(officialStatus(terms, [], '2026-12-19')).toBe('incumbent')
  })
  it('treats the end date as the first day out of office', () => {
    expect(currentTerm(terms, '2027-01-03')).toBeNull()
    expect(officialStatus(terms, [], '2027-01-03')).toBe('former')
  })
  it('is challenger while running without a term', () => {
    expect(officialStatus([], [race({})], '2026-06-01')).toBe('challenger')
  })
  it('ignores withdrawn, decided and past races', () => {
    expect(officialStatus([], [race({ withdrew_on: '2026-03-01' })], '2026-06-01')).toBe('former')
    expect(officialStatus([], [race({ result: 'lost' })], '2026-06-01')).toBe('former')
    expect(officialStatus([], [race({ year: 2024 })], '2026-06-01')).toBe('former')
  })
})

describe('officialProfile', () => {
  const today = '2026-06-01'
  const sitting = term({ start: '2025-01-03', end: '2027-01-03' })
  it('describes a sitting official', () => {
    const terms = [sitting, term({ start: '2023-01-03', end: '2025-01-03' })]
    expect(officialProfile({ terms, candidacies: [race({ party: 'IND' })] }, today)).toEqual({
      party: 'DEM', eyebrow: 'U.S. Representative, Arizona\'s 7th district', status: 'incumbent', since: '2023', onBallot: true
    })
  })
  it('describes a challenger by the race, even after an earlier term', () => {
    expect(officialProfile({ terms: [], candidacies: [race({ on_ballot: false })] }, today))
      .toEqual({ party: 'DEM', eyebrow: 'Candidate, U.S. House, AZ-07, 2026', status: 'challenger', since: null, onBallot: false })
    expect(officialProfile({ terms: [term({})], candidacies: [race({ party: 'REP' })] }, today)).toMatchObject({ party: 'REP', status: 'challenger' })
  })
  it('describes a former official, and a person with only a past race', () => {
    expect(officialProfile({ terms: [term({})], candidacies: [race({ result: 'lost' })] }, today))
      .toMatchObject({ party: 'DEM', eyebrow: 'Former U.S. Representative, Arizona\'s 7th district', status: 'former' })
    expect(officialProfile({ terms: [], candidacies: [race({ year: 2024 })] }, today)).toMatchObject({ eyebrow: 'Candidate, U.S. House, AZ-07, 2024', status: 'former' })
    expect(officialProfile({ terms: [], candidacies: [] }, today)).toMatchObject({ party: null, eyebrow: 'Candidate' })
  })
  it('finds the home state from the current term, then the latest, then a race', () => {
    const past = term({ state: 'nv' })
    expect(homeStateOf({ terms: [past, sitting], candidacies: [] }, today)).toBe('az')
    expect(homeStateOf({ terms: [past], candidacies: [race({})] }, today)).toBe('nv')
    expect(homeStateOf({ terms: [], candidacies: [race({ state: 'tx' })] }, today)).toBe('tx')
    expect(homeStateOf({ terms: [], candidacies: [] }, today)).toBeNull()
  })
})

describe('office and race labels', () => {
  it('names federal offices', () => {
    expect(officeLabel(term({ chamber: 'upper', district: null }))).toBe('U.S. Senator, Arizona')
    expect(officeLabel(term({ district: '03' }))).toBe('U.S. Representative, Arizona\'s 3rd district')
    expect(officeLabel(term({ district: '11' }))).toBe('U.S. Representative, Arizona\'s 11th district')
  })
  it.each(['at-large', '00'])('names the only House seat in a state, on file as "%s"', (district) => {
    expect(officeLabel(term({ state: 'wy', district }))).toBe('U.S. Representative, Wyoming at large')
    expect(districtLabel('wy', district)).toBeNull()
    expect(raceLabel(race({ state: 'wy', district }))).toBe('U.S. House, WY at large, 2026')
  })
  it('names state offices', () => {
    expect(officeLabel(term({ jurisdiction: 'az', chamber: 'upper', district: '01' }))).toBe('State Senator, Arizona District 1')
  })
  it('labels districts and races', () => {
    expect(districtLabel('az', '7')).toBe('AZ-07')
    expect(districtLabel('az', null)).toBeNull()
    expect(raceLabel(race({}))).toBe('U.S. House, AZ-07, 2026')
    expect(raceLabel(race({ chamber: 'upper', district: null, election_type: 'special' }))).toBe('U.S. Senate, Arizona, 2026 special election')
  })
})

describe('inOfficeSince', () => {
  it('follows back-to-back terms in the same office', () => {
    const terms = [
      term({ start: '2015-01-06', end: '2017-01-03' }),
      term({ start: '2017-01-03', end: '2019-01-03' }),
      term({ start: '2019-01-03', end: '2021-01-03' })
    ]
    expect(inOfficeSince(terms, terms[2]!)).toBe('2015-01-06')
  })
  it('stops at a gap or a change of chamber', () => {
    const house = term({ start: '2019-01-03', end: '2025-01-03' })
    const senate = term({ chamber: 'upper', district: null, start: '2025-01-03', end: '2031-01-03' })
    expect(inOfficeSince([house, senate], senate)).toBe('2025-01-03')
    const early = term({ start: '2009-01-06', end: '2011-01-03' })
    const later = term({ start: '2013-01-03', end: '2015-01-03' })
    expect(inOfficeSince([early, later], later)).toBe('2013-01-03')
  })
})

describe('partyInfo', () => {
  it('gives Democratic and Republican their own class and every other party the neutral one', () => {
    expect(partyInfo('DEM')).toMatchObject({ letter: 'D', name: 'Democratic', cls: 'p-dem' })
    expect(partyInfo('REP')).toMatchObject({ letter: 'R', cls: 'p-rep' })
    expect(partyInfo('LIB')).toMatchObject({ letter: 'L', name: 'Libertarian', cls: 'p-oth' })
    expect(partyInfo(null)).toMatchObject({ cls: 'p-oth' })
  })
})

describe('resourceLinks', () => {
  it('links well-formed IDs and skips the rest', () => {
    const links = resourceLinks([
      { scheme: 'fec_candidate', value: 'S4AZ00139' },
      { scheme: 'fec_candidate', value: 'not-an-id' },
      { scheme: 'bioguide', value: 'G000574' },
      { scheme: 'wikidata', value: 'Q16218474' },
      { scheme: 'ballotpedia', value: 'Ruben Gallego' }
    ], term({ website: 'https://www.example.senate.gov' }))
    expect(links.map(l => l.url)).toEqual([
      'https://www.example.senate.gov',
      'https://www.fec.gov/data/candidate/S4AZ00139/',
      'https://bioguide.congress.gov/search/bio/G000574',
      'https://ballotpedia.org/Ruben_Gallego',
      'https://www.wikidata.org/wiki/Q16218474'
    ])
  })
})

describe('names', () => {
  it('title-cases FEC capitals and keeps acronyms', () => {
    expect(titleCaseName('HONEYWELL INTERNATIONAL POLITICAL ACTION COMMITTEE')).toBe('Honeywell International Political Action Committee')
    expect(titleCaseName('AT&T INC. EMPLOYEE FEDERAL PAC (AT&T PAC)')).toBe('AT&T Inc. Employee Federal PAC (AT&T PAC)')
    expect(titleCaseName('BNSF RAILWAY COMPANY RAILPAC')).toBe('BNSF Railway Company Railpac')
    expect(titleCaseName('Already Mixed Case')).toBe('Already Mixed Case')
  })
  it('makes initials without filler words', () => {
    expect(initialsOf('THE BOEING COMPANY POLITICAL ACTION COMMITTEE')).toBe('BO')
    expect(initialsOf('NATIONAL ASSOCIATION OF REALTORS')).toBe('NA')
    expect(initialsOf('PAC')).toBe('PA')
  })
})

describe('parseCycle', () => {
  it('reads a cycle year or career', () => {
    expect(parseCycle('2024')).toBe(2024)
    expect(parseCycle('career')).toBeNull()
    expect(parseCycle(undefined)).toBe(CURRENT_CYCLE)
    expect(parseCycle('2025')).toBe(CURRENT_CYCLE)
    expect(parseCycle(['2022'])).toBe(2022)
  })
})

describe('apostrophes in names', () => {
  it('capitalizes O\'Donnell but not Women\'s', () => {
    expect(titleCaseName('O\'DONNELL ASSOCIATES')).toBe('O\'Donnell Associates')
    expect(titleCaseName('YOUNG WOMEN\'S RESOURCE CENTER')).toBe('Young Women\'s Resource Center')
  })
})

describe('cycleParam', () => {
  it('writes the period parseCycle reads', () => {
    expect([2026, 2018, null].map(c => parseCycle(cycleParam(c)))).toEqual([2026, 2018, null])
  })
})
