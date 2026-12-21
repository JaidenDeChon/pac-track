import { describe, expect, it } from 'vitest'
import type { PlaceResult, SearchGroups } from '../shared/types/search'
import { parseGeocoderResponse, geocoderUrl } from '../shared/utils/census'
import { districtFromCensus } from '../shared/utils/fips'
import {
  billCode, billHref, billSession, committeeKind, initials, officeLabel, ordinal, parseQuery, partyChip, personMeta,
  raceHref, raceLabel, seatLabel
} from '../shared/utils/search'
import { groupItems, placeMeta, searchItems } from '../app/utils/searchItems'

describe('parseQuery', () => {
  it('reads a ZIP code, cutting ZIP+4 to five digits', () => {
    expect(parseQuery(' 85003 ')).toEqual({ kind: 'zip', zip: '85003' })
    expect(parseQuery('85003-1234')).toEqual({ kind: 'zip', zip: '85003' })
    expect(parseQuery('8500').kind).toBe('text')
  })

  it('reads a street address: a house number and at least two more words', () => {
    expect(parseQuery('1700 W Washington St, Phoenix AZ')).toEqual({ kind: 'address', address: '1700 W Washington St, Phoenix AZ' })
    expect(parseQuery('12B Main St').kind).toBe('address')
    expect(parseQuery('100 Main').kind).toBe('text')
  })

  it('finds a bill number however it is typed', () => {
    for (const q of ['H.R. 2', 'hr2', 'HR 2', 'h.r.2']) {
      expect(parseQuery(q)).toMatchObject({ kind: 'text', billType: 'hr', billNumber: 2 })
    }
    expect(parseQuery('S. 1234')).toMatchObject({ billType: 's', billNumber: 1234 })
    expect(parseQuery('H.J.Res. 5')).toMatchObject({ billType: 'hjres', billNumber: 5 })
    expect(parseQuery('HB 2417')).toMatchObject({ billType: 'hb', billNumber: 2417 })
    expect(parseQuery('route 66')).toMatchObject({ billType: null, billNumber: null })
  })

  it('finds FEC and Bioguide IDs', () => {
    expect(parseQuery('c00558627')).toMatchObject({ id: 'C00558627' })
    expect(parseQuery('S4AZ00139')).toMatchObject({ id: 'S4AZ00139' })
    expect(parseQuery('G000574')).toMatchObject({ id: 'G000574' })
    expect(parseQuery('Gallego')).toMatchObject({ kind: 'text', text: 'Gallego', id: null })
  })

  it('collapses spaces and caps the length', () => {
    expect(parseQuery('  ruben   gallego ')).toMatchObject({ text: 'ruben gallego' })
    expect(parseQuery('')).toEqual({ kind: 'empty' })
    expect((parseQuery('x'.repeat(500)) as { text: string }).text).toHaveLength(200)
  })
})

describe('labels', () => {
  it('names seats and offices', () => {
    expect(seatLabel('az', '07')).toBe('AZ-07')
    expect(seatLabel('wy', 'at-large')).toBe('WY at-large')
    expect(officeLabel({ chamber: 'upper', state: 'az', district: null })).toBe('U.S. Senate · AZ')
    expect(officeLabel({ jurisdiction: 'us', chamber: 'lower', state: 'az', district: '03' })).toBe('U.S. House · AZ-03')
    expect(officeLabel({ jurisdiction: 'az', chamber: 'upper', state: 'az', district: '12' })).toBe('State Senate · AZ')
  })

  it('describes a person by status', () => {
    const base = { jurisdiction: 'us', chamber: 'lower' as const, state: 'az', district: '04', race_year: null }
    expect(personMeta({ ...base, status: 'office' })).toBe('U.S. House · AZ-04')
    expect(personMeta({ ...base, status: 'candidate', race_year: 2026 })).toBe('2026 candidate · U.S. House · AZ-04')
    expect(personMeta({ ...base, status: 'former' })).toBe('Former · U.S. House · AZ-04')
    expect(personMeta({ ...base, chamber: null, status: 'former' })).toBe('Former')
  })

  it('gives party color to Democrats and Republicans only', () => {
    expect(partyChip('DEM')).toEqual({ letter: 'D', name: 'Democratic', cls: 'p-dem' })
    expect(partyChip('REP')).toEqual({ letter: 'R', name: 'Republican', cls: 'p-rep' })
    expect(partyChip('IND')).toEqual({ letter: 'I', name: 'Independent', cls: 'p-oth' })
    expect(partyChip(null).cls).toBe('p-oth')
  })

  it('names committees, bills and races', () => {
    const c = { designation: null, jurisdiction: 'us', state: null }
    expect(committeeKind({ ...c, committee_type: 'O' })).toBe('Super PAC')
    expect(committeeKind({ ...c, committee_type: 'S' })).toBe('Candidate committee')
    expect(committeeKind({ ...c, committee_type: 'Q', designation: 'D' })).toBe('Leadership PAC')
    expect(committeeKind({ ...c, committee_type: null, jurisdiction: 'az' })).toBe('Arizona committee')
    expect(billCode({ jurisdiction: 'us', bill_type: 'hjres', number: 5 })).toBe('H.J.Res. 5')
    expect(billCode({ jurisdiction: 'az', bill_type: 'hb', number: 2417 })).toBe('HB 2417')
    expect(billSession({ jurisdiction: 'us', session: '119' })).toBe('119th Congress')
    expect(billSession({ jurisdiction: 'az', session: '2022' })).toBe('Arizona 2022')
    expect(billHref({ jurisdiction: 'us', session: '119', slug: 'hr-2' })).toBe('/bills/119/hr-2')
    expect(billHref({ jurisdiction: 'az', session: '57-2R', slug: 'hb-2417' })).toBe('/bills/az/57-2R/hb-2417')
    expect(raceHref({ state: 'az', office_slug: 'house-07', year: 2026 })).toBe('/races/az/house-07/2026')
    expect(raceLabel({ chamber: 'upper', state: 'oh', district: null, year: 2026, election_type: 'special' })).toBe('U.S. Senate · OH · 2026 · special')
    expect([1, 2, 3, 11, 12, 13, 21, 119].map(ordinal)).toEqual(['1st', '2nd', '3rd', '11th', '12th', '13th', '21st', '119th'])
    expect(initials('Ruben Gallego')).toBe('RG')
    expect(initials('DCCC')).toBe('D')
  })
})

describe('Census districts', () => {
  it('reads district codes', () => {
    expect(districtFromCensus('07')).toBe('07')
    expect(districtFromCensus('00')).toBe('at-large')
    expect(districtFromCensus('98')).toBe('at-large')
    expect(districtFromCensus('ZZ')).toBeNull()
  })

  it('builds the geocoder request', () => {
    const u = new URL(geocoderUrl('1700 W Washington St, Phoenix, AZ'))
    expect(u.origin + u.pathname).toBe('https://geocoding.geo.census.gov/geocoder/geographies/onelineaddress')
    expect(Object.fromEntries(u.searchParams)).toEqual({
      address: '1700 W Washington St, Phoenix, AZ', benchmark: 'Public_AR_Current', vintage: 'Current_Current', format: 'json'
    })
  })

  // Shape of a geographies/onelineaddress answer (values made up; fields trimmed).
  const answer = {
    result: {
      input: { address: { address: '1700 W Washington St, Phoenix, AZ' } },
      addressMatches: [{
        matchedAddress: '1700 W WASHINGTON ST, PHOENIX, AZ, 85007',
        coordinates: { x: -112.09, y: 33.45 },
        geographies: {
          'States': [{ GEOID: '04', STUSAB: 'AZ', STATE: '04' }],
          '119th Congressional Districts': [{ GEOID: '0403', STATE: '04', CD119: '03', BASENAME: '3' }],
          '120th Congressional Districts': [{ STATE: '4', CD120: '03' }],
          'Counties': [{ GEOID: '04013' }]
        }
      }]
    }
  }

  it('takes the districts of the first match, for each Congress the geocoder knows', () => {
    expect(parseGeocoderResponse(answer)).toEqual({
      matchedAddress: '1700 W WASHINGTON ST, PHOENIX, AZ, 85007',
      seats: [{ congress: 119, state: 'az', district: '03' }, { congress: 120, state: 'az', district: '03' }]
    })
  })

  it('reads an at-large seat and skips what is not a district', () => {
    const wy = { result: { addressMatches: [{ matchedAddress: 'X', geographies: {
      '119th Congressional Districts': [{ GEOID: '5600' }, { GEOID: '56ZZ' }]
    } }] } }
    expect(parseGeocoderResponse(wy)?.seats).toEqual([{ congress: 119, state: 'wy', district: 'at-large' }])
  })

  it('returns null when nothing matched, or the answer is not what it should be', () => {
    expect(parseGeocoderResponse({ result: { addressMatches: [] } })).toBeNull()
    expect(parseGeocoderResponse('<html>')).toBeNull()
    expect(parseGeocoderResponse(null)).toBeNull()
  })
})

describe('search items', () => {
  const groups: SearchGroups = {
    people: [{ slug: 'ruben-gallego', name: 'Ruben Gallego', photo_path: null, status: 'office', party: 'DEM', jurisdiction: 'us', chamber: 'upper', state: 'az', district: null, race_year: null }],
    donors: [{ slug: 'gallego-farms', name: 'GALLEGO FARMS LLC', kind: 'organization', city: 'Yuma', state: 'az' }],
    committees: [{ slug: 'gallego-for-arizona', name: 'GALLEGO FOR ARIZONA', fec_id: 'C00558627', committee_type: 'S', designation: 'P', party: null, state: null, jurisdiction: 'us' }],
    bills: [{ slug: 'hr-2', jurisdiction: 'us', session: '119', bill_type: 'hr', number: 2, title: 'Secure the Border Act', introduced_on: '2025-01-03' }]
  }
  const place: PlaceResult = {
    kind: 'zip', label: '85003', found: true, congress: 119, cycle: 2026, race_congress: 120,
    districts: [{ state: 'az', district: '03' }], officials: [], unmapped_states: [],
    races: [{ state: 'az', office_slug: 'house-03', year: 2026, election_type: 'general', chamber: 'lower', district: '03', election_date: null, candidates: 1 }],
    shares: [{ state: 'az', district: '03', land_share: 1 }], as_of: '2024-08-01', source: 'Census', source_url: 'https://example'
  }

  it('lists the place first, then each group, with links to the record pages', () => {
    const items = searchItems(groups, place, '85003')
    expect(items.map(i => [i.group, i.href, i.title, i.meta])).toEqual([
      ['Zip code', '/?q=85003', 'Races for 85003', '1 race'],
      ['People', '/officials/ruben-gallego', 'Ruben Gallego', 'U.S. Senate · AZ'],
      ['Donors', '/donors/gallego-farms', 'GALLEGO FARMS LLC', 'Organization · Arizona'],
      ['Committees', '/donors/gallego-for-arizona', 'GALLEGO FOR ARIZONA', 'Candidate committee'],
      ['Bills', '/bills/119/hr-2', 'H.R. 2 · Secure the Border Act', '119th Congress']
    ])
    expect(items[1]).toMatchObject({ icon: 'party', partyClass: 'p-dem', initial: 'D' })
    expect(groupItems(items).map(g => [g.group, g.items.map(i => i.index)])).toEqual([
      ['Zip code', [0]], ['People', [1]], ['Donors', [2]], ['Committees', [3]], ['Bills', [4]]
    ])
  })

  it('says why a place has no races', () => {
    expect(placeMeta({ ...place, found: false })).toBe('No districts on file for this ZIP code')
    expect(placeMeta({ ...place, kind: 'address', found: false })).toBe('No districts found for this address')
    expect(placeMeta({ ...place, races: [], officials: [] })).toBe('0 officials')
  })
})
