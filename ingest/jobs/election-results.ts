// General-election results for federal races, from two sources used together:
//
// - civicAPI (https://civicapi.org), free and keyless, which reports vote counts
//   and its own winner calls. Its docs ask for attribution ("link to civicapi.org
//   or list our name"); the race page credits it beside every result.
// - pushbuild/us-2026-election-results on GitHub (CC0 1.0), one CSV per state of
//   unofficial vote counts from each state's own results feed.
//
// A call counts (race_results.confirmed) only when civicAPI names exactly one
// winner and the same person leads the votes in the state's own results in the
// repository. Everything else is stored but unconfirmed, and the race page shows
// no Won or Lost for it. Every row keeps civicAPI's own race ID and update time,
// and a confirmed row keeps the repository file and its fetch date. All results
// are unofficial until the states certify.
//
// civicAPI holds one national race per chamber and year, with an entry for every
// district ("az-06", "ak-al") or state ("oh") that carries that race's own ID.
// The job starts from those entries: they name the seat outright, so nothing is
// read out of race names ("Arizona's 6th Congressional District"), and one
// request per seat is enough. Its race search is not used: it returns at most
// 500 races, and most states hold more on a general election day.
import type { Db, JobResult } from '../lib/db.ts'
import { download, isNotFound } from '../lib/fetch.ts'
import { recordSkip } from '../lib/report.ts'
import { selected } from '../lib/selection.ts'

/** Run order: see ingest/run.ts. Needs races and candidacies (fec-candidates). */
export const order = 25

const CIVICAPI = process.env.CIVICAPI_BASE ?? 'https://civicapi.org/api/v2'
/** The year the state results repository covers. */
const REPO_YEAR = 2026
const REPO_RAW = process.env.ELECTION_RESULTS_REPO_RAW ?? 'https://raw.githubusercontent.com/pushbuild/us-2026-election-results/main/data'

/** First Tuesday after the first Monday in November: the federal general election. */
export function generalElectionDate(year: number): string {
  const nov1 = new Date(Date.UTC(year, 10, 1))
  const firstMonday = 1 + ((8 - nov1.getUTCDay()) % 7)
  return `${year}-11-${String(firstMonday + 1).padStart(2, '0')}`
}

/** ELECTION_YEARS, e.g. "2026"; default: the most recent even year whose general election has passed. */
export function electionYears(value = process.env.ELECTION_YEARS, now = new Date()): number[] {
  if (value) return selected('ELECTION_YEARS', value, [...new Set(value.split(',').map(v => Number(v.trim())).filter(y => Number.isInteger(y) && y % 2 === 0))].sort())
  const y = now.getUTCFullYear()
  const even = y % 2 === 0 ? y : y - 1
  return [now.toISOString().slice(0, 10) > generalElectionDate(even) ? even : even - 2]
}

// civicAPI -------------------------------------------------------------------

export interface CivicCandidate {
  name: string
  party: string | null
  winner: boolean
  votes: number | null
  percent: number | null
}

export interface CivicRace {
  id: string
  name: string
  type: string
  scope: string
  date: string
  state: string
  district: string | null
  lastUpdated: string
  percentReporting: number | null
  round: number | null
  testData: boolean
  disputed: boolean
  candidates: CivicCandidate[]
}

const str = (v: unknown) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : null)
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null)

/** One race from civicAPI's JSON, or null when a field the job relies on is missing. */
export function toCivicRace(raw: unknown, id?: string): CivicRace | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const raceId = str(r.id ?? r.race_id ?? r.raceid) ?? id ?? null
  const name = str(r.election_name)
  const date = str(r.election_date)?.slice(0, 10) ?? null
  const state = str(r.province)
  const updated = str(r.last_updated)
  if (!raceId || !name || !date || !state || !updated || !Array.isArray(r.candidates)) return null
  const candidates: CivicCandidate[] = []
  for (const c of r.candidates as unknown[]) {
    if (!c || typeof c !== 'object') continue
    const o = c as Record<string, unknown>
    const cname = str(o.name)
    if (!cname) continue
    candidates.push({ name: cname, party: str(o.party), winner: o.winner === true, votes: num(o.votes), percent: num(o.percent) })
  }
  return {
    id: raceId,
    name,
    type: str(r.election_type) ?? '',
    scope: str(r.election_scope) ?? '',
    date,
    state: state.toLowerCase(),
    district: str(r.district),
    lastUpdated: updated,
    percentReporting: num(r.percent_reporting),
    round: num(r.round),
    testData: r.test_data === true,
    disputed: r.is_disputed === true,
    candidates
  }
}

type Chamber = 'upper' | 'lower'

/**
 * civicAPI's national race for each chamber, by election year. Add a year when
 * civicAPI publishes it. An unknown ID returns some other election, not an
 * error, so nationalSeats checks what came back.
 */
export const NATIONAL_RACES: Record<number, Record<Chamber, string>> = {
  2026: { lower: '87524', upper: '87528' }
}

const NATIONAL_TYPE: Record<Chamber, RegExp> = { lower: /house of representatives/i, upper: /senate/i }

export interface Seat {
  /** civicAPI's ID for the seat's own race. */
  id: string
  chamber: Chamber
  state: string
  /** Our office slug for a House seat; null for the Senate, where a state's seat may be a special. */
  officeSlug: string | null
}

/** Every seat in a national race, or an error when the response is not that chamber's general election. */
export function nationalSeats(raw: unknown, chamber: Chamber, date: string): Seat[] {
  const r = (raw ?? {}) as Record<string, unknown>
  const isExpected = r.country === 'US' && str(r.election_date)?.slice(0, 10) === date
    && NATIONAL_TYPE[chamber].test(str(r.election_type) ?? '') && r.region_results && typeof r.region_results === 'object'
  if (!isExpected) throw new Error(`not the ${date} national ${chamber === 'lower' ? 'House' : 'Senate'} race`)
  const seats: Seat[] = []
  for (const [key, region] of Object.entries(r.region_results as Record<string, Record<string, unknown> | null>)) {
    const m = key.toLowerCase().match(chamber === 'lower' ? /^([a-z]{2})-(\d{1,2}|al)$/ : /^([a-z]{2})$/)
    const id = str(region?.election_id)
    if (!m || !id) throw new Error(`unexpected entry "${key}" in the national ${chamber === 'lower' ? 'House' : 'Senate'} race`)
    const district = m[2]
    seats.push({
      id,
      chamber,
      state: m[1]!,
      officeSlug: !district ? null : district === 'al' ? 'house-at-large' : `house-${district.padStart(2, '0')}`
    })
  }
  return seats
}

// Names ----------------------------------------------------------------------

const SUFFIX = /^(jr|sr|ii|iii|iv|v)$/

/** Lowercase name tokens with punctuation, quoted nicknames and suffixes removed. */
export function nameTokens(name: string): string[] {
  return name
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/"[^"]*"|\([^)]*\)/g, ' ')
    .toLowerCase()
    .replace(/[^a-z\s-]/g, ' ')
    .split(/\s+/)
    .filter(t => t && !SUFFIX.test(t))
}

/** Last name as compared: the final token (hyphenated names compare whole). */
export function lastName(name: string): string | null {
  return nameTokens(name).at(-1) ?? null
}

export interface RaceCandidateRef {
  person_id: string
  first_name: string | null
  last_name: string
}

/** The one candidate in our race with the same last name and first initial, or null when none or several fit. */
export function matchCandidate(name: string, candidates: RaceCandidateRef[]): RaceCandidateRef | null {
  const tokens = nameTokens(name)
  const last = tokens.at(-1)
  if (!last) return null
  const byLast = candidates.filter(c => lastName(c.last_name) === last)
  if (byLast.length <= 1) return byLast[0] ?? null
  const initial = tokens[0]?.[0]
  const byInitial = byLast.filter(c => nameTokens(c.first_name ?? '')[0]?.[0] === initial)
  return byInitial.length === 1 ? byInitial[0]! : null
}

// State results repository ---------------------------------------------------

/** RFC 4180 CSV: quoted fields, doubled quotes, commas and newlines inside quotes. */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"'
        i++
      } else if (ch === '"') {
        quoted = false
      } else {
        field += ch
      }
    } else if (ch === '"') {
      quoted = true
    } else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else {
      field += ch
    }
  }
  if (field !== '' || row.length) {
    row.push(field)
    rows.push(row)
  }
  const [header, ...body] = rows.filter(r => r.some(v => v !== ''))
  if (!header) return []
  return body.map(r => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ''])))
}

/** A date in any form the files use ("2026-11-07T04:01:47Z", "11/6/2026 "), as YYYY-MM-DD, or null. */
export function isoDate(value: string | undefined): string | null {
  const v = value?.trim()
  if (!v) return null
  const iso = v.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`
  const us = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/)
  if (us) return `${us[3]}-${us[1]!.padStart(2, '0')}-${us[2]!.padStart(2, '0')}`
  return null
}

export interface RepoLeader {
  candidate: string
  votes: number
  contest: string
  sourceUrl: string
  sourceUpdatedAt: string
}

const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth',
  'eleventh', 'twelfth', 'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth', 'seventeenth', 'eighteenth', 'nineteenth', 'twentieth']

/** The district number a contest name gives, or null. "2 Year Term" and "120th Congress" are not districts. */
export function contestDistrict(contest: string): number | null {
  const c = contest.toLowerCase()
    .replace(/\d+\s*-?\s*year/g, ' ')
    .replace(/\d+(st|nd|rd|th)\s+(united states\s+)?congress\b/g, ' ')
  const word = ORDINALS.findIndex(o => new RegExp(`\\b${o}\\b`).test(c))
  if (word >= 0) return word + 1
  const digits = [...c.matchAll(/\d+/g)].map(d => Number(d[0]))
  return digits.length ? digits.at(-1)! : null
}

/** Does a repository contest name describe this office? Names differ by state. */
export function contestMatches(contest: string, office: { chamber: 'upper' | 'lower', officeSlug: string }): boolean {
  const c = contest.toLowerCase().replace(/\s+/g, ' ')
  const special = /special|unexpired/.test(c)
  if (special !== office.officeSlug.endsWith('-special')) return false
  // Other offices whose names mention Congress, a house or a district.
  if (/\bstate\b|governor|legislat|general assembly|town meeting|regent|board|commission|education|delegate|judge/.test(c)) return false
  if (/^\s*(?!us\b)[a-z]{2} (house|senate)\b/.test(c)) return false
  if (office.chamber === 'upper') return /senat/.test(c) && /u\.? ?s\.?|united states|in congress/.test(c)
  const federal = /u\.? ?s\.? |united states|congress/.test(c) || /house of representatives/.test(c)
  if (!federal || !/representative|congress|house/.test(c)) return false
  const m = office.officeSlug.match(/^house-(\d{2})/)
  const district = contestDistrict(c)
  if (!m) return district === null
  return district === Number(m[1])
}

/**
 * The vote leader of one office in a state's results file: statewide rows from an
 * election office feed only (not candidate lists copied from Wikipedia), one contest.
 * Null when no contest or more than one matches, or the top two are tied.
 */
export function repoLeader(rows: Record<string, string>[], office: { chamber: 'upper' | 'lower', officeSlug: string }): RepoLeader | null {
  const usable = rows.filter(r => r.level === 'state' && !/wikipedia|candidate list/i.test(r.source ?? '') && contestMatches(r.contest ?? '', office))
  const contests = [...new Set(usable.map(r => r.contest))]
  if (contests.length !== 1) return null
  // One contest name used for several districts shows as several contest totals: ambiguous.
  if (new Set(usable.map(r => r.contestTotalVotes).filter(Boolean)).size > 1) return null
  const ranked = usable
    .filter(r => !/write-?in/i.test(r.candidate ?? ''))
    .map(r => ({ r, votes: Number(r.votes) }))
    .filter(x => Number.isFinite(x.votes) && x.votes > 0)
    .sort((a, b) => b.votes - a.votes)
  const top = ranked[0]
  if (!top || (ranked[1] && ranked[1].votes === top.votes)) return null
  return {
    candidate: top.r.candidate!,
    votes: top.votes,
    contest: contests[0]!,
    sourceUrl: top.r.sourceUrl ?? '',
    sourceUpdatedAt: isoDate(top.r.sourceUpdatedAt) ?? isoDate(top.r.fetchedAt) ?? ''
  }
}

/** A call is confirmed when civicAPI names exactly one winner and the state's own results have the same leader. */
export function confirmCall(race: CivicRace, leader: RepoLeader | null): boolean {
  if (race.testData || race.disputed || !leader) return false
  const winners = race.candidates.filter(c => c.winner)
  if (winners.length !== 1) return false
  const a = nameTokens(winners[0]!.name)
  const b = nameTokens(leader.candidate)
  return !!a.length && !!b.length && a.at(-1) === b.at(-1) && a[0]![0] === b[0]![0]
}

// Job ------------------------------------------------------------------------

type Get = typeof download

interface RaceRow {
  race_id: string
  state: string
  chamber: Chamber
  office_slug: string
}

/** One seat's race as read, with the state's own leader for it. */
export interface SeatResult {
  raceId: string
  race: CivicRace
  leader: RepoLeader | null
  repoUrl: string | null
}

/** Our race for a seat. A state's Senate seat is its one Senate race on file; with two, the race's name says which is the special. */
export function raceFor(seat: Seat, race: CivicRace, races: RaceRow[]): RaceRow | null {
  const inState = races.filter(r => r.state === seat.state && r.chamber === seat.chamber)
  if (seat.officeSlug) return inState.find(r => r.office_slug === seat.officeSlug) ?? null
  if (inState.length <= 1) return inState[0] ?? null
  const slug = /special|unexpired/i.test(race.name) ? 'senate-special' : 'senate'
  return inState.find(r => r.office_slug === slug) ?? null
}

/** Reads one year's seats from civicAPI and the state files. Makes no database calls. Every seat that could not be read is recorded as a skip. */
export async function fetchYear(year: number, races: RaceRow[], get: Get = download): Promise<SeatResult[]> {
  const getJson = async (url: string): Promise<unknown> => JSON.parse((await get(url)).body.toString('utf8'))
  if (!races.length) {
    recordSkip('election-results', `no ${year} House or Senate races on file; run fec-candidates first`)
    return []
  }
  const national = NATIONAL_RACES[year]
  if (!national) {
    recordSkip('election-results', `no civicAPI national race IDs for ${year}; add them to NATIONAL_RACES`)
    return []
  }

  const date = generalElectionDate(year)
  const seats: Seat[] = []
  for (const chamber of ['lower', 'upper'] as const) {
    try {
      seats.push(...nationalSeats(await getJson(`${CIVICAPI}/race/${national[chamber]}`), chamber, date))
    } catch (error) {
      recordSkip('election-results', `civicAPI's ${year} ${chamber === 'lower' ? 'House' : 'Senate'} list could not be read: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  const results: SeatResult[] = []
  const notLoaded: Record<string, number> = {}
  const drop = (why: string) => (notLoaded[why] = (notLoaded[why] ?? 0) + 1)
  for (const state of [...new Set(seats.map(s => s.state))].sort()) {
    const { rows: repoRows, url: repoUrl } = await stateFile(year, state, get)
    for (const seat of seats.filter(s => s.state === state)) {
      let race: CivicRace | null
      try {
        race = toCivicRace(await getJson(`${CIVICAPI}/race/${encodeURIComponent(seat.id)}?light=true`), seat.id)
      } catch {
        drop('not readable')
        continue
      }
      const ours = race && raceFor(seat, race, races)
      if (!race) drop('missing fields')
      else if (race.date !== date || (/^[a-z]{2}$/.test(race.state) && race.state !== state)) drop('another date or state')
      else if (!ours) drop('no matching race on file')
      else {
        const leader = repoRows.length ? repoLeader(repoRows, { chamber: ours.chamber, officeSlug: ours.office_slug }) : null
        results.push({ raceId: ours.race_id, race, leader, repoUrl })
      }
    }
  }
  const reasons = Object.entries(notLoaded).map(([why, n]) => `${why} ${n}`)
  if (reasons.length) recordSkip('election-results', `${year}: ${seats.length - results.length} of ${seats.length} races not loaded: ${reasons.join(', ')}`)
  return results
}

/** The state's own results from the repository, for confirming calls (2026 files only). */
async function stateFile(year: number, state: string, get: Get): Promise<{ rows: Record<string, string>[], url: string | null }> {
  if (year !== REPO_YEAR) return { rows: [], url: null }
  const url = `${REPO_RAW}/${state}.csv`
  try {
    return { rows: parseCsv((await get(url)).body.toString('utf8')), url }
  } catch (error) {
    // Not every state has a file; its calls then stay unconfirmed.
    if (!isNotFound(error)) recordSkip('election-results', `${state.toUpperCase()} ${year}: the state's own results could not be read, so no call there is confirmed`)
    return { rows: [], url: null }
  }
}

/** Downloads every year's results, with no transaction open (see PhasedJob in lib/db.ts). */
export async function prepare(db: Db, get: Get = download): Promise<SeatResult[]> {
  const results: SeatResult[] = []
  for (const year of electionYears()) {
    const { rows: races } = await db.query<RaceRow>(
      `select id as race_id, state, chamber, office_slug from public.races
       where jurisdiction = 'us' and year = $1 order by state, office_slug`, [year])
    results.push(...await fetchYear(year, races, get))
  }
  return results
}

/** Replaces the results of every race that was read. Earlier results of a race that was not are kept. */
export async function load(db: Db, results: SeatResult[]): Promise<JobResult> {
  let rows = 0
  let asOf: string | null = null
  let unmatched = 0
  for (const { raceId, race, leader, repoUrl } of results) {
    const { rows: cands } = await db.query<RaceCandidateRef>(
      `select c.person_id, p.first_name, p.last_name from public.candidacies c
       join public.people p on p.id = c.person_id where c.race_id = $1`, [raceId])
    const matched = race.candidates.map(c => ({ c, person: matchCandidate(c.name, cands) }))
    // A confirmed call needs its winner on file; otherwise nothing in the race is confirmed.
    const isConfirmed = confirmCall(race, leader) && matched.some(m => m.c.winner && m.person)

    await db.query(`delete from public.race_results where race_id = $1 and source = 'civicapi'`, [raceId])
    const updated = race.lastUpdated.slice(0, 10)
    for (const { c, person } of matched) {
      if (!person) {
        unmatched++
        continue
      }
      await db.query(
        `insert into public.race_results (race_id, person_id, source, source_race_id, votes, pct, percent_reporting,
           winner, confirmed, confirm_source_url, confirm_as_of, as_of, unofficial)
         values ($1, $2, 'civicapi', $3, $4, $5, $6, $7, $8, $9, $10, $11, true)
         on conflict (race_id, person_id, source) do nothing`,
        [raceId, person.person_id, race.id, c.votes, c.percent, race.percentReporting, c.winner,
          isConfirmed, isConfirmed ? (leader!.sourceUrl ? `${repoUrl} (from ${leader!.sourceUrl})` : repoUrl) : null,
          isConfirmed ? leader!.sourceUpdatedAt || null : null, updated])
      rows++
    }
    if (!asOf || updated > asOf) asOf = updated
  }
  console.log(`election-results: ${results.length} races read; ${unmatched} candidates not on file left out`)
  return { rows, asOf }
}
