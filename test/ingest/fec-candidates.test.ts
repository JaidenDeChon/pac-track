import { describe, expect, it } from 'vitest'
import {
  houseDistrict, identityOf, matchMember, sameMember, SAME_AS_MEMBER, seatOfId, toCandidates, toPersonGroups, toRaces,
  type CandidateRecord, type MemberIdentity
} from '../../ingest/jobs/fec-candidates.ts'
import { capitalize, parseFecName } from '../../ingest/lib/names.ts'
import { CN, CN_FORMER_MEMBERS, MEMBERS } from './fec-candidates.fixtures'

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
      { state: 'az', chamber: 'lower', district: '07', year: 2025, election_type: 'special', office_slug: 'house-07-special' },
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

const row = (line: string) => toCandidates(line)[0]!

describe('Special elections', () => {
  const lines = [
    'H6OK01011|ONE, A|REP|2026|OK|H|01|I|C||||TULSA|OK|74101',
    'H6OK01029|TWO, B|DEM|2026|OK|H|01|C|C||||TULSA|OK|74102',
    'S6OH00011|THREE, C|REP|2026|OH|S|00|I|C||||COLUMBUS|OH|43215',
    'S6OH00029|FOUR, D|DEM|2026|OH|S|00|C|C||||COLUMBUS|OH|43216',
    'S6GA00011|FIVE, E|DEM|2026|GA|S|00|I|C||||ATLANTA|GA|30301',
    'S6GA00029|SIX, F|REP|2026|GA|S|00|C|C||||ATLANTA|GA|30302',
    'H6OK01037|SEVEN, G|REP|2025|OK|H|01|O|C||||TULSA|OK|74103',
    'H6OK01045|EIGHT, H|DEM|2025|OK|H|01|O|C||||TULSA|OK|74104'
  ].join('\n')

  it('gives specials their own office slug, so a seat can have both races in a year', () => {
    const { races, candidacies } = toRaces(toCandidates(lines), 2026, st => st === 'oh')
    expect(races.map(r => `${r.state}/${r.office_slug}/${r.year} ${r.election_type}`)).toEqual([
      'ga/senate/2026 general',
      'oh/senate-special/2026 special',
      'ok/house-01-special/2025 special',
      'ok/house-01/2026 general'
    ])
    expect(candidacies.find(c => c.candId === 'S6OH00011')!.race).toBe('oh/senate-special/2026')
  })

  it('treats even-year races as regular without Senate seat data', () => {
    const { races } = toRaces(toCandidates(lines), 2026)
    expect(races.filter(r => r.election_type === 'special').map(r => r.office_slug)).toEqual(['house-01-special'])
  })
})

describe('Retiring members', () => {
  // TX-10 in cn26: the incumbent (retiring) is still I/C; later filers are marked O.
  const seat = (others: string[]) => toRaces(toCandidates([
    'H4TX10093|MCCAUL, MICHAEL|REP|2026|TX|H|10|I|C|C00392688|||AUSTIN|TX|78701',
    ...others
  ].join('\n')), 2026).candidacies.find(c => c.candId === 'H4TX10093')!.seatMarkedOpen
  const filer = (id: string, ici: string, status: string) => `${id}|X, Y${id}|REP|2026|TX|H|10|${ici}|${status}||||AUSTIN|TX|78702`

  it('marks a seat open when its statutory candidates marked O outnumber those marked C', () => {
    expect(seat([filer('H6TX10011', 'O', 'C'), filer('H6TX10029', 'O', 'C'), filer('H6TX10037', 'C', 'C')])).toBe(true)
  })

  it('does not mark a seat open on one O, on a tie or on non-statutory filers', () => {
    expect(seat([filer('H6TX10011', 'O', 'C')])).toBe(false)
    expect(seat([filer('H6TX10011', 'O', 'C'), filer('H6TX10029', 'O', 'C'), filer('H6TX10037', 'C', 'C'), filer('H6TX10045', 'C', 'C')])).toBe(false)
    expect(seat([filer('H6TX10011', 'O', 'N'), filer('H6TX10029', 'O', 'N'), filer('H6TX10037', 'O', 'N')])).toBe(false)
  })
})

describe('FEC filers who are members of Congress', () => {
  const rows = toCandidates(CN_FORMER_MEMBERS)
  const members: MemberIdentity[] = MEMBERS
  const identity = (candId: string, own: CandidateRecord[] = rows.filter(r => r.candId === candId)) =>
    identityOf([candId], own[0]!.name, own)
  const match = (candId: string, list = members) => matchMember(identity(candId), list)?.slug ?? null

  it('reads the seat from the candidate ID', () => {
    expect(seatOfId('H6AZ07121')).toEqual({ chamber: 'lower', state: 'az', district: '07' })
    expect(seatOfId('H6AK00011')).toEqual({ chamber: 'lower', state: 'ak', district: 'at-large' })
    expect(seatOfId('S6OH00304')).toEqual({ chamber: 'upper', state: 'oh', district: null })
  })

  it('matches a former House member running for the Senate in their state', () => {
    expect(match('S4CA00589')).toBe('barbara-lee')
    expect(match('S6LA00318')).toBe('john-fleming')
    expect(match('S2FL00631')).toBe('val-demings')
  })

  it('does not match a namesake with another suffix or without the member\'s suffix', () => {
    expect(match('H6MA08141')).toBeNull()
    expect(match('H2MI13261')).toBeNull()
    // The member's own FEC rows carry Jr.; were there one without it, the filer would match.
    const conyers = members.find(m => m.slug === 'john-conyers')!
    expect(sameMember(identity('H2MI13261'), { ...conyers, fecSuffixes: [row(CN_FORMER_MEMBERS.split('\n')[4]!).name.suffix] })).toBe(false)
    expect(sameMember(identity('H2MI13261'), { ...conyers, fecSuffixes: ['Jr.', null] })).toBe(true)
  })

  it('needs office history: a House filing for a district the member held', () => {
    expect(match('H2MI08204')).toBeNull()
    const miller = members.find(m => m.slug === 'candice-miller')!
    expect(sameMember(identity('H2MI08204'), { ...miller, terms: [...miller.terms, { chamber: 'lower', state: 'mi', district: '08', start: '2003-01-03', end: '2005-01-03' }] })).toBe(true)
  })

  it('does not match a filer challenging the member for the seat the member holds', () => {
    const sitting: MemberIdentity = {
      personId: 'p', slug: 'john-smith-ak', bioguide: 'S000002', fecSuffixes: [],
      name: { firstName: 'Jonathan', lastName: 'Smith', nickname: 'John', suffix: null },
      terms: [{ chamber: 'lower', state: 'ak', district: 'at-large', start: '2025-01-03', end: '2027-01-03' }]
    }
    const challenger = row('H6AK00011|SMITH, JOHN|NNE|2026|AK|H|00|C|C||||ANCHORAGE|AK|99501')
    expect(sameMember(identityOf([challenger.candId], challenger.name, [challenger]), sitting)).toBe(false)
    // The same filer with no loaded row (only the ID's seat) matches.
    expect(sameMember(identityOf([challenger.candId], challenger.name, []), sitting)).toBe(true)
  })

  it('matches nobody when two members fit', () => {
    const lee = members.find(m => m.slug === 'barbara-lee')!
    expect(match('S4CA00589', [lee, { ...lee, slug: 'barbara-lee-2', personId: 'other' }])).toBeNull()
  })

  it('takes listed IDs from SAME_AS_MEMBER over the rule', () => {
    const [candId, bioguide] = Object.entries(SAME_AS_MEMBER)[0]!
    const listed: MemberIdentity = {
      personId: 'p', slug: 'listed', bioguide, fecSuffixes: [], terms: [],
      name: { firstName: 'Someone', lastName: 'Else', nickname: null, suffix: null }
    }
    expect(matchMember(identityOf([candId], { firstName: 'A', lastName: 'B', nickname: null, suffix: null }, []), [listed])?.slug).toBe('listed')
  })

  it('carries seats and filings on person groups', () => {
    const lee = toPersonGroups(rows).find(g => g.candIds.includes('S4CA00589'))!
    expect(lee.seats).toEqual([{ chamber: 'upper', state: 'ca', district: null }])
    expect(lee.filings).toEqual([{ seat: { chamber: 'upper', state: 'ca', district: null }, year: 2024, ici: 'O' }])
  })
})
