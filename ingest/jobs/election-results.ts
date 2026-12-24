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
// Untested against the live services from the build sandbox, which cannot reach
// civicapi.org. The request and response shapes follow civicAPI's documentation
// (/api/v2/race/search, /api/v2/race/{id}) and a sample race; anything that does
// not match is skipped and counted in the job's warnings, never guessed.
import type { Db, JobResult } from '../lib/db.ts'
import { download, isNotFound } from '../lib/fetch.ts'
import { recordSkip } from '../lib/report.ts'
import { selected } from '../lib/selection.ts'

/** Run order: see ingest/run.ts. Needs races and candidacies (fec-candidates). */
export const order = 25

const CIVICAPI = process.env.CIVICAPI_BASE ?? 'https://civicapi.org/api/v2'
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

/** Race IDs from a search response: a list, or a list under races or results. */
export function searchIds(body: unknown): string[] {
  const list = Array.isArray(body)
    ? body
    : body && typeof body === 'object'
      ? ((body as Record<string, unknown>).races ?? (body as Record<string, unknown>).results)
      : null
  if (!Array.isArray(list)) return []
  return list.map(item => (item && typeof item === 'object'
    ? str((item as Record<string, unknown>).id ?? (item as Record<string, unknown>).race_id ?? (item as Record<string, unknown>).raceid)
    : str(item))).filter((v): v is string => !!v)
}

/** Our race key for a civicAPI race: chamber and office slug, or null for anything but U.S. House and Senate. */
export function officeOf(race: Pick<CivicRace, 'name' | 'type' | 'scope' | 'district'>): { chamber: 'upper' | 'lower', officeSlug: string } | null {
  const text = `${race.type} ${race.name}`
  if (/governor|state senate|state house|legislat|assembly|delegates/i.test(text)) return null
  const special = /special|unexpired/i.test(race.name)
  if (/senat/i.test(text) && /u\.?\s?s\.?|united states|federal/i.test(`${text} ${race.scope}`)) {
    return { chamber: 'upper', officeSlug: special ? 'senate-special' : 'senate' }
  }
  if (/house|representative|congress/i.test(text) && !/state/i.test(race.type)) {
    const m = `${race.name} ${race.district ?? ''}`.match(/(?:district|cd|no\.?)\s*(\d{1,2})\b/i) ?? race.district?.match(/^(\d{1,2})$/)
    const atLarge = /at[- ]large/i.test(`${race.name} ${race.district ?? ''}`)
    if (!m && !atLarge) return null
    const slug = atLarge ? 'house-at-large' : `house-${m![1]!.padStart(2, '0')}`
    return { chamber: 'lower', officeSlug: special ? `${slug}-special` : slug }
  }
  return null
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

async function getJson(url: string): Promise<unknown> {
  const { body } = await download(url)
  return JSON.parse(body.toString('utf8'))
}

interface RaceRow {
  race_id: string
  state: string
  chamber: 'upper' | 'lower'
  office_slug: string
}

export async function run(db: Db): Promise<JobResult> {
  let rows = 0
  let asOf: string | null = null
  const skipped: Record<string, number> = {}
  let unreadable = 0
  const skip = (why: string) => (skipped[why] = (skipped[why] ?? 0) + 1)

  for (const year of electionYears()) {
    const date = generalElectionDate(year)
    const { rows: races } = await db.query<RaceRow>(
      `select id as race_id, state, chamber, office_slug from public.races
       where jurisdiction = 'us' and year = $1 order by state, office_slug`, [year])
    const byKey = new Map(races.map(r => [`${r.state}:${r.office_slug}`, r]))
    if (!races.length) recordSkip('election-results', `no ${year} House or Senate races on file; run fec-candidates first`)
    const states = [...new Set(races.map(r => r.state))]

    for (const state of states) {
      let ids: string[]
      try {
        const q = new URLSearchParams({ country: 'US', province: state.toUpperCase(), start_date: date, end_date: date, limit: '500' })
        ids = searchIds(await getJson(`${CIVICAPI}/race/search?${q}`))
      } catch (error) {
        recordSkip('election-results', `civicAPI search failed for ${state.toUpperCase()} ${year}: ${error instanceof Error ? error.message : String(error)}`)
        continue
      }

      // The state's own results, from the repository, for confirming calls (2026 files only).
      let repoRows: Record<string, string>[] = []
      let repoUrl: string | null = null
      if (year === 2026) {
        repoUrl = `${REPO_RAW}/${state}.csv`
        try {
          repoRows = parseCsv((await download(repoUrl)).body.toString('utf8'))
        } catch (error) {
          // Not every state has a file; its calls then stay unconfirmed.
          if (!isNotFound(error)) recordSkip('election-results', `${state.toUpperCase()} ${year}: the state's own results could not be read, so no call there is confirmed`)
          repoRows = []
          repoUrl = null
        }
      }

      for (const id of ids) {
        let race: CivicRace | null
        try {
          race = toCivicRace(await getJson(`${CIVICAPI}/race/${encodeURIComponent(id)}?light=true`), id)
        } catch {
          unreadable++
          continue
        }
        if (!race) {
          skip('race missing fields')
          continue
        }
        if (race.date !== date) {
          skip('not the general election date')
          continue
        }
        const office = officeOf(race)
        if (!office) {
          skip('not a U.S. House or Senate race')
          continue
        }
        const ours = byKey.get(`${state}:${office.officeSlug}`)
        if (!ours) {
          skip('no matching race on file')
          continue
        }

        const { rows: cands } = await db.query<RaceCandidateRef>(
          `select c.person_id, p.first_name, p.last_name from public.candidacies c
           join public.people p on p.id = c.person_id where c.race_id = $1`, [ours.race_id])
        const leader = repoRows.length ? repoLeader(repoRows, office) : null
        const confirmed = confirmCall(race, leader)
        const matched = race.candidates.map(c => ({ c, person: matchCandidate(c.name, cands) }))
        // A confirmed call needs its winner on file; otherwise nothing in the race is confirmed.
        const winnerMatched = matched.some(m => m.c.winner && m.person)
        const isConfirmed = confirmed && winnerMatched
        for (const m of matched) if (!m.person) skip('candidate not matched')

        await db.query(`delete from public.race_results where race_id = $1 and source = 'civicapi'`, [ours.race_id])
        const updated = race.lastUpdated.slice(0, 10)
        for (const { c, person } of matched) {
          if (!person) continue
          await db.query(
            `insert into public.race_results (race_id, person_id, source, source_race_id, votes, pct, percent_reporting,
               winner, confirmed, confirm_source_url, confirm_as_of, as_of, unofficial)
             values ($1, $2, 'civicapi', $3, $4, $5, $6, $7, $8, $9, $10, $11, true)
             on conflict (race_id, person_id, source) do nothing`,
            [ours.race_id, person.person_id, race.id, c.votes, c.percent, race.percentReporting, c.winner,
              isConfirmed, isConfirmed ? (leader!.sourceUrl ? `${repoUrl} (from ${leader!.sourceUrl})` : repoUrl) : null,
              isConfirmed ? leader!.sourceUpdatedAt || null : null, updated])
          rows++
        }
        if (!asOf || updated > asOf) asOf = updated
      }
    }
  }

  if (unreadable) recordSkip('election-results', `${unreadable} races could not be read from civicAPI`)
  const notes = Object.entries(skipped).map(([why, n]) => `${why}: ${n}`).join('; ')
  if (notes) console.log(`election-results: skipped ${notes}`)
  return { rows, asOf }
}
