import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  directoryInitials, directoryOffice, partyLabel, shownColumn, SORT_OPTIONS, votesWithPartyShare
} from '../app/utils/directory'
import { STATES } from '../app/utils/states'
import {
  DEFAULT_DIRECTORY_QUERY, DIRECTORY_SORTS, directoryQueryToRoute, directoryRpcArgs, hasDirectoryFilters,
  parseDirectoryQuery
} from '../shared/utils/directory'

describe('directory query', () => {
  it('starts from the defaults: all people, grouped by state', () => {
    expect(parseDirectoryQuery({})).toEqual(DEFAULT_DIRECTORY_QUERY)
    expect(directoryQueryToRoute(parseDirectoryQuery({}))).toEqual({})
  })

  it('reads every filter and sort from the URL', () => {
    expect(parseDirectoryQuery({
      state: 'AZ', party: 'rep,dem', chamber: 'house', status: 'challenger', ballot: '2026', sort: 'pacs', dir: 'asc'
    })).toEqual({
      state: 'az', party: ['dem', 'rep'], chamber: 'house', status: 'challenger', ballot: true, sort: 'pacs', desc: false
    })
  })

  it('ignores values it does not know', () => {
    expect(parseDirectoryQuery({
      state: 'arizona', party: 'green,,x', chamber: 'both', status: 'any', ballot: 'yes', sort: 'share', dir: 'up'
    })).toEqual(DEFAULT_DIRECTORY_QUERY)
    expect(parseDirectoryQuery({ state: ['nv', 'az'] }).state).toBe('nv')
  })

  it('sorts figures high to low and names A to Z unless the URL says otherwise', () => {
    expect(parseDirectoryQuery({ sort: 'votes-with-party' }).desc).toBe(true)
    expect(parseDirectoryQuery({ sort: 'name' }).desc).toBe(false)
    expect(parseDirectoryQuery({ sort: 'name', dir: 'desc' }).desc).toBe(true)
  })

  it('writes only what differs from the defaults, and reads it back the same', () => {
    const q = parseDirectoryQuery({ state: 'vt', party: 'oth', ballot: 'true', sort: 'years', dir: 'desc' })
    const route = directoryQueryToRoute(q)
    expect(route).toEqual({ state: 'vt', party: 'oth', ballot: '2026', sort: 'years' })
    expect(parseDirectoryQuery(route)).toEqual(q)
    expect(directoryQueryToRoute({ ...q, desc: false })).toMatchObject({ dir: 'asc' })
  })

  it('tells filters apart from sorting', () => {
    expect(hasDirectoryFilters(parseDirectoryQuery({ sort: 'name' }))).toBe(false)
    expect(hasDirectoryFilters(parseDirectoryQuery({ ballot: '2026' }))).toBe(true)
  })

  it('maps to the database function, one page at a time', () => {
    expect(directoryRpcArgs(parseDirectoryQuery({ party: 'dem' }), null, 50)).toEqual({
      p_cycle: null,
      p_state: null,
      p_parties: ['dem'],
      p_chamber: null,
      p_status: null,
      p_ballot: false,
      p_sort: 'state',
      p_desc: false,
      p_limit: 50,
      p_offset: 50,
      p_current_cycle: 2026
    })
    expect(directoryRpcArgs(DEFAULT_DIRECTORY_QUERY, 2026).p_parties).toBeNull()
  })

  it('offers a menu label for every sort', () => {
    expect(SORT_OPTIONS.map(o => o.value)).toEqual([...DIRECTORY_SORTS])
  })
})

describe('directory display', () => {
  it('names the office held or sought', () => {
    expect(directoryOffice({ chamber: 'senate', state: 'az', district: null })).toBe('U.S. Senate · AZ')
    expect(directoryOffice({ chamber: 'house', state: 'az', district: '07' })).toBe('U.S. House · AZ-07')
    expect(directoryOffice({ chamber: 'house', state: 'ak', district: 'at-large' })).toBe('U.S. House · AK at-large')
  })

  it('always pairs the party letter with its name', () => {
    expect(partyLabel('DEM')).toEqual({ letter: 'D', name: 'Democratic' })
    expect(partyLabel('REP')).toEqual({ letter: 'R', name: 'Republican' })
    expect(partyLabel('IND')).toEqual({ letter: 'I', name: 'Independent' })
    expect(partyLabel('CON')).toEqual({ letter: 'C', name: 'CON' })
    expect(partyLabel(null).name).toBe('No party on file')
  })

  it('shows a whole-number share of votes with party, and none without votes', () => {
    expect(votesWithPartyShare({ votes_cast: 2000, votes_with_party: 1900 })).toBe(95)
    expect(votesWithPartyShare({ votes_cast: 3, votes_with_party: 2 })).toBe(67)
    expect(votesWithPartyShare({ votes_cast: null, votes_with_party: null })).toBeNull()
    expect(votesWithPartyShare({ votes_cast: 0, votes_with_party: 0 })).toBeNull()
  })

  it('shows the sorted figure on phones', () => {
    expect(shownColumn('state')).toBe('pacs')
    expect(shownColumn('outside-against')).toBe('outside')
    expect(shownColumn('votes-with-party')).toBe('votes')
  })

  it('makes initials for the portrait tile', () => {
    expect(directoryInitials({ first_name: 'Ann', last_name: 'Alder' })).toBe('AA')
    expect(directoryInitials({ first_name: null, last_name: 'Birch' })).toBe('B')
  })
})

describe('states', () => {
  it('match the names the database sorts by, in the same order', () => {
    const sql = readFileSync(join(import.meta.dirname, '../supabase/migrations/20261223020000_officials_directory.sql'), 'utf8')
    const pairs = [...sql.matchAll(/\('([a-z]{2})', '([^']+)'\)/g)].map(m => ({ code: m[1], name: m[2] }))
    expect(pairs).toEqual([...STATES])
    expect([...STATES].sort((a, b) => a.name.localeCompare(b.name, 'en'))).toEqual([...STATES])
  })
})
