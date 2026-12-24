import { describe, expect, it } from 'vitest'
import {
  confirmCall, contestMatches, electionYears, fetchYear, generalElectionDate, matchCandidate, NATIONAL_RACES, nameTokens,
  isoDate, nationalSeats, parseCsv, raceFor, repoLeader, toCivicRace, type CivicRace
} from '../../ingest/jobs/election-results.ts'
import type { download } from '../../ingest/lib/fetch.ts'
import { recordedSkips } from '../../ingest/lib/report.ts'

const civic = (over: Record<string, unknown> = {}) => ({
  election_name: 'Arizona\'s 6th Congressional District', election_type: 'House of Representatives', election_scope: 'General',
  election_date: '2026-11-03T05:00:00.000Z', country: 'US', province: 'AZ', district: null, is_disputed: false,
  percent_reporting: 99.5, test_data: false, last_updated: '2026-11-20T18:00:00Z', round: 1,
  candidates: [
    { name: 'Jo Adams', party: 'Democratic', winner: true, votes: 200, percent: 52.6 },
    { name: 'Kim Baker', party: 'Republican', winner: false, votes: 180, percent: 47.4 }
  ],
  ...over
})

describe('dates', () => {
  it('finds the general election day', () => {
    expect(generalElectionDate(2026)).toBe('2026-11-03')
    expect(generalElectionDate(2024)).toBe('2024-11-05')
    expect(generalElectionDate(2028)).toBe('2028-11-07')
  })

  it('reads ELECTION_YEARS, else the latest general election that has passed', () => {
    expect(electionYears('2026,2024,2025')).toEqual([2024, 2026])
    expect(electionYears(undefined, new Date('2026-12-23'))).toEqual([2026])
    expect(electionYears(undefined, new Date('2026-06-01'))).toEqual([2024])
    expect(electionYears(undefined, new Date('2027-03-01'))).toEqual([2026])
  })
})

describe('civicAPI responses', () => {
  it('reads a race and keeps its own ID and update time', () => {
    const r = toCivicRace(civic(), '987')!
    expect(r).toMatchObject({ id: '987', state: 'az', date: '2026-11-03', lastUpdated: '2026-11-20T18:00:00Z', percentReporting: 99.5 })
    expect(r.candidates[0]).toEqual({ name: 'Jo Adams', party: 'Democratic', winner: true, votes: 200, percent: 52.6 })
  })

  it('skips a race missing what the job relies on', () => {
    expect(toCivicRace({ ...civic(), candidates: undefined }, '1')).toBeNull()
    expect(toCivicRace({ ...civic(), last_updated: null }, '1')).toBeNull()
    expect(toCivicRace(null)).toBeNull()
  })
})

// Shape and IDs as civicAPI served them in October 2026, cut to a few entries.
const DATE = '2026-11-03'
const region = (name: string, type: string, id: number) => ({ name, type, election_id: id, percent_reporting: 0, candidates: [] })
const HOUSE = {
  election_name: 'United States House of Representatives', election_type: 'House of Representatives', election_scope: 'General',
  election_date: '2026-11-03T05:00:00.000Z', country: 'US', province: 'US', district: null, test_data: false,
  region_results: {
    'az-06': region('Arizona\'s 6th Congressional District', 'Congressional District', 86922),
    'ak-al': region('Alaska\'s At-large Congressional District', 'Congressional District', 86915)
  }
}
const SENATE = {
  ...HOUSE, election_name: 'United States Senate', election_type: 'US Senate', region_results: { oh: region('Ohio', 'State', 87527) }
}

describe('national races', () => {
  it('names every seat by district or state, with its own race ID', () => {
    expect(nationalSeats(HOUSE, 'lower', DATE)).toEqual([
      { id: '86922', chamber: 'lower', state: 'az', officeSlug: 'house-06' },
      { id: '86915', chamber: 'lower', state: 'ak', officeSlug: 'house-at-large' }
    ])
    expect(nationalSeats(SENATE, 'upper', DATE)).toEqual([{ id: '87527', chamber: 'upper', state: 'oh', officeSlug: null }])
  })

  it('refuses another election, another chamber or an entry it cannot read', () => {
    expect(() => nationalSeats({ ...HOUSE, election_date: '2024-11-05T05:00:00.000Z' }, 'lower', DATE)).toThrow(/national House race/)
    expect(() => nationalSeats({ ...HOUSE, country: 'CA' }, 'lower', DATE)).toThrow()
    expect(() => nationalSeats(HOUSE, 'upper', DATE)).toThrow(/national Senate race/)
    expect(() => nationalSeats(null, 'lower', DATE)).toThrow()
    expect(() => nationalSeats({ ...HOUSE, region_results: { arizona: region('Arizona', 'State', 1) } }, 'lower', DATE)).toThrow(/"arizona"/)
    expect(() => nationalSeats({ ...HOUSE, region_results: { 'az-06': null } }, 'lower', DATE)).toThrow(/"az-06"/)
  })

  const onFile = (state: string, chamber: 'upper' | 'lower', office_slug: string) => ({ race_id: `${state}-${office_slug}`, state, chamber, office_slug })

  it('picks our race for a seat', () => {
    const senateSeat = { id: '1', chamber: 'upper' as const, state: 'oh', officeSlug: null }
    const named = (name: string) => toCivicRace(civic({ election_name: name }), '1')!
    const special = onFile('oh', 'upper', 'senate-special')
    const regular = onFile('oh', 'upper', 'senate')
    // One Senate race in the state: that is the seat, whatever its name says.
    expect(raceFor(senateSeat, named('Ohio'), [special])).toBe(special)
    expect(raceFor(senateSeat, named('Ohio Senate Special Election'), [regular, special])).toBe(special)
    expect(raceFor(senateSeat, named('Ohio Senate'), [regular, special])).toBe(regular)
    const house = { id: '2', chamber: 'lower' as const, state: 'az', officeSlug: 'house-06' }
    expect(raceFor(house, named('x'), [onFile('az', 'lower', 'house-06-special'), onFile('az', 'lower', 'house-06')])?.office_slug).toBe('house-06')
    expect(raceFor(house, named('x'), [onFile('az', 'lower', 'house-05')])).toBeNull()
  })

  /** Serves JSON by URL ending; anything else is a 404. */
  const server = (files: Record<string, unknown>) => (async (url: string) => {
    const path = Object.keys(files).find(end => url.endsWith(end))
    if (!path) throw new Error(`GET ${url}: HTTP 404`)
    return { body: Buffer.from(JSON.stringify(files[path])), asOf: DATE }
  }) as typeof download
  const LISTS = { [`/race/${NATIONAL_RACES[2026]!.lower}`]: HOUSE, [`/race/${NATIONAL_RACES[2026]!.upper}`]: SENATE }
  const SEATS = {
    '/race/86922?light=true': civic(),
    '/race/86915?light=true': civic({ province: 'AK' }),
    '/race/87527?light=true': civic({ province: 'OH' })
  }
  const RACES = [onFile('az', 'lower', 'house-06'), onFile('ak', 'lower', 'house-at-large'), onFile('oh', 'upper', 'senate-special')]
  const skipsFrom = async (fn: () => Promise<unknown>) => {
    const before = recordedSkips().length
    await fn()
    return recordedSkips().slice(before).map(s => s.reason)
  }

  it('reads numbered districts, at-large seats and Senate seats, one race each', async () => {
    let ids: string[] = []
    expect(await skipsFrom(async () => {
      ids = (await fetchYear(2026, RACES, server({ ...LISTS, ...SEATS }))).map(r => r.raceId)
    })).toEqual([])
    expect(ids.sort()).toEqual(['ak-house-at-large', 'az-house-06', 'oh-senate-special'])
  })

  it('records every race it could not load as a skip', async () => {
    const broken = {
      ...LISTS,
      '/race/86915?light=true': civic({ province: 'AK', last_updated: null }),
      '/race/87527?light=true': civic({ province: 'PA' })
    }
    expect(await skipsFrom(() => fetchYear(2026, RACES, server(broken)))).toEqual([
      '2026: 3 of 3 races not loaded: missing fields 1, not readable 1, another date or state 1'
    ])
    expect(await skipsFrom(() => fetchYear(2026, RACES.slice(0, 1), server({ ...LISTS, ...SEATS })))).toEqual([
      '2026: 2 of 3 races not loaded: no matching race on file 2'
    ])
  })

  it('records a national list that cannot be read, and a year with no known list', async () => {
    const [house] = await skipsFrom(() => fetchYear(2026, RACES, server({ [`/race/${NATIONAL_RACES[2026]!.upper}`]: SENATE, ...SEATS })))
    expect(house).toContain('2026 House list could not be read')
    expect(await skipsFrom(() => fetchYear(2024, RACES, server({})))).toEqual([expect.stringContaining('no civicAPI national race IDs for 2024')])
  })
})

describe('names', () => {
  it('compares names without case, accents, nicknames or suffixes', () => {
    expect(nameTokens('José "Pepe" García Jr.')).toEqual(['jose', 'garcia'])
  })

  it('matches one candidate by last name, then first initial, and refuses when unsure', () => {
    const cands = [
      { person_id: 'a', first_name: 'Juan', last_name: 'Ciscomani' },
      { person_id: 'b', first_name: 'Mary', last_name: 'Smith' },
      { person_id: 'c', first_name: 'Mark', last_name: 'Smith' }
    ]
    expect(matchCandidate('Juan Ciscomani', cands)?.person_id).toBe('a')
    expect(matchCandidate('Mary Smith', cands)).toBeNull()
    expect(matchCandidate('Pat Jones', cands)).toBeNull()
    expect(matchCandidate('Mary Smith', [...cands.slice(0, 2), { person_id: 'c', first_name: 'Dan', last_name: 'Smith' }])?.person_id).toBe('b')
  })
})

describe('state results file', () => {
  const csv = [
    'state,level,county,contest,candidate,party,votes,pct,contestTotalVotes,precinctsReporting,precinctsTotal,source,sourceUrl,sourceUpdatedAt,fetchedAt',
    'AZ,state,,U.S. Representative - District 6,Jo Adams,DEM,200,52.6,380,1,1,Arizona Secretary of State,https://example.gov/az,2026-11-07T04:01:47Z,2026-11-07T04:32:08+00:00',
    'AZ,state,,U.S. Representative - District 6,Kim Baker,REP,180,47.4,380,1,1,Arizona Secretary of State,https://example.gov/az,2026-11-07T04:01:47Z,2026-11-07T04:32:08+00:00',
    'AZ,state,,U.S. Representative - District 6,Unofficial Write-in,,300,0,380,1,1,Arizona Secretary of State,https://example.gov/az,2026-11-07T04:01:47Z,2026-11-07T04:32:08+00:00',
    'AZ,county,Pima,U.S. Representative - District 6,Kim Baker,REP,999,90,1000,1,1,Arizona Secretary of State,https://example.gov/az,2026-11-07T04:01:47Z,2026-11-07T04:32:08+00:00',
    'AZ,state,,"State Representative - District No.  6",Lee Cole,REP,5,100,5,1,1,Arizona Secretary of State,https://example.gov/az,2026-11-07T04:01:47Z,2026-11-07T04:32:08+00:00',
    'AZ,state,,U.S. Senator,Max Dunn,DEM,7,100,7,1,1,Candidate list (Wikipedia race summary); official results not posted yet,https://en.wikipedia.org/x,,2026-11-07T04:32:08+00:00'
  ].join('\n')
  const rows = parseCsv(csv)

  it('parses quoted CSV fields', () => {
    expect(rows).toHaveLength(6)
    expect(rows[4]!.contest).toBe('State Representative - District No.  6')
    expect(parseCsv('a,b\n"x, ""y""",2\r\n')).toEqual([{ a: 'x, "y"', b: '2' }])
  })

  it('matches contest names by office and district number', () => {
    const h6 = { chamber: 'lower' as const, officeSlug: 'house-06' }
    expect(contestMatches('U.S. Representative - District 6', h6)).toBe(true)
    expect(contestMatches('Representative in Congress 6', h6)).toBe(true)
    expect(contestMatches('U.S. Representative - District 16', h6)).toBe(false)
    expect(contestMatches('State Representative - District No. 6', h6)).toBe(false)
    expect(contestMatches('US SENATE', { chamber: 'upper', officeSlug: 'senate' })).toBe(true)
    expect(contestMatches('U.S. Senator - Unexpired Term Ending 01/03/2029', { chamber: 'upper', officeSlug: 'senate' })).toBe(false)
    expect(contestMatches('U.S. Senator - Unexpired Term Ending 01/03/2029', { chamber: 'upper', officeSlug: 'senate-special' })).toBe(true)
    // Names seen in the state files.
    expect(contestMatches('Representative to the 120th United States Congress - District 2', { chamber: 'lower', officeSlug: 'house-02' })).toBe(true)
    expect(contestMatches('Regent of the University of Colorado - Congressional District 2', { chamber: 'lower', officeSlug: 'house-02' })).toBe(false)
    expect(contestMatches('Representative Town Meeting District 2', { chamber: 'lower', officeSlug: 'house-02' })).toBe(false)
    expect(contestMatches('Representative in General Assembly District 2', { chamber: 'lower', officeSlug: 'house-02' })).toBe(false)
    expect(contestMatches('NC HOUSE OF REPRESENTATIVES DISTRICT 002', { chamber: 'lower', officeSlug: 'house-02' })).toBe(false)
    expect(contestMatches('US HOUSE OF REPRESENTATIVES DISTRICT 02', { chamber: 'lower', officeSlug: 'house-02' })).toBe(true)
    expect(contestMatches('United States Representative, Eighth District', { chamber: 'lower', officeSlug: 'house-08' })).toBe(true)
    expect(contestMatches('Member, House of Representatives (2nd District)', { chamber: 'lower', officeSlug: 'house-02' })).toBe(true)
    expect(contestMatches('Representative in Congress - 2 Year Term', { chamber: 'lower', officeSlug: 'house-02' })).toBe(false)
  })

  it('reads the dates the files use', () => {
    expect(isoDate('2026-11-07T04:01:47.82Z')).toBe('2026-11-07')
    expect(isoDate('11/6/2026 ')).toBe('2026-11-06')
    expect(isoDate('')).toBeNull()
    expect(isoDate('soon')).toBeNull()
  })

  it('refuses a contest name shared by several districts', () => {
    const shared = parseCsv([
      'state,level,contest,candidate,votes,contestTotalVotes,source',
      'NE,state,U.S. Representative,A One,10,15,Nebraska Secretary of State',
      'NE,state,U.S. Representative,B Two,5,15,Nebraska Secretary of State',
      'NE,state,U.S. Representative,C Three,30,40,Nebraska Secretary of State'
    ].join('\n'))
    expect(repoLeader(shared, { chamber: 'lower', officeSlug: 'house-at-large' })).toBeNull()
  })

  it('finds the statewide leader from an election office feed, skipping write-ins, counties and Wikipedia lists', () => {
    expect(repoLeader(rows, { chamber: 'lower', officeSlug: 'house-06' })).toEqual({
      candidate: 'Jo Adams', votes: 200, contest: 'U.S. Representative - District 6', sourceUrl: 'https://example.gov/az', sourceUpdatedAt: '2026-11-07'
    })
    expect(repoLeader(rows, { chamber: 'upper', officeSlug: 'senate' })).toBeNull()
  })

  it('confirms a call only when civicAPI\'s one winner leads the state\'s own count', () => {
    const race = toCivicRace(civic(), '1') as CivicRace
    const leader = repoLeader(rows, { chamber: 'lower', officeSlug: 'house-06' })
    expect(confirmCall(race, leader)).toBe(true)
    expect(confirmCall(race, null)).toBe(false)
    expect(confirmCall({ ...race, candidates: race.candidates.map(c => ({ ...c, winner: !c.winner })) }, leader)).toBe(false)
    expect(confirmCall({ ...race, candidates: race.candidates.map(c => ({ ...c, winner: true })) }, leader)).toBe(false)
    expect(confirmCall({ ...race, testData: true }, leader)).toBe(false)
    expect(confirmCall({ ...race, disputed: true }, leader)).toBe(false)
  })
})
