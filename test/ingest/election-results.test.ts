import { describe, expect, it } from 'vitest'
import {
  confirmCall, contestMatches, electionYears, generalElectionDate, matchCandidate, nameTokens, officeOf,
  isoDate, parseCsv, repoLeader, searchIds, toCivicRace, type CivicRace
} from '../../ingest/jobs/election-results.ts'

const civic = (over: Record<string, unknown> = {}) => ({
  election_name: 'U.S. House Arizona District 6', election_type: 'U.S. House', election_scope: 'Federal',
  election_date: '2026-11-03T00:00:00Z', country: 'US', province: 'AZ', district: null, is_disputed: false,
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

  it('reads race IDs from a search response in any of its documented shapes', () => {
    expect(searchIds([{ id: 1 }, { race_id: '2' }, 3])).toEqual(['1', '2', '3'])
    expect(searchIds({ races: [{ raceid: 4 }] })).toEqual(['4'])
    expect(searchIds({ results: [{ id: '5' }] })).toEqual(['5'])
    expect(searchIds({ error: 'x' })).toEqual([])
  })

  it('maps House and Senate races to our office slugs, and nothing else', () => {
    expect(officeOf({ name: 'U.S. House Arizona District 6', type: 'U.S. House', scope: 'Federal', district: null })).toEqual({ chamber: 'lower', officeSlug: 'house-06' })
    expect(officeOf({ name: 'U.S. Representative', type: 'House', scope: 'Federal', district: '12' })).toEqual({ chamber: 'lower', officeSlug: 'house-12' })
    expect(officeOf({ name: 'U.S. House Alaska At-Large', type: 'U.S. House', scope: 'Federal', district: null })).toEqual({ chamber: 'lower', officeSlug: 'house-at-large' })
    expect(officeOf({ name: 'U.S. Senate Ohio Special', type: 'U.S. Senate', scope: 'Federal', district: null })).toEqual({ chamber: 'upper', officeSlug: 'senate-special' })
    expect(officeOf({ name: 'U.S. Senate', type: 'Senate', scope: 'Federal', district: null })).toEqual({ chamber: 'upper', officeSlug: 'senate' })
    expect(officeOf({ name: 'Governor', type: 'Governor', scope: 'State', district: null })).toBeNull()
    expect(officeOf({ name: 'State Senate District 4', type: 'State Senate', scope: 'State', district: null })).toBeNull()
    expect(officeOf({ name: 'U.S. House', type: 'U.S. House', scope: 'Federal', district: null })).toBeNull()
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
