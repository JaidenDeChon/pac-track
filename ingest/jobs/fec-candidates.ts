import { randomUUID } from 'node:crypto'
import { json, type Db, type JobResult } from '../lib/db.ts'
import { download } from '../lib/fetch.ts'
import { bulkUrl, parsePipe, party, state, unzipText } from '../lib/fec.ts'
import { parseFecName, type PersonName } from '../lib/names.ts'
import { SlugAllocator, slugify } from '../lib/slug.ts'
import { readCycles } from '../lib/fec-cycles.ts'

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

export interface Seat {
  chamber: 'lower' | 'upper'
  state: string
  /** '07' or 'at-large' for a House seat, null for the Senate. */
  district: string | null
}

export const seatOf = (c: Pick<CandidateRecord, 'chamber' | 'state' | 'district'>): Seat =>
  ({ chamber: c.chamber, state: c.state, district: c.district })
export const sameSeat = (a: Seat, b: Seat) => a.chamber === b.chamber && a.state === b.state && a.district === b.district

/** The seat an FEC candidate ID was first registered for: H6AZ07121 is AZ-07, S6OH00304 an Ohio Senate seat. */
export function seatOfId(candId: string): Seat {
  const st = candId.slice(2, 4).toLowerCase()
  if (candId[0] === 'S') return { chamber: 'upper', state: st, district: null }
  const n = /^\d\d$/.test(candId.slice(4, 6)) ? Number(candId.slice(4, 6)) : NaN
  return { chamber: 'lower', state: st, district: Number.isNaN(n) ? null : n === 0 ? 'at-large' : String(n).padStart(2, '0') }
}

export interface RaceRecord {
  state: string
  chamber: 'lower' | 'upper'
  district: string | null
  year: number
  election_type: 'general' | 'special'
  /** 'house-07', 'house-at-large' or 'senate', with '-special' added for a special election. */
  office_slug: string
}

export interface CandidacyRecord {
  candId: string
  /** Key of the race in RaceRecord terms: state/office_slug/year. */
  race: string
  party: string | null
  status: CandidacyStatus
  /** The seat's other filers mark it open (see toRaces); an incumbent row there is not a candidacy. */
  seatMarkedOpen: boolean
}

export const officeSlug = (c: Pick<CandidateRecord, 'chamber' | 'district'>, special = false) =>
  (c.chamber === 'upper' ? 'senate' : `house-${c.district}`) + (special ? '-special' : '')
export const raceKey = (r: { state: string, office_slug: string, year: number }) => `${r.state}/${r.office_slug}/${r.year}`

/** Whether a state's Senate race in an even year is a special election (see senateSpecials). */
export type SenateSpecial = (state: string, year: number) => boolean

/**
 * Races and candidacies for one cycle's file.
 *
 * A candidacy is a row whose CAND_ELECTION_YR is the cycle year (the general
 * election) or the odd year before it (a special election that year). Rows for
 * other years belong to another cycle's file: future Senate terms, prior races.
 *
 * Specials: odd-year rows, and even-year Senate rows in a state with no seat up
 * for its regular election that year (Ohio and Florida in 2026), get a special
 * race with its own office slug ('senate-special'), so a special and a regular
 * election never share a key. The file has one row per candidate ID and no
 * election type, so the candidates in an even-year special for a seat that is
 * also up for its regular election (a House seat, or Oklahoma's Senate seat in
 * 2026) cannot be told apart and stay in the regular race.
 *
 * Anyone can register as a candidate for any seat, so a seat gets a race only
 * when the file shows it is contested that year: a candidate is marked incumbent
 * or open seat, or at least two candidates are statutory candidates (raised or
 * spent over $5,000). This leaves out Senate seats not up that year and
 * districts that do not exist, which only unregistered filers list.
 *
 * Retiring members: CAND_ICI, CAND_STATUS and CAND_ELECTION_YR are the same for
 * a member who runs again and one who retires (I, C, the cycle year), but the
 * FEC marks the other candidates for a retiring member's seat as open seat (O).
 * A seat is marked open when at least two of its statutory candidates are marked
 * O and they outnumber the statutory candidates marked challenger (C); an
 * incumbent row in such a seat is not a candidacy (see loadRaces).
 */
export function toRaces(candidates: CandidateRecord[], cycle: number, senateSpecial: SenateSpecial = () => false): { races: RaceRecord[], candidacies: CandidacyRecord[] } {
  const bySeat = new Map<string, { race: RaceRecord, seat: CandidateRecord[] }>()
  for (const c of candidates) {
    if (!c.validSeat || (c.electionYear !== cycle && c.electionYear !== cycle - 1)) continue
    const year = c.electionYear!
    const special = year % 2 === 1 || (c.chamber === 'upper' && senateSpecial(c.state, year))
    const race: RaceRecord = {
      state: c.state,
      chamber: c.chamber,
      district: c.district,
      year,
      election_type: special ? 'special' : 'general',
      office_slug: officeSlug(c, special)
    }
    const key = raceKey(race)
    const entry = bySeat.get(key) ?? { race, seat: [] }
    entry.seat.push(c)
    bySeat.set(key, entry)
  }

  const races: RaceRecord[] = []
  const candidacies: CandidacyRecord[] = []
  for (const [key, { race, seat }] of [...bySeat].sort(([a], [b]) => a.localeCompare(b))) {
    const marked = seat.some(c => c.ici === 'I' || c.ici === 'O')
    const statutory = seat.filter(c => c.fecStatus === 'C')
    if (!marked && statutory.length < 2) continue
    races.push(race)
    const open = statutory.filter(c => c.ici === 'O').length
    const seatMarkedOpen = open >= 2 && open > statutory.filter(c => c.ici === 'C').length
    // A blank CAND_ICI follows the seat: open seat when another candidate says so
    // and none is the incumbent, otherwise challenger.
    const blank: CandidacyStatus = seat.some(c => c.ici === 'O') && !seat.some(c => c.ici === 'I') ? 'open_seat' : 'challenger'
    for (const c of seat) {
      candidacies.push({
        candId: c.candId,
        race: key,
        party: c.party,
        status: c.ici === 'I' ? 'incumbent' : c.ici === 'O' ? 'open_seat' : c.ici === 'C' ? 'challenger' : blank,
        seatMarkedOpen
      })
    }
  }
  return { races, candidacies }
}

/**
 * Which even-year Senate races are specials, from the terms the legislators job
 * loaded. A full Senate term won in year Y ends on January 3 of a year E with
 * E - 1 = Y (mod 6), so the end dates of a state's terms give the years its two
 * seats are up. A race in a year neither seat is up for its regular election is
 * a special. States whose two seats are not both known count as regular.
 */
export async function senateSpecials(db: Db): Promise<SenateSpecial> {
  const { rows } = await db.query<{ state: string, residues: number[] }>(`
    select state, array_agg(distinct mod(extract(year from end_date)::int - 1, 6)) as residues
    from public.terms
    where jurisdiction = 'us' and chamber = 'upper'
      and extract(month from end_date) = 1 and extract(day from end_date) = 3
      and mod(extract(year from end_date)::int - 1, 2) = 0
    group by state`)
  const up = new Map(rows.map(r => [r.state, new Set(r.residues)]))
  return (st, year) => {
    const residues = up.get(st)
    return !!residues && residues.size >= 2 && !residues.has(year % 6)
  }
}

/** What an FEC-only person's filings say about them, for matching to a member. */
export interface FecIdentity {
  /** FEC candidate IDs of one person, sorted. */
  candIds: string[]
  name: Pick<PersonName, 'firstName' | 'lastName' | 'nickname' | 'suffix'>
  /** Seats the IDs were registered for and seats in the loaded rows. */
  seats: Seat[]
  /** The loaded rows: seat, election year and CAND_ICI. */
  filings: { seat: Seat, year: number, ici: CandidateRecord['ici'] }[]
}

export function identityOf(candIds: string[], name: FecIdentity['name'], rows: CandidateRecord[]): FecIdentity {
  const seats = new Map<string, Seat>()
  for (const seat of [...candIds.map(seatOfId), ...rows.filter(r => r.validSeat).map(seatOf)]) {
    seats.set(`${seat.chamber}/${seat.state}/${seat.district}`, seat)
  }
  return {
    candIds,
    name,
    seats: [...seats.values()],
    filings: rows.filter(r => r.validSeat && r.electionYear).map(r => ({ seat: seatOf(r), year: r.electionYear!, ici: r.ici }))
  }
}

export interface PersonGroup extends FecIdentity {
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
      ...identityOf([...new Set(rows.map(r => r.candId))].sort(), name, rows),
      name,
      state: best.state,
      slugCandidates,
      running: rows.some(r => running.has(r.candId)),
      statutory: rows.some(r => r.fecStatus === 'C')
    }
  }).sort((a, b) => Number(b.running) - Number(a.running) || Number(b.statutory) - Number(a.statutory)
    || a.candIds[0]!.localeCompare(b.candIds[0]!))
}

/** A member of Congress (a person with a Bioguide ID), for matching to FEC filers. */
export interface MemberIdentity {
  personId: string
  slug: string
  bioguide: string
  name: Pick<PersonName, 'firstName' | 'lastName' | 'nickname' | 'suffix'>
  /** Terms in Congress, with ISO start and end dates. */
  terms: (Seat & { start: string, end: string })[]
  /** Suffixes on the member's own FEC rows in the loaded files (null where a row has none). */
  fecSuffixes: (string | null)[]
}

/**
 * FEC candidate IDs that congress-legislators does not list for a member, where
 * the rule in sameMember cannot decide and the filings show the same person.
 * Checked by hand; each entry names its evidence.
 */
export const SAME_AS_MEMBER: Record<string, string> = {
  // Corrine Brown (FL-03, FL-05 until 2017): 2022 run for FL-10.
  H2FL10358: 'B000911',
  // Jack Kingston (GA-01 until 2015): 2014 Senate run, filed from his House office as "KINGSTON, JOHN H SR REP".
  S4GA11210: 'K000220',
  // Mike Rogers (MI-08 until 2015): 2024 and 2026 Senate runs.
  S4MI00595: 'R000572',
  // Paul Broun (GA-10 until 2015): 2016 GA-09 and 2022 GA-10 runs; congress-legislators adds a suffix his filings never use.
  H6GA09243: 'B001262',
  // Tom Malinowski (NJ-07 until 2023): 2026 NJ-11 run.
  H6NJ11245: 'M001203',
  // Scott Brown (Senate, MA, until 2013): 2014 and 2026 Senate runs in New Hampshire; the same treasurer
  // (Bradley T. Crate) as his Massachusetts Senate committee.
  S4NH00120: 'B001268',
  S6NH00166: 'B001268',
  // Chris Collins (NY-27 until 2019): 2026 FL-19 run; Collins for Congress, treasurer Mary Sue Collins.
  H6FL19228: 'C001092',
  // Madison Cawthorn (NC-11 until 2023): 2026 FL-19 run, Madison Cawthorn for Congress.
  H6FL19178: 'C001104',
  // Kendrick Meek (FL-17 until 2011): 2026 FL-24 run from Miami, Kendrick Meek for Congress.
  H6FL24111: 'M001148'
}

/**
 * Entries of SAME_AS_MEMBER joined on limited evidence. The link is kept, and
 * the note is recorded as a doubt on it (link_doubts) for the person's page.
 */
export const THIN_EVIDENCE: Record<string, string> = {
  H6FL24111: 'This FEC filing is linked to this member on the name, the committee name and a Miami mailing address only.'
}

const MAJOR_PARTY: Record<string, string> = { DEM: 'Democratic', REP: 'Republican' }

export interface LinkDoubt {
  value: string
  personId: string
  reason: 'party_differs' | 'listed_on_thin_evidence'
  note: string
}

/** The reader-facing note for an FEC filing whose major party differs from the person's other records. */
export function partyDoubtNote(candId: string, party: string, others: string): string {
  return `FEC filing ${candId} lists the ${MAJOR_PARTY[party]} Party, while this person's other records list the `
    + `${MAJOR_PARTY[others]} Party. It may belong to someone else with the same name.`
}

/**
 * Records doubts about the FEC IDs in the loaded files and their links to
 * people, without changing the links: an ID whose filing lists the other major
 * party than the person's latest term in Congress (or, for a person who has
 * not served, their most recent filing), and IDs joined from SAME_AS_MEMBER on
 * thin evidence. Doubts for loaded IDs that no longer apply are removed.
 * Returns rows written.
 */
export async function recordDoubts(db: Db, candidates: CandidateRecord[], asOf: string): Promise<number> {
  const rows = candidates.map(c => ({ value: c.candId, party: c.party, year: c.electionYear }))
  const { rows: differs } = await db.query<{ value: string, person_id: string, party: string, others: string }>(`
    with filed as (
      select distinct x.value, x.party, x.year from json_to_recordset($1::json) as x(value text, party text, year int)
    ), linked as (
      select f.*, i.person_id from filed f
      join public.person_ids i on i.scheme = 'fec_candidate' and i.value = f.value
      where f.party in ('DEM', 'REP')
    ), served as (
      select distinct on (t.person_id) t.person_id, t.party from public.terms t
      where t.jurisdiction = 'us' and t.party in ('DEM', 'REP')
      order by t.person_id, t.start_date desc
    ), reference as (
      select p.person_id, coalesce(s.party, (
        select l.party from linked l where l.person_id = p.person_id
        order by l.year desc nulls last, l.value desc limit 1)) as party
      from (select distinct person_id from linked) p left join served s using (person_id)
    )
    select distinct l.value, l.person_id, l.party, r.party as others
    from linked l join reference r using (person_id)
    where l.party <> r.party`,
  [json(rows)])
  const doubts: LinkDoubt[] = differs.map(d => ({
    value: d.value, personId: d.person_id, reason: 'party_differs', note: partyDoubtNote(d.value, d.party, d.others)
  }))
  const { rows: thin } = await db.query<{ value: string, person_id: string }>(`
    select value, person_id from public.person_ids where scheme = 'fec_candidate' and value = any($1::text[])`,
  [Object.keys(THIN_EVIDENCE)])
  for (const t of thin) doubts.push({ value: t.value, personId: t.person_id, reason: 'listed_on_thin_evidence', note: THIN_EVIDENCE[t.value]! })

  const { rowCount: written } = await db.query(`
    insert into public.link_doubts (scheme, value, person_id, reason, note, source, as_of)
    select 'fec_candidate', x.value, x."personId", x.reason, x.note, 'fec-candidates', $2::date
    from json_to_recordset($1::json) as x(value text, "personId" uuid, reason text, note text)
    on conflict (scheme, value, reason) do update set
      person_id = excluded.person_id, note = excluded.note, as_of = excluded.as_of
    where (public.link_doubts.person_id, public.link_doubts.note) is distinct from (excluded.person_id, excluded.note)`,
  [json(doubts), asOf])
  const { rowCount: cleared } = await db.query(`
    delete from public.link_doubts d
    where d.scheme = 'fec_candidate' and d.source = 'fec-candidates'
      and (d.value = any($1::text[]) or d.reason = 'listed_on_thin_evidence')
      and not exists (select 1 from json_to_recordset($2::json) as x(value text, reason text) where x.value = d.value and x.reason = d.reason)`,
  [[...new Set(rows.map(r => r.value))], json(doubts)])
  return (written ?? 0) + (cleared ?? 0)
}

const plain = (s: string | null | undefined) => slugify(s ?? '').replace(/-/g, '')

/**
 * Whether an FEC-only filer is a member of Congress whose FEC IDs
 * congress-legislators does not list (a former member running again, often for
 * another office). All of these must hold:
 * - same last name, and the first name or nickname of one is the first name or
 *   nickname of the other (accents, case and punctuation ignored);
 * - suffixes do not conflict: both blank or equal, or only the filer has one.
 *   A member's suffix missing from the filing (a namesake son, such as John
 *   Conyers in MI-13 in 2022) matches only when the member's own FEC filings
 *   leave it out too;
 * - office history: a Senate filing in a state the member served, or a House
 *   filing for a district the member held;
 * - no filing marks the filer as a challenger or open-seat candidate for a seat
 *   the member held on that election's day (a namesake running against them).
 */
export function sameMember(p: FecIdentity, m: MemberIdentity): boolean {
  const last = plain(p.name.lastName)
  if (!last || last !== plain(m.name.lastName)) return false
  const given = (n: FecIdentity['name']) => [n.firstName, n.nickname].map(plain).filter(Boolean)
  const theirs = new Set(given(m.name))
  if (!given(p.name).some(g => theirs.has(g))) return false
  const suffix = plain(p.name.suffix)
  const memberSuffix = plain(m.name.suffix)
  if (suffix !== memberSuffix) {
    if (suffix && memberSuffix) return false
    if (memberSuffix && !m.fecSuffixes.some(s => !s)) return false
  }
  const served = p.seats.some(s => m.terms.some(t => t.state === s.state
    && (s.chamber === 'upper' || (t.chamber === 'lower' && t.district === s.district))))
  if (!served) return false
  return !p.filings.some(f => f.ici !== 'I' && m.terms.some(t => sameSeat(t, f.seat)
    && t.start <= `${f.year}-11-01` && t.end >= `${f.year}-11-01`))
}

/** The one member an FEC-only filer is (SAME_AS_MEMBER first, then sameMember), or null. */
export function matchMember(p: FecIdentity, members: MemberIdentity[]): MemberIdentity | null {
  const listed = p.candIds.map(id => SAME_AS_MEMBER[id]).find(Boolean)
  if (listed) return members.find(m => m.bioguide === listed) ?? null
  const found = members.filter(m => sameMember(p, m))
  return found.length === 1 ? found[0]! : null
}

interface NameRow {
  first_name: string | null
  last_name: string
  nickname: string | null
  suffix: string | null
}

interface MemberRow extends NameRow {
  id: string
  slug: string
  bioguide: string
  terms: MemberIdentity['terms']
  fec_ids: string[]
}

/** Members of Congress with their terms, and the suffixes on their own FEC rows in the loaded files. */
export async function loadMembers(db: Db, rowsById: Map<string, CandidateRecord[]> = new Map()): Promise<MemberIdentity[]> {
  const { rows } = await db.query<MemberRow>(`
    select p.id, p.slug, b.value as bioguide, p.first_name, p.last_name, p.nickname, p.suffix,
      coalesce((
        select json_agg(json_build_object('chamber', t.chamber, 'state', t.state, 'district', t.district,
          'start', t.start_date::text, 'end', coalesce(t.end_date::text, '9999-12-31')))
        from public.terms t where t.person_id = p.id and t.jurisdiction = 'us'), '[]') as terms,
      array(select f.value from public.person_ids f where f.person_id = p.id and f.scheme = 'fec_candidate') as fec_ids
    from public.people p join public.person_ids b on b.person_id = p.id and b.scheme = 'bioguide'`)
  return rows.map(r => ({
    personId: r.id,
    slug: r.slug,
    bioguide: r.bioguide,
    name: { firstName: r.first_name, lastName: r.last_name, nickname: r.nickname, suffix: r.suffix },
    terms: r.terms,
    fecSuffixes: r.fec_ids.flatMap(id => rowsById.get(id) ?? []).map(c => c.name.suffix)
  }))
}

interface PeopleReference {
  /** Quoted table and column names. */
  table: string
  column: string
  /** For each unique index on the column: its other columns. */
  unique: string[][]
}

/** Every single-column foreign key to people, read from the catalog so new tables are included. */
async function peopleReferences(db: Db): Promise<PeopleReference[]> {
  const { rows } = await db.query<PeopleReference>(`
    select c.conrelid::regclass::text as "table", quote_ident(a.attname) as "column",
      coalesce((
        select json_agg(u.others) from (
          select coalesce(array_agg(quote_ident(k.attname) order by k.ord) filter (where k.attnum <> a.attnum), '{}') as others
          from pg_index i
          cross join lateral (
            select x.attnum, x.ord, att.attname
            from unnest(i.indkey::int2[]) with ordinality as x(attnum, ord)
            join pg_attribute att on att.attrelid = i.indrelid and att.attnum = x.attnum) k
          where i.indrelid = c.conrelid and i.indisunique
            and a.attnum = any(i.indkey::int2[]) and not 0 = any(i.indkey::int2[])
          group by i.indexrelid) u), '[]') as "unique"
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.confrelid = 'public.people'::regclass and cardinality(c.conkey) = 1
    order by 1, 2`)
  return rows
}

/**
 * Moves every reference to one person onto another, then deletes the first.
 * A row that would repeat one of the other person's rows under a unique key
 * (two candidacies in one race, totals for one cycle) is dropped; the money
 * jobs rebuild their totals for the loaded cycles after this job.
 */
export async function mergePerson(db: Db, from: string, to: string, refs?: PeopleReference[]): Promise<void> {
  for (const { table, column, unique } of refs ?? await peopleReferences(db)) {
    for (const others of unique) {
      await db.query(`
        delete from ${table} a where a.${column} = $1
          and exists (select 1 from ${table} b where b.${column} = $2${others.map(k => ` and b.${k} = a.${k}`).join('')})`,
      [from, to])
    }
    await db.query(`update ${table} set ${column} = $2 where ${column} = $1`, [from, to])
  }
  await db.query('delete from public.people where id = $1', [from])
}

/**
 * Merges people created from FEC filings into the member of Congress they are
 * (matchMember), for duplicates made before the rule existed or before the
 * legislators data had the member. Idempotent. Returns "from -> to" slugs.
 */
export async function mergeDuplicates(db: Db, members: MemberIdentity[], rowsById: Map<string, CandidateRecord[]> = new Map()): Promise<string[]> {
  const { rows } = await db.query<NameRow & { id: string, slug: string, cand_ids: string[] }>(`
    select p.id, p.slug, p.first_name, p.last_name, p.nickname, p.suffix, array_agg(i.value order by i.value) as cand_ids
    from public.people p join public.person_ids i on i.person_id = p.id and i.scheme = 'fec_candidate'
    where not exists (select 1 from public.person_ids o where o.person_id = p.id and o.scheme <> 'fec_candidate')
    group by p.id
    order by p.slug`)
  const merged: string[] = []
  let refs: PeopleReference[] | undefined
  for (const r of rows) {
    const name = { firstName: r.first_name, lastName: r.last_name, nickname: r.nickname, suffix: r.suffix }
    const member = matchMember(identityOf(r.cand_ids, name, r.cand_ids.flatMap(id => rowsById.get(id) ?? [])), members)
    if (!member) continue
    refs ??= await peopleReferences(db)
    await mergePerson(db, r.id, member.personId, refs)
    merged.push(`${r.slug} -> ${member.slug}`)
  }
  return merged
}

export interface LoadResult {
  cycle: number
  peopleCreated: number
  peopleUpdated: number
  ids: number
  /** Existing FEC-only people merged into a member ("from -> to" slugs). */
  merged: string[]
  /** Groups of new IDs joined to a member instead of creating a person. */
  joinedMembers: number
  /** Link doubts written or cleared (see recordDoubts). */
  doubts: number
  races: number
  candidacies: number
  removed: number
  staleIncumbents: number
  unconfirmedIncumbents: number
  retiring: number
  specialWinners: number
  emptyRaces: number
}

export interface PeopleResult {
  byCandId: Map<string, string>
  created: number
  updated: number
  ids: number
  joinedMembers: number
}

/**
 * Creates people for FEC candidate IDs not yet in person_ids and refreshes the
 * names of people known only by FEC IDs. People loaded from other sources keep
 * their names, and every existing slug stays. Returns person IDs by FEC ID.
 *
 * A group with only new IDs joins the member of Congress it is (matchMember: a
 * former member running again under an ID congress-legislators does not list),
 * or else an existing person known only by FEC IDs when exactly one such person
 * has the same full name and an FEC ID for the same state (a filer who registers
 * again in a later cycle).
 */
export async function loadPeople(db: Db, groups: PersonGroup[], members: MemberIdentity[] = []): Promise<PeopleResult> {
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
  let joinedMembers = 0
  for (const g of groups) {
    let found = g.candIds.map(id => known.get(id)).find(Boolean)
    const member = found ? null : matchMember(g, members)
    if (member) {
      found = { value: '', person_id: member.personId, fec_only: false }
      joinedMembers++
    }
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

  return { byCandId, created: inserts.length, updated: updated ?? 0, ids: ids.length, joinedMembers }
}

/**
 * Upserts races and candidacies for one cycle, and removes candidacies of FEC
 * candidates in that cycle's federal races that the file no longer lists there.
 *
 * CAND_ICI is reported by the filer and is not updated when a member leaves
 * office, so "incumbent" is checked against the terms from the legislators job,
 * on election day (November 1 of the race year) or today if that is earlier:
 * - held the seat's chamber and state that day: incumbent, unless the seat is
 *   marked open (toRaces: the member is retiring or seeking another office)
 *   and the member did not take the seat during the cycle (a special-election
 *   winner or appointee, whose seat other filers marked open while it was
 *   vacant); a retiring member gets no candidacy;
 * - a member who left that chamber during the cycle (died or resigned) and holds
 *   no term that day: the row is stale and gets no candidacy;
 * - anyone else (a former member running again, a filer who is not a member):
 *   open seat when another candidate marks the seat open and no one is a
 *   confirmed incumbent, otherwise challenger.
 *
 * Special elections: the file keeps one row per candidate ID, with the latest
 * election year, so a special-election candidate who files for the next regular
 * election drops out of the special's rows. Their candidacy in the special stays
 * (it is not removed while they have a candidacy for the same seat in a later
 * year), and a member whose House term began during a Congress (a House seat
 * is filled mid-term only by a special election) is added to that seat's
 * special race of the term's start year or the year before, with result won.
 * Races of the cycle left with no candidacies are deleted.
 */
export async function loadRaces(
  db: Db, cycle: number, races: RaceRecord[], candidacies: CandidacyRecord[], byCandId: Map<string, string>,
  today = new Date().toISOString().slice(0, 10)
): Promise<Omit<LoadResult, 'cycle' | 'peopleCreated' | 'peopleUpdated' | 'ids' | 'merged' | 'joinedMembers' | 'doubts'>> {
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
  interface Row { race_id: string, person_id: string, party: string | null, status: CandidacyStatus, seatMarkedOpen: boolean }
  const rows = new Map<string, Row>()
  const rank = { incumbent: 0, open_seat: 1, challenger: 2 }
  for (const c of candidacies) {
    const race_id = raceIds.get(c.race)
    const person_id = byCandId.get(c.candId)
    if (!race_id || !person_id) continue
    const key = `${race_id}:${person_id}`
    const prev = rows.get(key)
    if (!prev || rank[c.status] < rank[prev.status]) {
      rows.set(key, { race_id, person_id, party: c.party ?? prev?.party ?? null, status: c.status, seatMarkedOpen: c.seatMarkedOpen })
    }
  }

  const { rows: checked } = await db.query<{ race_id: string, person_id: string, holds: boolean, took_seat: boolean, left: boolean }>(`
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
          and t.start_date > make_date($2::int - 1, 1, 10) and t.start_date <= x.day
          and coalesce(t.end_date, 'infinity') >= x.day) as took_seat,
      exists (
        select 1 from public.terms t
        where t.person_id = x.person_id and t.jurisdiction = 'us' and t.chamber = x.chamber and t.state = x.state
          and t.end_date > make_date($2::int - 1, 1, 3) and t.end_date < x.day) as left
    from x`,
  [json([...rows.values()].filter(r => r.status === 'incumbent')), cycle, today])
  let staleIncumbents = 0
  let unconfirmedIncumbents = 0
  let retiring = 0
  const unconfirmed: string[] = []
  for (const c of checked) {
    const key = `${c.race_id}:${c.person_id}`
    if (c.holds) {
      if (rows.get(key)!.seatMarkedOpen && !c.took_seat) {
        rows.delete(key)
        retiring++
      }
    } else if (c.left) {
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

  // Members who took a House seat during a Congress won its special election.
  const { rows: winners } = await db.query<{ race_id: string, person_id: string, party: string | null }>(`
    select distinct on (t.id) r.id as race_id, t.person_id, t.party
    from public.terms t
    join public.races r on r.jurisdiction = 'us' and r.election_type = 'special' and r.chamber = 'lower'
      and r.state = t.state and r.district = t.district
      and r.year in (extract(year from t.start_date)::int, extract(year from t.start_date)::int - 1)
    where t.jurisdiction = 'us' and t.chamber = 'lower' and r.year in ($1::int - 1, $1::int)
      and not (extract(month from t.start_date) = 1 and extract(day from t.start_date) <= 7
        and mod(extract(year from t.start_date)::int, 2) = 1)
    order by t.id, r.year desc`,
  [cycle])
  for (const w of winners) {
    const key = `${w.race_id}:${w.person_id}`
    if (!rows.has(key)) rows.set(key, { ...w, status: 'open_seat', seatMarkedOpen: false })
  }

  await db.query(`
    insert into public.candidacies (race_id, person_id, party, status)
    select race_id, person_id, party, status
    from json_to_recordset($1::json) as x(race_id uuid, person_id uuid, party text, status text)
    on conflict (race_id, person_id) do update set party = excluded.party, status = excluded.status`,
  [json([...rows.values()])])

  await db.query(`
    update public.candidacies c set result = 'won'
    from json_to_recordset($1::json) as x(race_id uuid, person_id uuid)
    where c.race_id = x.race_id and c.person_id = x.person_id and c.result is distinct from 'won'`,
  [json(winners)])

  // A special-election candidate who now files for the same seat's next election
  // keeps the special candidacy.
  const { rowCount: removed } = await db.query(`
    with kept as (select race_id, person_id from json_to_recordset($1::json) as x(race_id uuid, person_id uuid))
    delete from public.candidacies c
    using public.races r
    where r.id = c.race_id and r.jurisdiction = 'us' and r.year in ($2, $3)
      and exists (select 1 from public.person_ids pi where pi.person_id = c.person_id and pi.scheme = 'fec_candidate')
      and (c.race_id, c.person_id) not in (select race_id, person_id from kept)
      and not (r.election_type = 'special' and exists (
        select 1 from kept k join public.races later on later.id = k.race_id
        where k.person_id = c.person_id and later.jurisdiction = 'us' and later.chamber = r.chamber
          and later.state = r.state and later.district is not distinct from r.district and later.year > r.year))`,
  [json([...rows.values()]), cycle - 1, cycle])

  const { rowCount: emptyRaces } = await db.query(`
    delete from public.races r
    where r.jurisdiction = 'us' and r.year in ($1::int - 1, $1::int)
      and not exists (select 1 from public.candidacies c where c.race_id = r.id)
      and not exists (select 1 from public.outside_spending o where o.race_id = r.id)`,
  [cycle])

  return {
    races: races.length,
    candidacies: rows.size,
    removed: removed ?? 0,
    staleIncumbents,
    unconfirmedIncumbents,
    retiring,
    specialWinners: winners.length,
    emptyRaces: emptyRaces ?? 0
  }
}

export interface CandidateFile {
  cycle: number
  text: string
}

/**
 * Loads candidate files, oldest cycle first. People are grouped across all the
 * files, so a filer with IDs in several cycles becomes one person. FEC-only
 * people who are members of Congress are merged into the member first.
 */
export async function loadCandidates(db: Db, files: CandidateFile[], today?: string, asOf?: string | null): Promise<LoadResult[]> {
  const senateSpecial = await senateSpecials(db)
  const parsed = [...files].sort((a, b) => a.cycle - b.cycle).map((f) => {
    const candidates = toCandidates(f.text)
    return { cycle: f.cycle, candidates, ...toRaces(candidates, f.cycle, senateSpecial) }
  })
  const all = parsed.flatMap(p => p.candidates)
  const rowsById = new Map<string, CandidateRecord[]>()
  for (const c of all) rowsById.set(c.candId, [...rowsById.get(c.candId) ?? [], c])
  const members = await loadMembers(db, rowsById)
  const merged = await mergeDuplicates(db, members, rowsById)

  const running = new Set(parsed.flatMap(p => p.candidacies.map(c => c.candId)))
  const people = await loadPeople(db, toPersonGroups(all, running), members)
  const doubts = await recordDoubts(db, all, asOf ?? today ?? new Date().toISOString().slice(0, 10))
  const results: LoadResult[] = []
  for (const [i, p] of parsed.entries()) {
    const loaded = await loadRaces(db, p.cycle, p.races, p.candidacies, people.byCandId, today)
    // People are loaded once, for all files; counted with the first.
    const first = i === 0
    results.push({
      cycle: p.cycle,
      peopleCreated: first ? people.created : 0,
      peopleUpdated: first ? people.updated : 0,
      ids: first ? people.ids : 0,
      merged: first ? merged : [],
      joinedMembers: first ? people.joinedMembers : 0,
      doubts: first ? doubts : 0,
      ...loaded
    })
  }
  return results
}

/** Run order: after legislators (people with Bioguide and FEC IDs), before fec-committees. */
export const order = 20

/** Downloads every cycle's candidate master, with no transaction open (see PhasedJob in lib/db.ts). */
export async function prepare(db: Db): Promise<{ files: CandidateFile[], asOf: string | null }> {
  let asOf: string | null = null
  const files = await readCycles(db, {
    source: 'fec-candidates',
    stored: `select from public.races where jurisdiction = 'us' and year = $1`,
    read: async (cycle) => {
      const cn = await download(bulkUrl(cycle, 'cn'))
      if (!asOf || cn.asOf > asOf) asOf = cn.asOf
      return { cycle, text: unzipText(cn.body) }
    }
  })
  return { files, asOf }
}

export async function load(db: Db, { files, asOf }: { files: CandidateFile[], asOf: string | null }): Promise<JobResult> {
  let rows = 0
  for (const r of await loadCandidates(db, files, undefined, asOf)) {
    if (r.merged.length) console.log(`fec-candidates: merged into members: ${r.merged.join(', ')}`)
    console.log(`fec-candidates ${r.cycle}: ${r.peopleCreated} people created, ${r.peopleUpdated} renamed, `
      + `${r.merged.length} merged into members, ${r.joinedMembers} new ID groups joined to members, ${r.doubts} link doubts written or cleared, ${r.races} races, `
      + `${r.candidacies} candidacies (${r.staleIncumbents} stale incumbent rows left out, ${r.unconfirmedIncumbents} unconfirmed incumbents, `
      + `${r.retiring} retiring members left out, ${r.specialWinners} special-election winners), ${r.removed} removed, ${r.emptyRaces} empty races deleted`)
    rows += r.peopleCreated + r.peopleUpdated + r.ids + r.merged.length + r.doubts + r.races + r.candidacies + r.removed + r.emptyRaces
  }
  return { rows, asOf }
}
