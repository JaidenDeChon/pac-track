import { randomUUID } from 'node:crypto'
import { json, type Db, type JobResult } from '../lib/db.ts'
import { download } from '../lib/fetch.ts'
import { bulkUrl, parsePipe, party, state, unzipText } from '../lib/fec.ts'
import { parseFecName, type PersonName } from '../lib/names.ts'
import { SlugAllocator } from '../lib/slug.ts'
import { cycles } from './fec-committees.ts'

// FEC candidate master bulk file (cn): House and Senate candidates, their races
// and candidacies. Presidential candidates are skipped.

// https://www.fec.gov/campaign-finance-data/candidate-master-file-description/
export const CN_COLUMNS = [
  'CAND_ID', 'CAND_NAME', 'CAND_PTY_AFFILIATION', 'CAND_ELECTION_YR', 'CAND_OFFICE_ST', 'CAND_OFFICE',
  'CAND_OFFICE_DISTRICT', 'CAND_ICI', 'CAND_STATUS', 'CAND_PCC', 'CAND_ST1', 'CAND_ST2', 'CAND_CITY', 'CAND_ST', 'CAND_ZIP'
] as const

export type CandidacyStatus = 'incumbent' | 'challenger' | 'open_seat'

export interface CandidateRecord {
  candId: string
  /** The name as filed, e.g. "CARL, JERRY LEE, JR". */
  rawName: string
  name: PersonName
  party: string | null
  electionYear: number | null
  chamber: 'lower' | 'upper'
  state: string
  /** '07' or 'at-large' for a valid House seat, null for the Senate or an unusable district. */
  district: string | null
  /** False when a House district does not exist in the state (e.g. GA-00, MT-22). */
  validSeat: boolean
  /** CAND_ICI: I, C or O; null when blank. */
  ici: 'I' | 'C' | 'O' | null
  /** CAND_STATUS: C statutory candidate, F future election, N not yet statutory, P prior cycle. */
  fecStatus: string | null
  /** Mailing street and ZIP, used only to tell whether two IDs belong to one filer; never stored. */
  street: string | null
  zip: string | null
}

// States and territories with one at-large House seat. Montana had one seat until
// the 2022 election (2020 census apportionment).
const AT_LARGE = new Set(['ak', 'de', 'nd', 'sd', 'vt', 'wy', 'dc', 'as', 'gu', 'mp', 'pr', 'vi'])
export const isAtLarge = (st: string, year: number) => AT_LARGE.has(st) || (st === 'mt' && year < 2022)

/** '07' for a numbered district, 'at-large' for an at-large seat, null when the district cannot exist. */
export function houseDistrict(st: string, raw: string | null, year: number): string | null {
  const n = raw && /^\d{1,2}$/.test(raw) ? Number(raw) : raw ? NaN : 0
  if (Number.isNaN(n)) return null
  if (isAtLarge(st, year)) return n <= 1 ? 'at-large' : null
  return n >= 1 ? String(n).padStart(2, '0') : null
}

export function toCandidates(text: string): CandidateRecord[] {
  return parsePipe(text, CN_COLUMNS)
    .filter(r => r.CAND_ID && /^[HS][0-9][A-Z]{2}[0-9A-Z]{5}$/.test(r.CAND_ID) && r.CAND_NAME
      && (r.CAND_OFFICE === 'H' || r.CAND_OFFICE === 'S') && state(r.CAND_OFFICE_ST))
    .map((r) => {
      const st = state(r.CAND_OFFICE_ST)!
      const year = r.CAND_ELECTION_YR && /^\d{4}$/.test(r.CAND_ELECTION_YR) ? Number(r.CAND_ELECTION_YR) : null
      const house = r.CAND_OFFICE === 'H'
      const district = house ? houseDistrict(st, r.CAND_OFFICE_DISTRICT, year ?? 0) : null
      return {
        candId: r.CAND_ID!,
        rawName: r.CAND_NAME!,
        name: parseFecName(r.CAND_NAME!),
        party: party(r.CAND_PTY_AFFILIATION),
        electionYear: year,
        chamber: house ? 'lower' as const : 'upper' as const,
        state: st,
        district,
        validSeat: !house || district !== null,
        ici: r.CAND_ICI === 'I' || r.CAND_ICI === 'C' || r.CAND_ICI === 'O' ? r.CAND_ICI : null,
        fecStatus: r.CAND_STATUS,
        street: r.CAND_ST1 ? r.CAND_ST1.toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim() || null : null,
        zip: r.CAND_ZIP && /^\d{5}/.test(r.CAND_ZIP) ? r.CAND_ZIP.slice(0, 5) : null
      }
    })
}

export interface RaceRecord {
  state: string
  chamber: 'lower' | 'upper'
  district: string | null
  year: number
  election_type: 'general' | 'special'
  /** 'house-07', 'house-at-large' or 'senate'. */
  office_slug: string
}

export interface CandidacyRecord {
  candId: string
  /** Key of the race in RaceRecord terms: state/office_slug/year. */
  race: string
  party: string | null
  status: CandidacyStatus
}

export const officeSlug = (c: Pick<CandidateRecord, 'chamber' | 'district'>) =>
  c.chamber === 'upper' ? 'senate' : `house-${c.district}`
export const raceKey = (r: { state: string, office_slug: string, year: number }) => `${r.state}/${r.office_slug}/${r.year}`

/**
 * Races and candidacies for one cycle's file.
 *
 * A candidacy is a row whose CAND_ELECTION_YR is the cycle year (the general
 * election) or the odd year before it (a special election that year). Rows for
 * other years belong to another cycle's file: future Senate terms, prior races.
 *
 * Anyone can register as a candidate for any seat, so a seat gets a race only
 * when the file shows it is contested that year: a candidate is marked incumbent
 * or open seat, or at least two candidates are statutory candidates (raised or
 * spent over $5,000). This leaves out Senate seats not up that year and
 * districts that do not exist, which only unregistered filers list.
 */
export function toRaces(candidates: CandidateRecord[], cycle: number): { races: RaceRecord[], candidacies: CandidacyRecord[] } {
  const bySeat = new Map<string, CandidateRecord[]>()
  for (const c of candidates) {
    if (!c.validSeat || (c.electionYear !== cycle && c.electionYear !== cycle - 1)) continue
    const key = raceKey({ state: c.state, office_slug: officeSlug(c), year: c.electionYear })
    bySeat.set(key, [...bySeat.get(key) ?? [], c])
  }

  const races: RaceRecord[] = []
  const candidacies: CandidacyRecord[] = []
  for (const [key, seat] of [...bySeat].sort(([a], [b]) => a.localeCompare(b))) {
    const marked = seat.some(c => c.ici === 'I' || c.ici === 'O')
    const statutory = seat.filter(c => c.fecStatus === 'C').length
    if (!marked && statutory < 2) continue
    const first = seat[0]!
    const year = first.electionYear!
    races.push({
      state: first.state,
      chamber: first.chamber,
      district: first.district,
      year,
      election_type: year % 2 === 0 ? 'general' : 'special',
      office_slug: officeSlug(first)
    })
    // A blank CAND_ICI follows the seat: open seat when another candidate says so
    // and none is the incumbent, otherwise challenger.
    const blank: CandidacyStatus = seat.some(c => c.ici === 'O') && !seat.some(c => c.ici === 'I') ? 'open_seat' : 'challenger'
    for (const c of seat) {
      candidacies.push({
        candId: c.candId,
        race: key,
        party: c.party,
        status: c.ici === 'I' ? 'incumbent' : c.ici === 'O' ? 'open_seat' : c.ici === 'C' ? 'challenger' : blank
      })
    }
  }
  return { races, candidacies }
}

export interface PersonGroup {
  /** FEC candidate IDs of one person, sorted. */
  candIds: string[]
  name: PersonName
  /** Office state of the latest row. */
  state: string
  /** Plainest first: name, name + state, name + state + district. */
  slugCandidates: string[]
  /** Has a candidacy in a loaded cycle; such people get plain slugs first. */
  running: boolean
  statutory: boolean
}

/**
 * One group per person. A filer gets a new FEC ID for each office sought, and
 * some get several for one seat. Rows are one person when the full name is the
 * same apart from titles and the office is in the same state ("SMITH, JOHN MR"
 * and "SMITH, JOHN"), or when first name, last name and suffix match and so does
 * the mailing street or ZIP code ("HAMPTON, EDWARD J MR" and "HAMPTON, EDWARD
 * JAMES" at one address).
 */
export function toPersonGroups(candidates: CandidateRecord[], running: Set<string> = new Set()): PersonGroup[] {
  // Union-find over rows that share any key.
  const parent = candidates.map((_, i) => i)
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)))
  const owner = new Map<string, number>()
  candidates.forEach((c, i) => {
    const person = `${c.name.firstName ?? ''}|${c.name.lastName}|${c.name.suffix ?? ''}`.toUpperCase()
    const keys = [`name:${c.name.fullName.toUpperCase()}|${c.state}`]
    if (c.name.firstName && c.zip) keys.push(`zip:${person}|${c.zip}`)
    if (c.name.firstName && c.street) keys.push(`street:${person}|${c.street}`)
    for (const key of keys) {
      const j = owner.get(key)
      if (j === undefined) owner.set(key, i)
      else parent[find(i)] = find(j)
    }
  })
  const groups = new Map<number, CandidateRecord[]>()
  candidates.forEach((c, i) => groups.set(find(i), [...groups.get(find(i)) ?? [], c]))

  return [...groups.values()].map((rows) => {
    // Name from the row for the latest election; the fullest name on a tie.
    const best = [...rows].sort((a, b) => (b.electionYear ?? 0) - (a.electionYear ?? 0)
      || b.name.fullName.length - a.name.fullName.length || b.candId.localeCompare(a.candId))[0]!
    const { name } = best
    const base = `${name.nickname ?? name.firstName ?? ''} ${name.lastName}`.trim()
    const slugCandidates = [base, `${base} ${best.state}`]
    if (best.district) slugCandidates.push(`${base} ${best.state} ${best.district}`)
    return {
      candIds: [...new Set(rows.map(r => r.candId))].sort(),
      name,
      state: best.state,
      slugCandidates,
      running: rows.some(r => running.has(r.candId)),
      statutory: rows.some(r => r.fecStatus === 'C')
    }
  }).sort((a, b) => Number(b.running) - Number(a.running) || Number(b.statutory) - Number(a.statutory)
    || a.candIds[0]!.localeCompare(b.candIds[0]!))
}

export interface LoadResult {
  cycle: number
  peopleCreated: number
  peopleUpdated: number
  ids: number
  races: number
  candidacies: number
  removed: number
  staleIncumbents: number
  unconfirmedIncumbents: number
}

/**
 * Creates people for FEC candidate IDs not yet in person_ids and refreshes the
 * names of people known only by FEC IDs. People loaded from other sources keep
 * their names, and every existing slug stays. Returns person IDs by FEC ID.
 *
 * A group with only new IDs joins an existing person known only by FEC IDs when
 * exactly one such person has the same full name and an FEC ID for the same
 * state (a filer who registers again in a later cycle). Members of Congress are
 * never matched by name: a son or namesake can share it.
 */
export async function loadPeople(db: Db, groups: PersonGroup[]): Promise<{ byCandId: Map<string, string>, created: number, updated: number, ids: number }> {
  const known = new Map(
    (await db.query<{ value: string, person_id: string, fec_only: boolean }>(`
      select pi.value, pi.person_id,
        not exists (select 1 from public.person_ids o where o.person_id = pi.person_id and o.scheme <> 'fec_candidate') as fec_only
      from public.person_ids pi where pi.scheme = 'fec_candidate'`)).rows.map(r => [r.value, r])
  )
  const slugs = new SlugAllocator((await db.query<{ slug: string }>('select slug from public.people')).rows.map(r => r.slug))
  const byName = new Map<string, string[]>()
  for (const r of (await db.query<{ key: string, person_id: string }>(`
    select distinct lower(p.full_name) || '|' || lower(substr(pi.value, 3, 2)) as key, p.id as person_id
    from public.people p join public.person_ids pi on pi.person_id = p.id and pi.scheme = 'fec_candidate'
    where not exists (select 1 from public.person_ids o where o.person_id = p.id and o.scheme <> 'fec_candidate')`)).rows) {
    byName.set(r.key, [...byName.get(r.key) ?? [], r.person_id])
  }

  const byCandId = new Map<string, string>()
  const inserts: object[] = []
  const updates = new Map<string, object>()
  const ids: { value: string, person_id: string }[] = []
  for (const g of groups) {
    let found = g.candIds.map(id => known.get(id)).find(Boolean)
    const sameName = byName.get(`${g.name.fullName.toLowerCase()}|${g.state}`)
    if (!found && sameName?.length === 1) found = { value: '', person_id: sameName[0]!, fec_only: true }
    const id = found?.person_id ?? randomUUID()
    const fields = {
      id,
      full_name: g.name.fullName,
      first_name: g.name.firstName,
      last_name: g.name.lastName,
      suffix: g.name.suffix,
      nickname: g.name.nickname
    }
    if (!found) inserts.push({ ...fields, slug: slugs.take(g.slugCandidates) })
    else if (found.fec_only) updates.set(id, fields)
    for (const candId of g.candIds) {
      byCandId.set(candId, known.get(candId)?.person_id ?? id)
      if (!known.has(candId)) ids.push({ value: candId, person_id: id })
    }
  }

  await db.query(`
    insert into public.people (id, slug, full_name, first_name, last_name, suffix, nickname)
    select id, slug, full_name, first_name, last_name, suffix, nickname
    from json_to_recordset($1::json) as x(id uuid, slug text, full_name text, first_name text, last_name text, suffix text, nickname text)`,
  [json(inserts)])

  // Only rows whose name changed, so unchanged people keep their updated_at.
  const { rowCount: updated } = await db.query(`
    update public.people p set full_name = x.full_name, first_name = x.first_name, last_name = x.last_name,
      suffix = x.suffix, nickname = x.nickname
    from json_to_recordset($1::json) as x(id uuid, full_name text, first_name text, last_name text, suffix text, nickname text)
    where p.id = x.id and (p.full_name, p.first_name, p.last_name, p.suffix, p.nickname)
      is distinct from (x.full_name, x.first_name, x.last_name, x.suffix, x.nickname)`,
  [json([...updates.values()])])

  await db.query(`
    insert into public.person_ids (scheme, value, person_id)
    select 'fec_candidate', value, person_id from json_to_recordset($1::json) as x(value text, person_id uuid)
    on conflict (scheme, value) do nothing`,
  [json(ids)])

  return { byCandId, created: inserts.length, updated: updated ?? 0, ids: ids.length }
}

/**
 * Upserts races and candidacies for one cycle, and removes candidacies of FEC
 * candidates in that cycle's federal races that the file no longer lists there.
 *
 * CAND_ICI is reported by the filer and is not updated when a member leaves
 * office, so "incumbent" is checked against the terms from the legislators job,
 * on election day (November 1 of the race year) or today if that is earlier:
 * - held the seat's chamber and state that day: incumbent;
 * - a member who left that chamber during the cycle (died or resigned) and holds
 *   no term that day: the row is stale and gets no candidacy;
 * - anyone else (a former member running again, a filer who is not a member):
 *   open seat when another candidate marks the seat open and no one is a
 *   confirmed incumbent, otherwise challenger.
 */
export async function loadRaces(
  db: Db, cycle: number, races: RaceRecord[], candidacies: CandidacyRecord[], byCandId: Map<string, string>,
  today = new Date().toISOString().slice(0, 10)
): Promise<{ races: number, candidacies: number, removed: number, staleIncumbents: number, unconfirmedIncumbents: number }> {
  const { rows: raceRows } = await db.query<{ id: string, state: string, office_slug: string, year: number }>(`
    insert into public.races (jurisdiction, state, chamber, district, year, election_type, office_slug)
    select 'us', state, chamber, district, year, election_type, office_slug
    from json_to_recordset($1::json) as x(state text, chamber text, district text, year int, election_type text, office_slug text)
    on conflict (jurisdiction, state, office_slug, year) do update set
      chamber = excluded.chamber, district = excluded.district, election_type = excluded.election_type
    returning id, state, office_slug, year`,
  [json(races)])
  const raceIds = new Map(raceRows.map(r => [raceKey(r), r.id]))

  // One row per race and person: a person with several FEC IDs in one race keeps
  // the most specific status (incumbent, open seat, challenger).
  const rows = new Map<string, { race_id: string, person_id: string, party: string | null, status: CandidacyStatus }>()
  const rank = { incumbent: 0, open_seat: 1, challenger: 2 }
  for (const c of candidacies) {
    const race_id = raceIds.get(c.race)
    const person_id = byCandId.get(c.candId)
    if (!race_id || !person_id) continue
    const key = `${race_id}:${person_id}`
    const prev = rows.get(key)
    if (!prev || rank[c.status] < rank[prev.status]) rows.set(key, { race_id, person_id, party: c.party ?? prev?.party ?? null, status: c.status })
  }

  const { rows: checked } = await db.query<{ race_id: string, person_id: string, holds: boolean, left: boolean }>(`
    with x as (
      select x.race_id, x.person_id, r.chamber, r.state, least($3::date, make_date(r.year, 11, 1)) as day
      from json_to_recordset($1::json) as x(race_id uuid, person_id uuid)
      join public.races r on r.id = x.race_id
    )
    select x.race_id, x.person_id,
      exists (
        select 1 from public.terms t
        where t.person_id = x.person_id and t.jurisdiction = 'us' and t.chamber = x.chamber and t.state = x.state
          and t.start_date <= x.day and coalesce(t.end_date, 'infinity') >= x.day) as holds,
      exists (
        select 1 from public.terms t
        where t.person_id = x.person_id and t.jurisdiction = 'us' and t.chamber = x.chamber and t.state = x.state
          and t.end_date > make_date($2::int - 1, 1, 3) and t.end_date < x.day) as left
    from x`,
  [json([...rows.values()].filter(r => r.status === 'incumbent')), cycle, today])
  let staleIncumbents = 0
  let unconfirmedIncumbents = 0
  const unconfirmed: string[] = []
  for (const c of checked) {
    const key = `${c.race_id}:${c.person_id}`
    if (c.holds) continue
    if (c.left) {
      rows.delete(key)
      staleIncumbents++
    } else {
      unconfirmed.push(key)
      unconfirmedIncumbents++
    }
  }
  for (const key of unconfirmed) {
    const row = rows.get(key)!
    const seat = [...rows.values()].filter(r => r.race_id === row.race_id)
    const open = seat.some(r => r.status === 'open_seat')
      && !seat.some(r => r.status === 'incumbent' && !unconfirmed.includes(`${r.race_id}:${r.person_id}`))
    row.status = open ? 'open_seat' : 'challenger'
  }

  await db.query(`
    insert into public.candidacies (race_id, person_id, party, status)
    select race_id, person_id, party, status
    from json_to_recordset($1::json) as x(race_id uuid, person_id uuid, party text, status text)
    on conflict (race_id, person_id) do update set party = excluded.party, status = excluded.status`,
  [json([...rows.values()])])

  const { rowCount: removed } = await db.query(`
    delete from public.candidacies c
    using public.races r
    where r.id = c.race_id and r.jurisdiction = 'us' and r.year in ($2, $3)
      and exists (select 1 from public.person_ids pi where pi.person_id = c.person_id and pi.scheme = 'fec_candidate')
      and (c.race_id, c.person_id) not in (
        select race_id, person_id from json_to_recordset($1::json) as x(race_id uuid, person_id uuid))`,
  [json([...rows.values()]), cycle - 1, cycle])

  return { races: races.length, candidacies: rows.size, removed: removed ?? 0, staleIncumbents, unconfirmedIncumbents }
}

export interface CandidateFile {
  cycle: number
  text: string
}

/**
 * Loads candidate files, oldest cycle first. People are grouped across all the
 * files, so a filer with IDs in several cycles becomes one person.
 */
export async function loadCandidates(db: Db, files: CandidateFile[], today?: string): Promise<LoadResult[]> {
  const parsed = [...files].sort((a, b) => a.cycle - b.cycle).map((f) => {
    const candidates = toCandidates(f.text)
    return { cycle: f.cycle, candidates, ...toRaces(candidates, f.cycle) }
  })
  const running = new Set(parsed.flatMap(p => p.candidacies.map(c => c.candId)))
  const people = await loadPeople(db, toPersonGroups(parsed.flatMap(p => p.candidates), running))
  const results: LoadResult[] = []
  for (const [i, p] of parsed.entries()) {
    const loaded = await loadRaces(db, p.cycle, p.races, p.candidacies, people.byCandId, today)
    results.push({
      cycle: p.cycle,
      // People are loaded once, for all files; counted with the first.
      peopleCreated: i === 0 ? people.created : 0,
      peopleUpdated: i === 0 ? people.updated : 0,
      ids: i === 0 ? people.ids : 0,
      ...loaded
    })
  }
  return results
}

/** Run order: after legislators (people with Bioguide and FEC IDs), before fec-committees. */
export const order = 20

/** Downloads every cycle's candidate master, with no transaction open (see PhasedJob in lib/db.ts). */
export async function prepare(): Promise<{ files: CandidateFile[], asOf: string | null }> {
  const files: CandidateFile[] = []
  let asOf: string | null = null
  for (const cycle of cycles()) {
    const cn = await download(bulkUrl(cycle, 'cn'))
    files.push({ cycle, text: unzipText(cn.body) })
    if (!asOf || cn.asOf > asOf) asOf = cn.asOf
  }
  return { files, asOf }
}

export async function load(db: Db, { files, asOf }: { files: CandidateFile[], asOf: string | null }): Promise<JobResult> {
  let rows = 0
  for (const r of await loadCandidates(db, files)) {
    console.log(`fec-candidates ${r.cycle}: ${r.peopleCreated} people created, ${r.peopleUpdated} renamed, ${r.races} races, `
      + `${r.candidacies} candidacies (${r.staleIncumbents} stale incumbent rows left out, ${r.unconfirmedIncumbents} unconfirmed incumbents), ${r.removed} removed`)
    rows += r.peopleCreated + r.peopleUpdated + r.ids + r.races + r.candidacies + r.removed
  }
  return { rows, asOf }
}
