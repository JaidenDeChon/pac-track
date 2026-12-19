import { randomUUID } from 'node:crypto'
import { parse } from 'yaml'
import { json, type Db, type JobResult } from '../lib/db.ts'
import { download } from '../lib/fetch.ts'
import { SlugAllocator } from '../lib/slug.ts'

// Members of Congress and their IDs across sources, from unitedstates/congress-legislators.
const BASE = 'https://raw.githubusercontent.com/unitedstates/congress-legislators/main'
// Keep people who served on or after this date: FEC bulk data starts with the 2004 cycle.
const SINCE = '2003-01-03'

interface Legislator {
  id: {
    bioguide: string
    fec?: string[]
    govtrack?: number
    lis?: string
    icpsr?: number
    wikidata?: string
    votesmart?: number
    ballotpedia?: string
  }
  name: { first: string, middle?: string, last: string, suffix?: string, nickname?: string, official_full?: string }
  terms: { type: 'rep' | 'sen', start: string, end: string, state: string, district?: number, party?: string, caucus?: string, url?: string }[]
}

export interface TermRecord {
  chamber: 'lower' | 'upper'
  state: string
  district: string | null
  party: string | null
  /** Party caucused with, when it differs from `party`. */
  caucus: string | null
  start: string
  end: string
  /** The office's own website for this term, when the source lists one. */
  website: string | null
}

export interface PersonRecord {
  bioguide: string
  fullName: string
  firstName: string
  lastName: string
  suffix: string | null
  nickname: string | null
  ids: { scheme: string, value: string }[]
  terms: TermRecord[]
  /** Plainest first: name, name + state, name + state + district. */
  slugCandidates: string[]
}

const PARTIES: Record<string, string> = {
  'Democrat': 'DEM',
  'Republican': 'REP',
  'Independent': 'IND',
  'Libertarian': 'LIB',
  'Democratic-Farmer-Labor': 'DFL',
  'Popular Democrat': 'PPD',
  'New Progressive': 'NPP'
}

const partyCode = (name?: string) => (name ? PARTIES[name] ?? 'OTH' : null)

function district(term: Legislator['terms'][number]): string | null {
  if (term.type !== 'rep' || term.district === undefined || term.district < 0) return null
  return term.district === 0 ? 'at-large' : String(term.district).padStart(2, '0')
}

export function toPerson(l: Legislator): PersonRecord {
  const { id, name } = l
  const terms: TermRecord[] = l.terms.map(t => ({
    chamber: t.type === 'sen' ? 'upper' : 'lower',
    state: t.state.toLowerCase(),
    district: district(t),
    party: partyCode(t.party),
    caucus: partyCode(t.caucus),
    start: t.start,
    end: t.end,
    website: t.url && /^https?:\/\//.test(t.url) ? t.url : null
  }))
  const ids: PersonRecord['ids'] = [{ scheme: 'bioguide', value: id.bioguide }]
  for (const fec of id.fec ?? []) ids.push({ scheme: 'fec_candidate', value: fec })
  if (id.govtrack) ids.push({ scheme: 'govtrack', value: String(id.govtrack) })
  if (id.lis) ids.push({ scheme: 'lis', value: id.lis })
  if (id.icpsr) ids.push({ scheme: 'icpsr', value: String(id.icpsr) })
  if (id.wikidata) ids.push({ scheme: 'wikidata', value: id.wikidata })
  if (id.votesmart) ids.push({ scheme: 'votesmart', value: String(id.votesmart) })
  if (id.ballotpedia) ids.push({ scheme: 'ballotpedia', value: id.ballotpedia })

  const latest = terms[terms.length - 1]!
  const base = `${name.nickname ?? name.first} ${name.last}`
  const slugCandidates = [base, `${base} ${latest.state}`]
  if (latest.district) slugCandidates.push(`${base} ${latest.state} ${latest.district}`)

  return {
    bioguide: id.bioguide,
    fullName: name.official_full ?? [name.first, name.middle, name.last].filter(Boolean).join(' ') + (name.suffix ? `, ${name.suffix}` : ''),
    firstName: name.first,
    lastName: name.last,
    suffix: name.suffix ?? null,
    nickname: name.nickname ?? null,
    ids,
    terms,
    slugCandidates
  }
}

/** People with a term ending on or after `since`, current members first. */
export function toPeople(current: Legislator[], historical: Legislator[], since = SINCE): PersonRecord[] {
  return [...current, ...historical]
    .filter(l => l.terms.some(t => t.end >= since))
    .map(toPerson)
}

/** Upserts people, their IDs and terms. Existing people keep their slugs. */
export async function loadPeople(db: Db, records: PersonRecord[]): Promise<number> {
  const existing = new Map(
    (await db.query<{ bioguide: string, id: string, slug: string }>(`
      select pi.value as bioguide, p.id, p.slug
      from public.person_ids pi join public.people p on p.id = pi.person_id
      where pi.scheme = 'bioguide'`)).rows.map(r => [r.bioguide, r])
  )
  // People first created from FEC filings (candidates who later won a seat),
  // keyed by FEC candidate ID. Only people without a Bioguide ID qualify.
  const byFecId = new Map(
    (await db.query<{ fec_id: string, id: string, slug: string }>(`
      select pi.value as fec_id, p.id, p.slug
      from public.person_ids pi join public.people p on p.id = pi.person_id
      where pi.scheme = 'fec_candidate'
        and not exists (select 1 from public.person_ids b where b.person_id = p.id and b.scheme = 'bioguide')`))
      .rows.map(r => [r.fec_id, r])
  )
  const slugs = new SlugAllocator((await db.query<{ slug: string }>('select slug from public.people')).rows.map(r => r.slug))
  const claimed = new Set<string>()

  const people = records.map((r) => {
    let found: { id: string, slug: string } | undefined = existing.get(r.bioguide)
    if (!found) {
      const matches = new Set(r.ids.filter(i => i.scheme === 'fec_candidate').map(i => byFecId.get(i.value)).filter(m => m !== undefined))
      // Reuse the FEC-only person when exactly one matches and no other member claimed it.
      const [only] = matches
      if (matches.size === 1 && only && !claimed.has(only.id)) found = only
    }
    if (found) claimed.add(found.id)
    return {
      id: found?.id ?? randomUUID(),
      slug: found?.slug ?? slugs.take(r.slugCandidates),
      full_name: r.fullName,
      first_name: r.firstName,
      last_name: r.lastName,
      suffix: r.suffix,
      nickname: r.nickname,
      record: r
    }
  })

  await db.query(`
    insert into public.people (id, slug, full_name, first_name, last_name, suffix, nickname)
    select id, slug, full_name, first_name, last_name, suffix, nickname
    from json_to_recordset($1::json) as x(id uuid, slug text, full_name text, first_name text, last_name text, suffix text, nickname text)
    on conflict (id) do update set
      full_name = excluded.full_name, first_name = excluded.first_name, last_name = excluded.last_name,
      suffix = excluded.suffix, nickname = excluded.nickname`,
  [json(people.map(({ record, ...p }) => p))])

  const ids = new Map<string, { scheme: string, value: string, person_id: string }>()
  const terms = new Map<string, TermRecord & { person_id: string }>()
  for (const p of people) {
    for (const i of p.record.ids) {
      const key = `${i.scheme}:${i.value}`
      if (!ids.has(key)) ids.set(key, { ...i, person_id: p.id })
    }
    for (const t of p.record.terms) terms.set(`${p.id}:${t.chamber}:${t.start}`, { ...t, person_id: p.id })
  }

  await db.query(`
    insert into public.person_ids (scheme, value, person_id)
    select scheme, value, person_id from json_to_recordset($1::json) as x(scheme text, value text, person_id uuid)
    on conflict (scheme, value) do update set person_id = excluded.person_id`,
  [json([...ids.values()])])

  await db.query(`
    insert into public.terms (person_id, jurisdiction, chamber, state, district, party, caucus, start_date, end_date, website)
    select person_id, 'us', chamber, state, district, party, caucus, start::date, "end"::date, website
    from json_to_recordset($1::json) as x(person_id uuid, chamber text, state text, district text, party text, caucus text,
      start text, "end" text, website text)
    on conflict (person_id, jurisdiction, chamber, start_date) do update set
      state = excluded.state, district = excluded.district, party = excluded.party, caucus = excluded.caucus,
      end_date = excluded.end_date, website = excluded.website`,
  [json([...terms.values()])])

  return people.length
}

/** Run order: see ingest/run.ts. */
export const order = 10

/** Downloads and parses, with no transaction open (see PhasedJob in lib/db.ts). */
export async function prepare() {
  const [current, historical] = await Promise.all([
    download(`${BASE}/legislators-current.yaml`),
    download(`${BASE}/legislators-historical.yaml`)
  ])
  const records = toPeople(
    parse(current.body.toString('utf8')) as Legislator[],
    parse(historical.body.toString('utf8')) as Legislator[]
  )
  return { records, asOf: current.asOf }
}

export async function load(db: Db, { records, asOf }: Awaited<ReturnType<typeof prepare>>): Promise<JobResult> {
  return { rows: await loadPeople(db, records), asOf }
}
