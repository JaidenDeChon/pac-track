// Donor entity resolution (docs/PLAN.md, Path to launch step 6). Runs after
// the contribution jobs have written donors and recipient_donor_totals, and
// matches individual donor records that are the same person under different
// exact keys. The rules are in lib/donor-match.ts; the tables, the canonical
// map and the report flow are in supabase/migrations/20261220010000_donor_matches.sql.
//
// prepare (no transaction open): read every individual donor with a state,
// its alias employers and cities and the people it gave to, and score the
// candidate pairs. load (one transaction): read the stored matches, decide
// each pair's status (admin decisions are kept), write what changed, and
// rebuild donor_canonical once.
//
// No money row is changed: pages read recipient_donor_entity_totals, which
// combines merged records through donor_canonical. Only records that already
// passed the $1,000 naming threshold exist to be matched, so a merge names no
// one. FEC donor data is matched for display only and never used for
// solicitation or commercial purposes (52 U.S.C. § 30111(a)(4)).
import type { Db, JobResult } from '../lib/db.ts'
import {
  decide, features, scorePairs, type DonorRecord, type ExistingMatch, type Features, type MatchStatus, type ScoredPair
} from '../lib/donor-match.ts'

export const order = 70

const BATCH = 2000
const log = (message: string) => console.log(`donor-resolution: ${message}`)

interface DonorRow {
  id: string
  name: string
  state: string
  employer: string | null
  occupation: string | null
  city: string | null
  employers: string[]
  cities: string[]
  recipients: string[]
}

/** Individual donors in one state, with what the rules compare. */
export async function readRecords(db: Db, state: string): Promise<DonorRecord[]> {
  const { rows } = await db.query<DonorRow>(`
    select d.id, d.name, d.state, d.employer, d.occupation, d.city,
      coalesce(a.employers, '{}') as employers, coalesce(a.cities, '{}') as cities,
      coalesce(t.recipients, '{}') as recipients
    from public.donors d
    left join lateral (
      select array_agg(distinct x.raw_employer) filter (where x.raw_employer is not null) as employers,
        array_agg(distinct x.raw_city) filter (where x.raw_city is not null) as cities
      from public.donor_aliases x where x.donor_id = d.id
    ) a on true
    left join lateral (
      select array_agg(distinct t.person_id::text) as recipients
      from public.recipient_donor_totals t where t.donor_id = d.id
    ) t on true
    where d.kind = 'individual' and d.state = $1
    order by d.id`, [state])
  return rows.map(r => ({
    id: r.id,
    state: r.state,
    name: r.name,
    employers: [r.employer, ...r.employers].filter((e): e is string => e !== null),
    occupations: r.occupation ? [r.occupation] : [],
    cities: [r.city, ...r.cities].filter((c): c is string => c !== null),
    recipients: r.recipients
  }))
}

export interface Prepared {
  pairs: ScoredPair[]
  /** Features of every record read, for the group conflict check. */
  records: Features[]
  asOf: string | null
}

export async function prepare(db: Db): Promise<Prepared> {
  const states = (await db.query<{ state: string }>(
    `select distinct state from public.donors where kind = 'individual' and state is not null order by state`)).rows
  const records: Features[] = []
  const pairs: ScoredPair[] = []
  let skipped = 0
  for (const { state } of states) {
    const inState: Features[] = []
    for (const record of await readRecords(db, state)) {
      const f = features(record)
      if (f) inState.push(f)
      else skipped++
    }
    pairs.push(...scorePairs(inState))
    records.push(...inState)
  }
  const { rows } = await db.query<{ as_of: string | null }>(
    `select max(as_of)::text as as_of from public.recipient_donor_totals`)
  log(`${records.length} records in ${states.length} states, ${skipped} without a first and last name, ${pairs.length} pairs at or above review`)
  return { pairs, records, asOf: rows[0]?.as_of ?? null }
}

export async function readMatches(db: Db): Promise<ExistingMatch[]> {
  const { rows } = await db.query<{ id: string, donor_a: string, donor_b: string, status: MatchStatus, confidence: string, decided: boolean }>(`
    select id::text, donor_a, donor_b, status, confidence::text, decided_by is not null or method = 'admin' as decided
    from public.donor_matches`)
  return rows.map(r => ({ id: r.id, a: r.donor_a, b: r.donor_b, status: r.status, confidence: Number(r.confidence), decided: r.decided }))
}

export async function load(db: Db, prepared: Prepared): Promise<JobResult> {
  const byId = new Map(prepared.records.map(r => [r.id, r]))
  const decisions = decide(prepared.pairs, await readMatches(db), byId)

  // Triggers log every change; the canonical map is rebuilt once below.
  await db.query(`set local pac.bulk_donor_matches = 'on'`)
  const inserts = decisions.filter(d => !d.id).map(d => ({
    donor_a: d.a, donor_b: d.b, confidence: d.confidence, status: d.status, evidence: d.evidence
  }))
  const updates = decisions.filter(d => d.id).map(d => ({
    id: d.id, confidence: d.confidence, status: d.status, evidence: d.evidence ?? null
  }))
  let written = 0
  for (let i = 0; i < inserts.length; i += BATCH) {
    const res = await db.query(`
      insert into public.donor_matches (donor_a, donor_b, confidence, method, status, evidence)
      select x.donor_a, x.donor_b, x.confidence, 'rule', x.status, x.evidence
      from json_to_recordset($1::json) as x(donor_a uuid, donor_b uuid, confidence numeric, status text, evidence jsonb)`,
    [JSON.stringify(inserts.slice(i, i + BATCH))])
    written += res.rowCount ?? 0
  }
  for (let i = 0; i < updates.length; i += BATCH) {
    const res = await db.query(`
      update public.donor_matches m set status = x.status, confidence = x.confidence,
        evidence = coalesce(x.evidence, m.evidence)
      from json_to_recordset($1::json) as x(id bigint, confidence numeric, status text, evidence jsonb)
      where m.id = x.id
        and (m.status, m.confidence, m.evidence) is distinct from (x.status, x.confidence, coalesce(x.evidence, m.evidence))`,
    [JSON.stringify(updates.slice(i, i + BATCH))])
    written += res.rowCount ?? 0
  }
  await db.query(`set local pac.bulk_donor_matches = 'off'`)
  await db.query(`select public.refresh_donor_canonical(null)`)

  const count = (s: MatchStatus) => decisions.filter(d => d.status === s).length
  log(`${written} matches written; this run: ${count('active')} merged, ${count('proposed')} for review, `
    + `${count('reverted')} reverted, ${count('withdrawn')} withdrawn`)
  return { rows: written, asOf: prepared.asOf }
}
