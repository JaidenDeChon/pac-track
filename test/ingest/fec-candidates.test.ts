import { describe, expect, it } from 'vitest'
import { houseDistrict, toCandidates, toPersonGroups, toRaces } from '../../ingest/jobs/fec-candidates.ts'
import { capitalize, parseFecName } from '../../ingest/lib/names.ts'
import { CN } from './fec-candidates.fixtures'

describe('FEC names', () => {
  it.each([
    ['CARL, JERRY LEE, JR', { fullName: 'Jerry Lee Carl, Jr.', firstName: 'Jerry', middleName: 'Lee', lastName: 'Carl', suffix: 'Jr.', nickname: null }],
    ['CRAMER, ROBERT E "BUD" JR', { fullName: 'Robert E Cramer, Jr.', firstName: 'Robert', middleName: 'E', lastName: 'Cramer', suffix: 'Jr.', nickname: 'Bud' }],
    ['MCGUIRE, JOHN J. MR. III', { fullName: 'John J. McGuire, III', firstName: 'John', middleName: 'J.', lastName: 'McGuire', suffix: 'III', nickname: null }],
    ['SMITH JR, JOHN', { fullName: 'John Smith, Jr.', firstName: 'John', middleName: null, lastName: 'Smith', suffix: 'Jr.', nickname: null }],
    ['WIRTH, CYNTHIA (CINDE)', { fullName: 'Cynthia Wirth', firstName: 'Cynthia', middleName: null, lastName: 'Wirth', suffix: null, nickname: 'Cinde' }],
    ['DEMINGS, VALDEZ \'VAL\'', { fullName: 'Valdez Demings', firstName: 'Valdez', middleName: null, lastName: 'Demings', suffix: null, nickname: 'Val' }],
    ['HOGGATT, "HOLDEN"', { fullName: 'Holden Hoggatt', firstName: 'Holden', middleName: null, lastName: 'Hoggatt', suffix: null, nickname: null }],
    ['CASGRAUX (MOORE), COURTNEY E.', { fullName: 'Courtney E. Casgraux', firstName: 'Courtney', middleName: 'E.', lastName: 'Casgraux', suffix: null, nickname: null }],
    ['CLEMENT, CHRISTINA LOREN REV DR', { fullName: 'Christina Loren Clement', firstName: 'Christina', middleName: 'Loren', lastName: 'Clement', suffix: null, nickname: null }],
    ['MCBRIDE, JOHN-PAUL 2183436597', { fullName: 'John-Paul McBride', firstName: 'John-Paul', middleName: null, lastName: 'McBride', suffix: null, nickname: null }]
  ])('parses %s', (raw, expected) => {
    expect(parseFecName(raw)).toEqual(expected)
  })

  it('cases Mc, Mac, O\' and hyphenated names', () => {
    expect(['MCCAUL', 'MACDONALD', 'MACK', 'MACIAS', 'O\'NEIL', 'ROYBAL-ALLARD', 'DE\'ANGELO', 'III', 'R.E.'].map(capitalize))
      .toEqual(['McCaul', 'MacDonald', 'Mack', 'Macias', 'O\'Neil', 'Roybal-Allard', 'De\'angelo', 'III', 'R.E.'])
  })

  it('takes the last word as the last name when there is no comma', () => {
    expect(parseFecName('JOHN Q PUBLIC MR')).toMatchObject({ firstName: 'John', middleName: 'Q', lastName: 'Public' })
  })

  it('repairs UTF-8 names read as Latin-1', () => {
    expect(parseFecName('SOLAGES, CARRI\u00C3\u0089').firstName).toBe('Carrié')
  })
})

describe('FEC candidates', () => {
  const candidates = toCandidates(CN)

  it('keeps House and Senate rows with valid IDs', () => {
    expect(candidates).toHaveLength(17)
    expect(candidates.some(c => c.candId.startsWith('P'))).toBe(false)
    expect(candidates[0]).toMatchObject({
      candId: 'H6AZ07001', party: 'REP', electionYear: 2026, chamber: 'lower', state: 'az', district: '07',
      validSeat: true, ici: 'I', fecStatus: 'C', zip: '85001'
    })
    expect(candidates.find(c => c.candId === 'H6AZ07037')!.party).toBeNull()
  })

  it('maps districts, with at-large only where a state has one seat', () => {
    expect(houseDistrict('az', '7', 2026)).toBe('07')
    expect(houseDistrict('ak', '00', 2026)).toBe('at-large')
    expect(houseDistrict('ak', null, 2026)).toBe('at-large')
    expect(houseDistrict('ga', '00', 2026)).toBeNull()
    expect(houseDistrict('mt', '00', 2020)).toBe('at-large')
    expect(houseDistrict('mt', '00', 2022)).toBeNull()
    expect(houseDistrict('mt', '02', 2022)).toBe('02')
    expect(houseDistrict('wy', '02', 2026)).toBeNull()
  })

  it('creates races only for seats the file shows are contested', () => {
    const { races } = toRaces(candidates, 2026)
    expect(races).toEqual([
      { state: 'ak', chamber: 'lower', district: 'at-large', year: 2026, election_type: 'general', office_slug: 'house-at-large' },
      { state: 'az', chamber: 'lower', district: '07', year: 2025, election_type: 'special', office_slug: 'house-07' },
      { state: 'az', chamber: 'lower', district: '07', year: 2026, election_type: 'general', office_slug: 'house-07' },
      { state: 'ny', chamber: 'lower', district: '01', year: 2026, election_type: 'general', office_slug: 'house-01' },
      { state: 'wa', chamber: 'upper', district: null, year: 2026, election_type: 'general', office_slug: 'senate' }
    ])
  })

  it('maps CAND_ICI to candidacy status, filling a blank from the seat', () => {
    const { candidacies } = toRaces(candidates, 2026)
    const status = Object.fromEntries(candidacies.map(c => [c.candId, c.status]))
    expect(status).toEqual({
      H6AK00011: 'challenger', H6AK00029: 'challenger', H6AK00037: 'incumbent',
      H6AZ07045: 'open_seat', H6AZ07052: 'open_seat',
      H6AZ07001: 'incumbent', H6AZ07011: 'challenger', H6AZ07029: 'challenger', H6AZ07037: 'challenger',
      H2NY01001: 'incumbent', H6NY01011: 'challenger',
      S8WA00194: 'incumbent', S6WA00011: 'challenger'
    })
    const blankWithOpen = toRaces(toCandidates([
      'H6AK00011|A, B|DEM|2026|AK|H|00|O|C||||X|AK|99501',
      'H6AK00029|C, D|REP|2026|AK|H|00||C||||X|AK|99502'
    ].join('\n')), 2026)
    expect(blankWithOpen.candidacies.map(c => c.status)).toEqual(['open_seat', 'open_seat'])
  })

  it('groups one filer\'s IDs into one person', () => {
    const groups = toPersonGroups(candidates)
    expect(groups).toHaveLength(16)
    const doe = groups.find(g => g.candIds.includes('H6AZ07011'))!
    expect(doe.candIds).toEqual(['H6AZ07011', 'H6AZ07029'])
    expect(doe.name.fullName).toBe('Jane Marie Doe')
    expect(doe.slugCandidates).toEqual(['Jane Doe', 'Jane Doe az', 'Jane Doe az 07'])
    // Same name in different states and ZIP codes: two people.
    expect(groups.filter(g => g.name.fullName === 'John Smith')).toHaveLength(2)
    const obrien = groups.find(g => g.candIds.includes('H6AZ07037'))!
    expect(obrien.slugCandidates[0]).toBe('Paddy O\'Brien')
    expect(obrien.name).toMatchObject({ fullName: 'Patrick O\'Brien, Jr.', suffix: 'Jr.', nickname: 'Paddy' })
  })

  it('merges filers by name and address across states', () => {
    const groups = toPersonGroups(toCandidates([
      'S6FL00011|SOLOMON, GAVIN|W|2026|FL|S|00|C|N||401 E 34TH STREET||NEW YORK|NY|10016',
      'S6AL00011|SOLOMON, GAVIN MR|W|2026|AL|S|00|C|N||401 E 34TH STREET||NEW YORK|NY|10016',
      'S6TX00011|SOLOMON, GAVIN|W|2026|TX|S|00|C|N||9 OTHER RD||DALLAS|TX|75201'
    ].join('\n')))
    expect(groups.map(g => g.candIds)).toEqual([['S6AL00011', 'S6FL00011'], ['S6TX00011']])
  })

  it('puts people running this cycle first, for plainer slugs', () => {
    const { candidacies } = toRaces(candidates, 2026)
    const groups = toPersonGroups(candidates, new Set(candidacies.map(c => c.candId)))
    expect(groups.findIndex(g => !g.running)).toBe(groups.filter(g => g.running).length)
  })
})
