import { json, type Db, type JobResult } from '../lib/db.ts'
import { download } from '../lib/fetch.ts'
import { bulkUrl, CCL_COLUMNS, CM_COLUMNS, cycleOf, letter, parsePipe, party, state, unzipText } from '../lib/fec.ts'
import { selected } from '../lib/selection.ts'
import { SlugAllocator } from '../lib/slug.ts'

// FEC committee master (cm) and candidate-committee linkage (ccl) bulk files.

export interface CommitteeRecord {
  fec_id: string
  name: string
  committee_type: string | null
  designation: string | null
  org_type: string | null
  connected_org: string | null
  party: string | null
  state: string | null
  as_of: string
}

export interface LinkRecord {
  cand_id: string
  cmte_id: string
  cycle: number
  designation: string
}

export function toCommittees(text: string, asOf: string): CommitteeRecord[] {
  return parsePipe(text, CM_COLUMNS)
    .filter(r => r.CMTE_ID && /^C[0-9]{8}$/.test(r.CMTE_ID) && r.CMTE_NM)
    .map(r => ({
      fec_id: r.CMTE_ID!,
      name: r.CMTE_NM!,
      committee_type: letter(r.CMTE_TP),
      designation: letter(r.CMTE_DSGN),
      org_type: letter(r.ORG_TP),
      connected_org: r.CONNECTED_ORG_NM,
      party: party(r.CMTE_PTY_AFFILIATION),
      state: state(r.CMTE_ST),
      as_of: asOf
    }))
}

export function toLinks(text: string): LinkRecord[] {
  return parsePipe(text, CCL_COLUMNS)
    .filter(r => r.CAND_ID && r.CMTE_ID && r.FEC_ELECTION_YR && letter(r.CMTE_DSGN))
    .map(r => ({
      cand_id: r.CAND_ID!,
      cmte_id: r.CMTE_ID!,
      cycle: Number(r.FEC_ELECTION_YR),
      designation: r.CMTE_DSGN!
    }))
    .filter(r => r.cycle % 2 === 0)
}

/** Upserts committees by FEC ID. Existing committees keep their slugs. */
export async function loadCommittees(db: Db, records: CommitteeRecord[]): Promise<number> {
  const byId = new Map(records.map(r => [r.fec_id, r]))
  const existing = new Map(
    (await db.query<{ fec_id: string, slug: string }>(`select fec_id, slug from public.committees where fec_id is not null`))
      .rows.map(r => [r.fec_id, r.slug])
  )
  const slugs = new SlugAllocator((await db.query<{ slug: string }>('select slug from public.committees')).rows.map(r => r.slug))
  const rows = [...byId.values()]
    .sort((a, b) => a.fec_id.localeCompare(b.fec_id))
    .map(r => ({ ...r, slug: existing.get(r.fec_id) ?? slugs.take([r.name, `${r.name} ${r.fec_id}`]) }))

  await db.query(`
    insert into public.committees (fec_id, slug, name, committee_type, designation, org_type, connected_org, party, state, as_of)
    select fec_id, slug, name, committee_type, designation, org_type, connected_org, party, state, as_of
    from json_to_recordset($1::json) as x(fec_id text, slug text, name text, committee_type text, designation text,
      org_type text, connected_org text, party text, state text, as_of date)
    on conflict (fec_id) do update set
      name = excluded.name, committee_type = excluded.committee_type, designation = excluded.designation,
      org_type = excluded.org_type, connected_org = excluded.connected_org, party = excluded.party,
      state = excluded.state, as_of = excluded.as_of`,
  [json(rows)])
  return rows.length
}

/** Links committees to people known by FEC candidate ID, keeping every ID that makes a link. Returns rows linked. */
export async function loadLinks(db: Db, links: LinkRecord[]): Promise<number> {
  const { rowCount } = await db.query(`
    insert into public.committee_candidates (committee_id, person_id, cycle, designation, fec_candidate_ids)
    select c.id, pi.person_id, x.cycle, min(x.designation), array_agg(distinct x.cand_id order by x.cand_id)
    from json_to_recordset($1::json) as x(cand_id text, cmte_id text, cycle int, designation text)
    join public.committees c on c.fec_id = x.cmte_id
    join public.person_ids pi on pi.scheme = 'fec_candidate' and pi.value = x.cand_id
    group by c.id, pi.person_id, x.cycle
    on conflict (committee_id, person_id, cycle) do update set
      designation = excluded.designation, fec_candidate_ids = excluded.fec_candidate_ids`,
  [json(links)])
  return rowCount ?? 0
}

/** Cycles to load: FEC_CYCLES (comma-separated) or the current cycle. */
export function cycles(env = process.env.FEC_CYCLES): number[] {
  if (!env) return [cycleOf()]
  return selected('FEC_CYCLES', env, env.split(',').map(Number).filter(c => c % 2 === 0).sort())
}

/** Run order: see ingest/run.ts. */
export const order = 30

/** Downloads and parses every cycle, with no transaction open (see PhasedJob in lib/db.ts). */
export async function prepare() {
  const files = []
  for (const cycle of cycles()) {
    const [cm, ccl] = await Promise.all([download(bulkUrl(cycle, 'cm')), download(bulkUrl(cycle, 'ccl'))])
    files.push({ asOf: cm.asOf, committees: toCommittees(unzipText(cm.body), cm.asOf), links: toLinks(unzipText(ccl.body)) })
  }
  return files
}

export async function load(db: Db, files: Awaited<ReturnType<typeof prepare>>): Promise<JobResult> {
  let rows = 0
  let asOf: string | null = null
  // Oldest first, so the newest cycle's committee details win.
  for (const file of files) {
    rows += await loadCommittees(db, file.committees)
    rows += await loadLinks(db, file.links)
    if (!asOf || file.asOf > asOf) asOf = file.asOf
  }
  return { rows, asOf }
}
