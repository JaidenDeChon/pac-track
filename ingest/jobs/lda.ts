import { inTransaction, json, type Db, type JobResult } from '../lib/db.ts'
import {
  LDA_API, ldaClient, listUrl, paginate,
  type ApiContributionReport, type ApiFiling, type ApiLobbyist, type ApiRegistrant, type GetJson
} from '../lib/lda.ts'
import { warn } from '../lib/report.ts'
import { selected } from '../lib/selection.ts'

// Lobbying Disclosure Act filings: LD-1 registrations and LD-2 quarterly
// reports (with their activities, lobbyists and entities lobbied), and LD-203
// contribution reports. Lobbying amounts and LD-203 items are kept in their
// own tables and never added to other kinds of money.

export const JOB = 'lda'

export interface RegistrantRecord {
  id: number
  house_registrant_id: number | null
  name: string
  description: string | null
  city: string | null
  state: string | null
  country: string | null
  as_of: string
  source_filing_uuid: string
}

export interface ClientRecord {
  id: number
  registrant_id: number
  client_number: number | null
  name: string
  general_description: string | null
  state: string | null
  country: string | null
  ppb_state: string | null
  ppb_country: string | null
  is_government_entity: boolean | null
  effective_date: string | null
  as_of: string
  source_filing_uuid: string
}

export interface LobbyistRecord {
  id: number
  registrant_id: number
  prefix: string | null
  first_name: string | null
  nickname: string | null
  middle_name: string | null
  last_name: string | null
  suffix: string | null
  as_of: string
  source_filing_uuid: string
}

export interface FilingRecord {
  filing_uuid: string
  filing_type: string
  filing_type_display: string | null
  filing_year: number
  filing_period: string | null
  filing_period_display: string | null
  registrant_id: number
  client_id: number
  income: string | null
  expenses: string | null
  expenses_method: string | null
  posted_by_name: string | null
  posted_at: string
  termination_date: string | null
  document_url: string | null
  as_of: string
}

export interface ActivityRecord {
  filing_uuid: string
  position: number
  issue_code: string | null
  description: string | null
  foreign_entity_issues: string | null
}

export interface ActivityLobbyistRecord {
  filing_uuid: string
  position: number
  lobbyist_id: number
  covered_position: string | null
  is_new: boolean | null
}

export interface ActivityEntityRecord {
  filing_uuid: string
  position: number
  entity_id: number
}

export interface FilingBatch {
  registrants: RegistrantRecord[]
  clients: ClientRecord[]
  lobbyists: LobbyistRecord[]
  issueCodes: { code: string, name: string }[]
  entities: { id: number, name: string }[]
  filings: FilingRecord[]
  activities: ActivityRecord[]
  activityLobbyists: ActivityLobbyistRecord[]
  activityEntities: ActivityEntityRecord[]
}

export interface ReportRecord {
  filing_uuid: string
  filing_type: string
  filing_type_display: string | null
  filing_year: number
  filing_period: string | null
  filing_period_display: string | null
  filer_type: 'lobbyist' | 'organization'
  registrant_id: number
  lobbyist_id: number | null
  no_contributions: boolean
  pacs: string[]
  posted_at: string
  document_url: string | null
  as_of: string
}

export interface ItemRecord {
  filing_uuid: string
  position: number
  contribution_type: string
  contribution_type_display: string | null
  contributor_name: string | null
  payee_name: string | null
  honoree_name: string | null
  amount: string
  contributed_on: string | null
  as_of: string
}

export interface ReportBatch {
  registrants: RegistrantRecord[]
  lobbyists: LobbyistRecord[]
  reports: ReportRecord[]
  items: ItemRecord[]
}

// Field helpers -------------------------------------------------------------

/** Trimmed text, or null when empty. */
const text = (v: unknown): string | null => {
  if (v === null || v === undefined) return null
  const s = String(v).trim()
  return s ? s : null
}

/** A dollar amount as a decimal string, or null. */
export function money(v: string | number | null | undefined): string | null {
  if (v === null || v === undefined || v === '') return null
  const s = String(v).replace(/[$,\s]/g, '')
  if (!/^-?\d+(\.\d+)?$/.test(s)) throw new Error(`Not an amount: ${String(v)}`)
  return s
}

/** YYYY-MM-DD from a date or ISO timestamp, as written (the filer's local date). */
export function day(v: string | null | undefined): string | null {
  const m = v ? /^(\d{4}-\d{2}-\d{2})/.exec(v) : null
  return m ? m[1]! : null
}

const code = (v: string | null | undefined, pattern: RegExp, upper = true) => {
  const s = text(v)
  if (!s) return null
  const c = upper ? s.toUpperCase() : s.toLowerCase()
  return pattern.test(c) ? c : null
}

/** A covered position as disclosed; 'N/A' and the like mean none. */
export function coveredPosition(v: string | null | undefined): string | null {
  const s = text(v)
  return s && !/^(n\/?a|none|not applicable)\.?$/i.test(s) ? s : null
}

const url = (v: string | null | undefined) => {
  const s = text(v)
  return s && /^https?:\/\//.test(s) ? s : null
}

/**
 * LDA filing types (lda.gov/api/v1/constants/filing/filingtypes/): RR, RA, Q1..Q4,
 * 1A..4A, 1T..4T, termination amendments 1@..4@, MM, MA, MT, M@, YY, YA, YT, Y@,
 * and each report type with a trailing Y when it reports no activity (Q1Y, 2@Y).
 */
export const FILING_TYPE = /^[0-9A-Z@]{1,4}$/

/** Registrations (LD-1) and their amendments; everything else is a report. */
export const REGISTRATION_TYPES = ['RR', 'RA']

function filingKeys(f: { filing_uuid: string, filing_type: string, filing_year: number, dt_posted: string }) {
  const filingType = code(f.filing_type, FILING_TYPE)
  const postedOn = day(f.dt_posted)
  if (!filingType || !postedOn) throw new Error(`Filing ${f.filing_uuid}: missing type or posted date`)
  return { filing_uuid: f.filing_uuid.toLowerCase(), filing_type: filingType, filing_year: Number(f.filing_year), posted_at: f.dt_posted, as_of: postedOn }
}

/** Keeps the record with the newest as_of for each id. */
function newest<T extends { as_of: string }>(map: Map<number, T>, id: number, record: T) {
  const seen = map.get(id)
  if (!seen || record.as_of >= seen.as_of) map.set(id, record)
}

function registrant(r: ApiRegistrant, asOf: string, uuid: string): RegistrantRecord {
  return {
    id: r.id,
    house_registrant_id: r.house_registrant_id ?? null,
    name: text(r.name) ?? `Registrant ${r.id}`,
    description: text(r.description),
    city: text(r.city),
    state: text(r.state),
    country: text(r.country),
    as_of: asOf,
    source_filing_uuid: uuid
  }
}

function lobbyist(l: ApiLobbyist, registrantId: number, asOf: string, uuid: string): LobbyistRecord {
  return {
    id: l.id,
    registrant_id: registrantId,
    prefix: text(l.prefix),
    first_name: text(l.first_name),
    nickname: text(l.nickname),
    middle_name: text(l.middle_name),
    last_name: text(l.last_name),
    suffix: text(l.suffix),
    as_of: asOf,
    source_filing_uuid: uuid
  }
}

// Transforms ----------------------------------------------------------------

/** LD-1/LD-2 filings from the /filings/ endpoint into table rows. */
export function toFilingBatch(filings: ApiFiling[]): FilingBatch {
  const registrants = new Map<number, RegistrantRecord>()
  const clients = new Map<number, ClientRecord>()
  const lobbyists = new Map<number, LobbyistRecord>()
  const issueCodes = new Map<string, string>()
  const entities = new Map<number, string>()
  const byUuid = new Map<string, FilingRecord>()
  const activities: ActivityRecord[] = []
  const activityLobbyists = new Map<string, ActivityLobbyistRecord>()
  const activityEntities = new Map<string, ActivityEntityRecord>()

  for (const f of filings) {
    const keys = filingKeys(f)
    const uuid = keys.filing_uuid
    if (byUuid.has(uuid)) continue
    const reg = f.registrant
    const cli = f.client
    newest(registrants, reg.id, registrant(reg, keys.as_of, uuid))
    newest(clients, cli.id, {
      id: cli.id,
      registrant_id: reg.id,
      client_number: cli.client_id ?? null,
      name: text(cli.name) ?? `Client ${cli.id}`,
      general_description: text(cli.general_description),
      state: text(cli.state),
      country: text(cli.country),
      ppb_state: text(cli.ppb_state),
      ppb_country: text(cli.ppb_country),
      is_government_entity: cli.client_government_entity ?? null,
      effective_date: day(cli.effective_date),
      as_of: keys.as_of,
      source_filing_uuid: uuid
    })
    byUuid.set(uuid, {
      ...keys,
      filing_type_display: text(f.filing_type_display),
      filing_period: code(f.filing_period, /^[a-z_]+$/, false),
      filing_period_display: text(f.filing_period_display),
      registrant_id: reg.id,
      client_id: cli.id,
      income: money(f.income),
      expenses: money(f.expenses),
      expenses_method: text(f.expenses_method),
      posted_by_name: text(f.posted_by_name),
      termination_date: day(f.termination_date),
      document_url: url(f.filing_document_url)
    })

    ;(f.lobbying_activities ?? []).forEach((a, i) => {
      const position = i + 1
      const issue = code(a.general_issue_code, /^[A-Z]{3}$/)
      if (issue) issueCodes.set(issue, text(a.general_issue_code_display) ?? issueCodes.get(issue) ?? issue)
      activities.push({
        filing_uuid: uuid,
        position,
        issue_code: issue,
        description: text(a.description),
        foreign_entity_issues: text(a.foreign_entity_issues)
      })
      for (const l of a.lobbyists ?? []) {
        if (!l.lobbyist?.id) continue
        newest(lobbyists, l.lobbyist.id, lobbyist(l.lobbyist, reg.id, keys.as_of, uuid))
        activityLobbyists.set(`${uuid}/${position}/${l.lobbyist.id}`, {
          filing_uuid: uuid,
          position,
          lobbyist_id: l.lobbyist.id,
          covered_position: coveredPosition(l.covered_position),
          is_new: l.new ?? null
        })
      }
      for (const e of a.government_entities ?? []) {
        if (!e?.id) continue
        entities.set(e.id, text(e.name) ?? entities.get(e.id) ?? `Entity ${e.id}`)
        activityEntities.set(`${uuid}/${position}/${e.id}`, { filing_uuid: uuid, position, entity_id: e.id })
      }
    })
  }

  return {
    registrants: [...registrants.values()],
    clients: [...clients.values()],
    lobbyists: [...lobbyists.values()],
    issueCodes: [...issueCodes].map(([code, name]) => ({ code, name })),
    entities: [...entities].map(([id, name]) => ({ id, name })),
    filings: [...byUuid.values()],
    activities,
    activityLobbyists: [...activityLobbyists.values()],
    activityEntities: [...activityEntities.values()]
  }
}

/** LD-203 reports from the /contributions/ endpoint into table rows. */
export function toReportBatch(reports: ApiContributionReport[]): ReportBatch {
  const registrants = new Map<number, RegistrantRecord>()
  const lobbyists = new Map<number, LobbyistRecord>()
  const byUuid = new Map<string, ReportRecord>()
  const items: ItemRecord[] = []

  for (const r of reports) {
    const keys = filingKeys(r)
    const uuid = keys.filing_uuid
    if (byUuid.has(uuid)) continue
    newest(registrants, r.registrant.id, registrant(r.registrant, keys.as_of, uuid))
    const byLobbyist = text(r.filer_type)?.toLowerCase() === 'lobbyist' && !!r.lobbyist?.id
    if (byLobbyist) newest(lobbyists, r.lobbyist!.id, lobbyist(r.lobbyist!, r.registrant.id, keys.as_of, uuid))
    byUuid.set(uuid, {
      ...keys,
      filing_type_display: text(r.filing_type_display),
      filing_period: code(r.filing_period, /^[a-z_]+$/, false),
      filing_period_display: text(r.filing_period_display),
      filer_type: byLobbyist ? 'lobbyist' : 'organization',
      registrant_id: r.registrant.id,
      lobbyist_id: byLobbyist ? r.lobbyist!.id : null,
      no_contributions: r.no_contributions ?? false,
      pacs: (r.pacs ?? []).map(text).filter((p): p is string => !!p),
      document_url: url(r.filing_document_url)
    })
    ;(r.contribution_items ?? []).forEach((item, i) => {
      const amount = money(item.amount)
      const type = code(item.contribution_type, /^[a-z]+$/, false)
      if (amount === null || !type) throw new Error(`LD-203 ${uuid} item ${i + 1}: missing type or amount`)
      items.push({
        filing_uuid: uuid,
        position: i + 1,
        contribution_type: type,
        contribution_type_display: text(item.contribution_type_display),
        contributor_name: text(item.contributor_name),
        payee_name: text(item.payee_name),
        honoree_name: text(item.honoree_name),
        amount,
        contributed_on: day(item.date),
        as_of: keys.as_of
      })
    })
  }

  return { registrants: [...registrants.values()], lobbyists: [...lobbyists.values()], reports: [...byUuid.values()], items }
}

// Loads ---------------------------------------------------------------------
// Upserts are keyed on LDA IDs and filing UUIDs, so reloading a filing is a
// no-op. Registrant, client and lobbyist details keep the newest filing's.

async function loadRegistrants(db: Db, rows: RegistrantRecord[]) {
  if (!rows.length) return
  await db.query(`
    insert into public.lda_registrants as t (id, house_registrant_id, name, description, city, state, country, as_of, source_filing_uuid)
    select * from json_to_recordset($1::json) as x(id int, house_registrant_id int, name text, description text,
      city text, state text, country text, as_of date, source_filing_uuid uuid)
    on conflict (id) do update set
      house_registrant_id = excluded.house_registrant_id, name = excluded.name, description = excluded.description,
      city = excluded.city, state = excluded.state, country = excluded.country,
      as_of = excluded.as_of, source_filing_uuid = excluded.source_filing_uuid
    where excluded.as_of >= t.as_of`,
  [json(rows)])
}

async function loadLobbyists(db: Db, rows: LobbyistRecord[]) {
  if (!rows.length) return
  await db.query(`
    insert into public.lda_lobbyists as t (id, registrant_id, prefix, first_name, nickname, middle_name, last_name, suffix, as_of, source_filing_uuid)
    select * from json_to_recordset($1::json) as x(id int, registrant_id int, prefix text, first_name text, nickname text,
      middle_name text, last_name text, suffix text, as_of date, source_filing_uuid uuid)
    on conflict (id) do update set
      registrant_id = excluded.registrant_id, prefix = excluded.prefix, first_name = excluded.first_name,
      nickname = excluded.nickname, middle_name = excluded.middle_name, last_name = excluded.last_name,
      suffix = excluded.suffix, as_of = excluded.as_of, source_filing_uuid = excluded.source_filing_uuid
    where excluded.as_of >= t.as_of`,
  [json(rows)])
}

/** Loads LD-1/LD-2 filings and everything they reference. Returns filings written. */
export async function loadFilings(db: Db, b: FilingBatch): Promise<number> {
  if (!b.filings.length) return 0
  await loadRegistrants(db, b.registrants)
  await db.query(`
    insert into public.lda_clients as t (id, registrant_id, client_number, name, general_description, state, country,
      ppb_state, ppb_country, is_government_entity, effective_date, as_of, source_filing_uuid)
    select * from json_to_recordset($1::json) as x(id int, registrant_id int, client_number int, name text,
      general_description text, state text, country text, ppb_state text, ppb_country text,
      is_government_entity boolean, effective_date date, as_of date, source_filing_uuid uuid)
    on conflict (id) do update set
      registrant_id = excluded.registrant_id, client_number = excluded.client_number, name = excluded.name,
      general_description = excluded.general_description, state = excluded.state, country = excluded.country,
      ppb_state = excluded.ppb_state, ppb_country = excluded.ppb_country,
      is_government_entity = excluded.is_government_entity, effective_date = excluded.effective_date,
      as_of = excluded.as_of, source_filing_uuid = excluded.source_filing_uuid
    where excluded.as_of >= t.as_of`,
  [json(b.clients)])
  await loadLobbyists(db, b.lobbyists)
  await db.query(`
    insert into public.lda_issue_codes (code, name)
    select code, name from json_to_recordset($1::json) as x(code text, name text)
    on conflict (code) do update set name = excluded.name where excluded.name <> excluded.code`,
  [json(b.issueCodes)])
  await db.query(`
    insert into public.lda_government_entities (id, name)
    select id, name from json_to_recordset($1::json) as x(id int, name text)
    on conflict (id) do update set name = excluded.name`,
  [json(b.entities)])

  await db.query(`
    insert into public.lda_filings (filing_uuid, filing_type, filing_type_display, filing_year, filing_period,
      filing_period_display, registrant_id, client_id, income, expenses, expenses_method, posted_by_name,
      posted_at, termination_date, document_url, as_of)
    select * from json_to_recordset($1::json) as x(filing_uuid uuid, filing_type text, filing_type_display text,
      filing_year smallint, filing_period text, filing_period_display text, registrant_id int, client_id int,
      income numeric, expenses numeric, expenses_method text, posted_by_name text, posted_at timestamptz,
      termination_date date, document_url text, as_of date)
    on conflict (filing_uuid) do update set
      filing_type = excluded.filing_type, filing_type_display = excluded.filing_type_display,
      filing_year = excluded.filing_year, filing_period = excluded.filing_period,
      filing_period_display = excluded.filing_period_display, registrant_id = excluded.registrant_id,
      client_id = excluded.client_id, income = excluded.income, expenses = excluded.expenses,
      expenses_method = excluded.expenses_method, posted_by_name = excluded.posted_by_name,
      posted_at = excluded.posted_at, termination_date = excluded.termination_date,
      document_url = excluded.document_url, as_of = excluded.as_of`,
  [json(b.filings)])

  // Activities are replaced per filing: upsert by position, drop extra ones,
  // then rewrite their lobbyist and entity links.
  const uuids = json(b.filings.map(f => f.filing_uuid))
  await db.query(`
    insert into public.lda_activities (filing_uuid, position, issue_code, description, foreign_entity_issues)
    select * from json_to_recordset($1::json) as x(filing_uuid uuid, position smallint, issue_code text,
      description text, foreign_entity_issues text)
    on conflict (filing_uuid, position) do update set
      issue_code = excluded.issue_code, description = excluded.description,
      foreign_entity_issues = excluded.foreign_entity_issues`,
  [json(b.activities)])
  await db.query(`
    delete from public.lda_activities a
    where a.filing_uuid in (select value::uuid from json_array_elements_text($1::json))
      and not exists (
        select 1 from json_to_recordset($2::json) as x(filing_uuid uuid, position smallint)
        where x.filing_uuid = a.filing_uuid and x.position = a.position)`,
  [uuids, json(b.activities.map(a => ({ filing_uuid: a.filing_uuid, position: a.position })))])
  const activityIds = `select a.id from public.lda_activities a
    where a.filing_uuid in (select value::uuid from json_array_elements_text($1::json))`
  await db.query(`delete from public.lda_activity_lobbyists where activity_id in (${activityIds})`, [uuids])
  await db.query(`delete from public.lda_activity_government_entities where activity_id in (${activityIds})`, [uuids])
  await db.query(`
    insert into public.lda_activity_lobbyists (activity_id, lobbyist_id, covered_position, is_new)
    select a.id, x.lobbyist_id, x.covered_position, x.is_new
    from json_to_recordset($1::json) as x(filing_uuid uuid, position smallint, lobbyist_id int, covered_position text, is_new boolean)
    join public.lda_activities a on a.filing_uuid = x.filing_uuid and a.position = x.position`,
  [json(b.activityLobbyists)])
  await db.query(`
    insert into public.lda_activity_government_entities (activity_id, entity_id)
    select a.id, x.entity_id
    from json_to_recordset($1::json) as x(filing_uuid uuid, position smallint, entity_id int)
    join public.lda_activities a on a.filing_uuid = x.filing_uuid and a.position = x.position`,
  [json(b.activityEntities)])
  await markSupersededFilings(db, b.filings.map(f => f.filing_uuid))
  return b.filings.length
}

/**
 * Points every filing that an amendment (or a later filing of the same kind)
 * replaces at the latest one: same registrant, client, year, period and kind
 * (registration or report). Only the groups of these filings are recomputed.
 * Registrations carry a period too (the quarter they were filed in), so the
 * kind keeps an LD-1 apart from that quarter's LD-2.
 */
export async function markSupersededFilings(db: Db, uuids: string[]): Promise<void> {
  if (!uuids.length) return
  await db.query(`
    with touched as (
      select distinct registrant_id, client_id, filing_year, filing_period, filing_type = any($2::text[]) as is_registration
      from public.lda_filings
      where filing_uuid in (select value::uuid from json_array_elements_text($1::json))
    ),
    ranked as (
      select f.filing_uuid, first_value(f.filing_uuid) over (
        partition by f.registrant_id, f.client_id, f.filing_year, f.filing_period, t.is_registration
        order by f.posted_at desc, f.filing_uuid desc) as latest
      from public.lda_filings f join touched t on t.registrant_id = f.registrant_id and t.client_id = f.client_id
        and t.filing_year = f.filing_year and t.filing_period is not distinct from f.filing_period
        and t.is_registration = (f.filing_type = any($2::text[]))
    )
    update public.lda_filings f set superseded_by = nullif(r.latest, f.filing_uuid)
    from ranked r
    where r.filing_uuid = f.filing_uuid and f.superseded_by is distinct from nullif(r.latest, f.filing_uuid)`,
  [json(uuids), REGISTRATION_TYPES])
}

/** As markSupersededFilings, for LD-203 reports: same registrant, lobbyist (or organization), year and period. */
export async function markSupersededReports(db: Db, uuids: string[]): Promise<void> {
  if (!uuids.length) return
  await db.query(`
    with touched as (
      select distinct registrant_id, lobbyist_id, filing_year, filing_period from public.lda_contribution_reports
      where filing_uuid in (select value::uuid from json_array_elements_text($1::json))
    ),
    ranked as (
      select r.filing_uuid, first_value(r.filing_uuid) over (
        partition by r.registrant_id, r.lobbyist_id, r.filing_year, r.filing_period
        order by r.posted_at desc, r.filing_uuid desc) as latest
      from public.lda_contribution_reports r join touched t on t.registrant_id = r.registrant_id
        and t.lobbyist_id is not distinct from r.lobbyist_id and t.filing_year = r.filing_year
        and t.filing_period is not distinct from r.filing_period
    )
    update public.lda_contribution_reports c set superseded_by = nullif(r.latest, c.filing_uuid)
    from ranked r
    where r.filing_uuid = c.filing_uuid and c.superseded_by is distinct from nullif(r.latest, c.filing_uuid)`,
  [json(uuids)])
}

/** Loads LD-203 reports and their items. Returns reports written. */
export async function loadReports(db: Db, b: ReportBatch): Promise<number> {
  if (!b.reports.length) return 0
  await loadRegistrants(db, b.registrants)
  await loadLobbyists(db, b.lobbyists)
  await db.query(`
    insert into public.lda_contribution_reports (filing_uuid, filing_type, filing_type_display, filing_year,
      filing_period, filing_period_display, filer_type, registrant_id, lobbyist_id, no_contributions, pacs,
      posted_at, document_url, as_of)
    select filing_uuid, filing_type, filing_type_display, filing_year, filing_period, filing_period_display,
      filer_type, registrant_id, lobbyist_id, no_contributions, array(select json_array_elements_text(pacs)),
      posted_at, document_url, as_of
    from json_to_recordset($1::json) as x(filing_uuid uuid, filing_type text, filing_type_display text,
      filing_year smallint, filing_period text, filing_period_display text, filer_type text, registrant_id int,
      lobbyist_id int, no_contributions boolean, pacs json, posted_at timestamptz, document_url text, as_of date)
    on conflict (filing_uuid) do update set
      filing_type = excluded.filing_type, filing_type_display = excluded.filing_type_display,
      filing_year = excluded.filing_year, filing_period = excluded.filing_period,
      filing_period_display = excluded.filing_period_display, filer_type = excluded.filer_type,
      registrant_id = excluded.registrant_id, lobbyist_id = excluded.lobbyist_id,
      no_contributions = excluded.no_contributions, pacs = excluded.pacs, posted_at = excluded.posted_at,
      document_url = excluded.document_url, as_of = excluded.as_of`,
  [json(b.reports)])
  // Items are replaced per report. Entity-resolution links on unchanged items
  // are kept by upserting on position.
  await db.query(`
    insert into public.lda_contribution_items (filing_uuid, position, contribution_type, contribution_type_display,
      contributor_name, payee_name, honoree_name, amount, contributed_on, as_of)
    select * from json_to_recordset($1::json) as x(filing_uuid uuid, position smallint, contribution_type text,
      contribution_type_display text, contributor_name text, payee_name text, honoree_name text, amount numeric,
      contributed_on date, as_of date)
    on conflict (filing_uuid, position) do update set
      contribution_type = excluded.contribution_type, contribution_type_display = excluded.contribution_type_display,
      contributor_name = excluded.contributor_name, payee_name = excluded.payee_name,
      honoree_name = excluded.honoree_name, amount = excluded.amount, contributed_on = excluded.contributed_on,
      as_of = excluded.as_of`,
  [json(b.items)])
  await db.query(`
    delete from public.lda_contribution_items i
    where i.filing_uuid in (select value::uuid from json_array_elements_text($1::json))
      and not exists (
        select 1 from json_to_recordset($2::json) as x(filing_uuid uuid, position smallint)
        where x.filing_uuid = i.filing_uuid and x.position = i.position)`,
  [json(b.reports.map(r => r.filing_uuid)), json(b.items.map(i => ({ filing_uuid: i.filing_uuid, position: i.position })))])
  await markSupersededReports(db, b.reports.map(r => r.filing_uuid))
  return b.reports.length
}

// Scope ---------------------------------------------------------------------

/** Filing years to load: LDA_YEARS (comma-separated) or the current and previous calendar year. */
export function years(env = process.env.LDA_YEARS, now = new Date()): number[] {
  if (!env) {
    const year = now.getUTCFullYear()
    return [year - 1, year]
  }
  return selected('LDA_YEARS', env, [...new Set(env.split(',').map(s => Number(s.trim())).filter(y => Number.isInteger(y) && y >= 1999))].sort())
}

/** Minutes a run may spend reading before it stops and leaves the rest to the next run. */
const DEFAULT_MAX_MINUTES = 150
const MS_PER_MINUTE = 60_000

type PostedTable = 'lda_filings' | 'lda_contribution_reports'

/**
 * Where a year's list is picked up again: the day before the newest filing
 * stored for it (in Eastern time, which lda.gov uses), so a day that was only
 * partly read is read again. Lists are read oldest first and stored in that
 * order, so everything older is already here. Undefined when the year has
 * nothing stored: it is read from the start.
 */
export async function postedSince(db: Db, table: PostedTable, year: number): Promise<string | undefined> {
  const { rows } = await db.query<{ since: string | null }>(`
    select to_char((max(posted_at) at time zone 'America/New_York') - interval '1 day', 'YYYY-MM-DD') as since
    from public.${table} where filing_year = $1`, [year])
  return rows[0]?.since ?? undefined
}

export interface IngestOptions {
  years: number[]
  base?: string
  /** Filings or reports held in memory before a write. */
  batchSize?: number
  /** Wraps each batch's writes, e.g. in a transaction of its own. */
  write?: (work: () => Promise<number>) => Promise<number>
  /** True once the run should stop reading; the next run goes on from there. */
  outOfTime?: () => boolean
}

/** Fetches and loads filings and LD-203 reports. Returns rows written and the newest posted date. */
export async function ingest(db: Db, get: GetJson, opts: IngestOptions): Promise<JobResult> {
  const { base = LDA_API, batchSize = 500, write = work => work(), outOfTime = () => false } = opts
  let rows = 0

  /** Reads one list and stores it batch by batch. Returns false when time ran out before its end. */
  async function readList<T>(path: 'filings' | 'contributions', table: PostedTable, year: number, store: (items: T[]) => Promise<number>): Promise<boolean> {
    const url = listUrl(path, { filing_year: year, filing_dt_posted_after: await postedSince(db, table, year), ordering: 'dt_posted' }, base)
    let batch: T[] = []
    let finished = true
    for await (const { results, next } of paginate<T>(get, url)) {
      batch.push(...results)
      if (batch.length >= batchSize) {
        const full = batch
        batch = []
        rows += await write(() => store(full))
      }
      if (next && outOfTime()) {
        finished = false
        break
      }
    }
    if (batch.length) rows += await write(() => store(batch))
    return finished
  }

  for (const year of opts.years) {
    const finished = await readList<ApiFiling>('filings', 'lda_filings', year, items => loadFilings(db, toFilingBatch(items)))
      && await readList<ApiContributionReport>('contributions', 'lda_contribution_reports', year, items => loadReports(db, toReportBatch(items)))
    if (!finished) {
      // What was read is stored and the next run goes on from it, so this is not a skip.
      warn(JOB, `time ran out while reading ${year}; lobbying data is incomplete until later runs read the rest`)
      break
    }
  }

  const { rows: dates } = await db.query<{ as_of: string | null }>(`
    select greatest((select max(as_of) from public.lda_filings), (select max(as_of) from public.lda_contribution_reports))::text as as_of`)
  return { rows, asOf: dates[0]?.as_of ?? null }
}

/** Reading time per run in ms: LDA_MAX_MINUTES or the default. */
export function maxReadingMs(env = process.env.LDA_MAX_MINUTES): number {
  const minutes = Number(env)
  return (minutes > 0 ? minutes : DEFAULT_MAX_MINUTES) * MS_PER_MINUTE
}

/** Run order: see ingest/run.ts. */
export const order = 60

/**
 * Reads and stores the lists, each batch in a transaction of its own. The first
 * load is about 10,000 requests, close to two hours at lda.gov's rate limit, so
 * a run that is stopped or fails must keep what it has stored.
 */
export async function prepare(db: Db): Promise<JobResult> {
  const interval = process.env.LDA_INTERVAL_MS
  const get = ldaClient({
    apiKey: process.env.LDA_API_KEY || undefined,
    intervalMs: interval ? Number(interval) : undefined
  })
  const stopAt = Date.now() + maxReadingMs()
  return ingest(db, get, {
    years: years(),
    base: process.env.LDA_API_BASE || LDA_API,
    write: work => inTransaction(db, work),
    outOfTime: () => Date.now() >= stopAt
  })
}

/** Nothing is left to write: prepare stored every batch. */
export async function load(_db: Db, stored: JobResult): Promise<JobResult> {
  return stored
}
