import { attempts } from '../lib/attempts.ts'
import { inTransaction, json, plainWrite, type Db, type JobResult, type Write } from '../lib/db.ts'
import { recordSkip } from '../lib/report.ts'
import {
  billPageUrl, billSlug, billType, BudgetExhausted, citation, CongressApi, congressNumbers, congressStartYear,
  dateOf, later, mapLimit, type BillType
} from '../lib/congress.ts'

// Bills, CRS summaries and CBO cost estimates from the Congress.gov API v3.
//
// 1. Bill list (GET /bill/{congress}, newest update first, back to a stored
//    cursor): one row per bill with title, introduced date and latest action.
//    Cheap: 250 bills per request.
// 2. Summary list (GET /summaries/{congress}, same way): CRS summary text.
// 3. Bill detail (GET /bill/{congress}/{type}/{number}, plus /titles when a
//    bill has short titles and their count changed): sponsor, text, CBO cost
//    estimates. One or two requests per changed bill, newest changes first,
//    within the run's request budget; the rest wait for the next run.
//
// Everything is saved as it is read. A list that cannot be read does not stop
// the bill details, and its cursor stays put, so the next run reads it again.

const CONCURRENCY = Number(process.env.CONGRESS_CONCURRENCY) || 4
// Re-read this much of the list before the cursor, for items updated while a run read it.
const OVERLAP_MS = 2 * 24 * 3600 * 1000

// API shapes (fields used) ---------------------------------------------------

export interface ApiBillListItem {
  congress: number
  type: string
  number: string
  title?: string
  introducedDate?: string
  latestAction?: { actionDate?: string, text?: string }
  updateDate: string
  updateDateIncludingText?: string
}

export interface ApiBill extends ApiBillListItem {
  legislationUrl?: string
  sponsors?: { bioguideId?: string }[]
  textVersions?: { count?: number }
  titles?: { count?: number }
  cboCostEstimates?: { description?: string, pubDate?: string, title?: string, url?: string }[]
}

export interface ApiTitle {
  title: string
  titleType: string
  updateDate?: string
}

export interface ApiSummary {
  actionDate?: string
  actionDesc?: string
  bill: { congress: number, type: string, number: string }
  lastSummaryUpdateDate?: string
  text?: string
  updateDate: string
  versionCode?: string
}

// Records ------------------------------------------------------------------------

export interface BillRow {
  item: string
  session: string
  bill_type: BillType
  number: number
  slug: string
  title: string
  introduced_on: string | null
  latest_action: string | null
  latest_action_on: string | null
  source_url: string
  as_of: string
  seen_update: string
}

export interface BillDetail extends BillRow {
  sponsor_bioguide: string | null
  text_url: string | null
  /** Undefined keeps the stored short title (titles not re-read). */
  short_title: string | null | undefined
  titles_count: number
  cbo: DocumentRow[]
}

export interface DocumentRow {
  session: string
  bill_type: BillType
  number: number
  kind: 'crs_summary' | 'cbo_estimate'
  version_code: string | null
  action: string | null
  action_on: string | null
  title: string | null
  published_at: string | null
  url: string
  text_html: string | null
  as_of: string
}

export const billItem = (congress: number | string, type: BillType, number: number) => `bill/${congress}/${type}/${number}`

/** A bill from a list or item response. Null for types that are not bills or resolutions. */
export function toBillRow(b: ApiBillListItem): BillRow | null {
  const type = billType(b.type)
  const number = Number(b.number)
  if (!type || !Number.isInteger(number) || number <= 0) return null
  const updated = later(b.updateDate, b.updateDateIncludingText)!
  return {
    item: billItem(b.congress, type, number),
    session: String(b.congress),
    bill_type: type,
    number,
    slug: billSlug(type, number),
    title: b.title?.trim() || citation(type, number),
    introduced_on: b.introducedDate ?? null,
    latest_action: b.latestAction?.text?.trim() || null,
    latest_action_on: b.latestAction?.actionDate ?? null,
    source_url: billPageUrl(b.congress, type, number),
    as_of: dateOf(updated),
    seen_update: updated
  }
}

/**
 * Short title: the most recently updated title whose type is a short title for
 * the whole bill ("Short Title(s) as Introduced", "... as Passed House", "Short
 * Titles as Enacted"), skipping short titles "for portions of this bill".
 */
export function shortTitle(titles: ApiTitle[]): string | null {
  const short = titles
    .filter(t => /^short title/i.test(t.titleType) && !/portions/i.test(t.titleType) && t.title?.trim())
    .sort((a, b) => (b.updateDate ?? '').localeCompare(a.updateDate ?? ''))
  return short[0]?.title.trim() ?? null
}

/** Bills list Display Title and Official Title as Introduced; more titles may include a short title. */
const mayHaveShortTitle = (count: number) => count > 2

export function toBillDetail(b: ApiBill, titles: ApiTitle[] | null): BillDetail | null {
  const row = toBillRow(b)
  if (!row) return null
  const titlesCount = b.titles?.count ?? 0
  const cbo = new Map<string, DocumentRow>()
  for (const e of b.cboCostEstimates ?? []) {
    if (!e.url || !/^https?:\/\//.test(e.url) || cbo.has(e.url)) continue
    cbo.set(e.url, {
      session: row.session, bill_type: row.bill_type, number: row.number,
      kind: 'cbo_estimate',
      version_code: null,
      action: e.description?.trim() || null,
      action_on: null,
      title: e.title?.trim() || null,
      published_at: e.pubDate ?? null,
      url: e.url,
      text_html: null,
      as_of: row.as_of
    })
  }
  return {
    ...row,
    source_url: b.legislationUrl || row.source_url,
    sponsor_bioguide: b.sponsors?.[0]?.bioguideId ?? null,
    text_url: (b.textVersions?.count ?? 0) > 0 ? `${b.legislationUrl || row.source_url}/text` : null,
    short_title: titles ? shortTitle(titles) : mayHaveShortTitle(titlesCount) ? undefined : null,
    titles_count: titlesCount,
    cbo: [...cbo.values()]
  }
}

/** A CRS summary from the summaries list. Its URL is the summary's page on Congress.gov. */
export function toCrsDocument(s: ApiSummary): DocumentRow | null {
  const type = billType(s.bill?.type)
  const number = Number(s.bill?.number)
  if (!type || !Number.isInteger(number) || !s.versionCode || !s.text) return null
  return {
    session: String(s.bill.congress),
    bill_type: type,
    number,
    kind: 'crs_summary',
    version_code: s.versionCode,
    action: s.actionDesc?.trim() || null,
    action_on: s.actionDate ?? null,
    title: null,
    published_at: s.lastSummaryUpdateDate ?? s.updateDate,
    url: `${billPageUrl(s.bill.congress, type, number)}/summary/${s.versionCode}`,
    text_html: s.text,
    as_of: dateOf(s.updateDate)
  }
}

// Database ---------------------------------------------------------------------------

/** Newest update date read from a list so far, or null before the first run. */
export async function readCursor(db: Db, key: string): Promise<string | null> {
  const { rows } = await db.query<{ seen: Date }>(`select seen_update as seen from public.congress_sync where item = $1`, [key])
  return rows[0]?.seen.toISOString() ?? null
}

export async function advanceCursor(db: Db, key: string, seen: string): Promise<void> {
  await db.query(`
    insert into public.congress_sync (item, seen_update) values ($1, $2)
    on conflict (item) do update set seen_update = greatest(congress_sync.seen_update, excluded.seen_update)`,
  [key, seen])
}

/** Records the update date the source reported for each item; newer than loaded means pending. */
export async function markSeen(db: Db, items: { item: string, seen_update: string }[]): Promise<void> {
  const latest = new Map<string, string>()
  for (const i of items) latest.set(i.item, later(latest.get(i.item), i.seen_update)!)
  await db.query(`
    insert into public.congress_sync (item, seen_update)
    select item, seen_update from json_to_recordset($1::json) as x(item text, seen_update timestamptz)
    on conflict (item) do update set seen_update = greatest(congress_sync.seen_update, excluded.seen_update)`,
  [json([...latest].map(([item, seen_update]) => ({ item, seen_update })))])
}

/** Pending items under these prefixes, newest change first. `loaded`: an earlier version is stored. */
export async function pendingItems(db: Db, prefixes: string[]): Promise<{ item: string, titles_count: number | null, loaded: boolean }[]> {
  const { rows } = await db.query<{ item: string, titles_count: number | null, loaded: boolean }>(`
    select item, titles_count, loaded_update is not null as loaded from public.congress_sync
    where item like any($1::text[]) and (loaded_update is null or loaded_update < seen_update)
    order by seen_update desc, item`,
  [prefixes.map(p => `${p}%`)])
  return rows
}

export async function markLoaded(db: Db, items: { item: string, loaded_update: string, titles_count?: number | null }[]): Promise<void> {
  if (!items.length) return
  await db.query(`
    update public.congress_sync s set
      loaded_update = greatest(s.seen_update, x.loaded_update),
      titles_count = coalesce(x.titles_count, s.titles_count)
    from json_to_recordset($1::json) as x(item text, loaded_update timestamptz, titles_count int)
    where s.item = x.item`,
  [json(items)])
}

/** Upserts bills from list rows. Returns rows inserted or changed. */
export async function upsertBills(db: Db, rows: BillRow[]): Promise<number> {
  const unique = [...new Map(rows.map(r => [r.item, r])).values()]
  if (!unique.length) return 0
  const { rowCount } = await db.query(`
    insert into public.bills (jurisdiction, session, bill_type, number, slug, title, introduced_on,
      latest_action, latest_action_on, source_url, as_of)
    select 'us', session, bill_type, number, slug, title, introduced_on, latest_action, latest_action_on, source_url, as_of
    from json_to_recordset($1::json) as x(session text, bill_type text, number int, slug text, title text,
      introduced_on date, latest_action text, latest_action_on date, source_url text, as_of date)
    on conflict (jurisdiction, session, bill_type, number) do update set
      title = excluded.title,
      introduced_on = coalesce(excluded.introduced_on, bills.introduced_on),
      latest_action = excluded.latest_action,
      latest_action_on = excluded.latest_action_on,
      as_of = greatest(bills.as_of, excluded.as_of)
    where (bills.title, bills.introduced_on, bills.latest_action, bills.latest_action_on, bills.as_of)
      is distinct from (excluded.title, coalesce(excluded.introduced_on, bills.introduced_on), excluded.latest_action,
        excluded.latest_action_on, greatest(bills.as_of, excluded.as_of))`,
  [json(unique)])
  await markSeen(db, unique)
  return rowCount ?? 0
}

/** Writes bill details and their CBO estimates. Returns rows written. */
export async function writeBillDetails(db: Db, details: BillDetail[]): Promise<number> {
  const unique = [...new Map(details.map(d => [d.item, d])).values()]
  if (!unique.length) return 0
  await upsertBills(db, unique)
  await db.query(`
    update public.bills b set
      title = x.title,
      short_title = case when x.keep_short_title then b.short_title else x.short_title end,
      sponsor_person_id = (select person_id from public.person_ids where scheme = 'bioguide' and value = x.sponsor_bioguide),
      text_url = x.text_url,
      source_url = x.source_url
    from json_to_recordset($1::json) as x(session text, bill_type text, number int, title text, short_title text,
      keep_short_title boolean, sponsor_bioguide text, text_url text, source_url text)
    where b.jurisdiction = 'us' and b.session = x.session and b.bill_type = x.bill_type and b.number = x.number`,
  [json(unique.map(d => ({ ...d, cbo: undefined, keep_short_title: d.short_title === undefined, short_title: d.short_title ?? null })))])

  // CBO estimates: replace each bill's set with the current one.
  await db.query(`
    delete from public.bill_documents d using public.bills b, json_to_recordset($1::json) as x(session text, bill_type text, number int, urls text[])
    where d.bill_id = b.id and d.kind = 'cbo_estimate'
      and b.jurisdiction = 'us' and b.session = x.session and b.bill_type = x.bill_type and b.number = x.number
      and d.url <> all(x.urls)`,
  [json(unique.map(d => ({ session: d.session, bill_type: d.bill_type, number: d.number, urls: d.cbo.map(c => c.url) })))])
  const docs = await upsertDocuments(db, unique.flatMap(d => d.cbo))

  await markLoaded(db, unique.map(d => ({ item: d.item, loaded_update: d.seen_update, titles_count: d.titles_count })))
  return unique.length + docs.written
}

/** Upserts CRS summaries or CBO estimates for bills already loaded. Returns the bill items of rows whose bill is not loaded (not written). */
export async function upsertDocuments(db: Db, docs: DocumentRow[]): Promise<{ written: number, unmatched: string[] }> {
  const unique = [...new Map(docs.map(d => [`${d.session}/${d.bill_type}/${d.number}/${d.kind}/${d.url}`, d])).values()]
  if (!unique.length) return { written: 0, unmatched: [] }
  const { rowCount } = await db.query(`
    insert into public.bill_documents (bill_id, kind, version_code, action, action_on, title, published_at, url, text_html, as_of)
    select b.id, x.kind, x.version_code, x.action, x.action_on, x.title, x.published_at, x.url, x.text_html, x.as_of
    from json_to_recordset($1::json) as x(session text, bill_type text, number int, kind text, version_code text,
      action text, action_on date, title text, published_at timestamptz, url text, text_html text, as_of date)
    join public.bills b on b.jurisdiction = 'us' and b.session = x.session and b.bill_type = x.bill_type and b.number = x.number
    on conflict (bill_id, kind, url) do update set
      version_code = excluded.version_code, action = excluded.action, action_on = excluded.action_on,
      title = excluded.title, published_at = excluded.published_at, text_html = excluded.text_html,
      as_of = greatest(bill_documents.as_of, excluded.as_of)
    where (bill_documents.version_code, bill_documents.action, bill_documents.action_on, bill_documents.title,
      bill_documents.published_at, bill_documents.text_html)
      is distinct from (excluded.version_code, excluded.action, excluded.action_on, excluded.title,
      excluded.published_at, excluded.text_html)`,
  [json(unique)])
  const { rows } = await db.query<{ item: string }>(`
    select distinct 'bill/' || x.session || '/' || x.bill_type || '/' || x.number as item
    from json_to_recordset($1::json) as x(session text, bill_type text, number int)
    where not exists (select 1 from public.bills b
      where b.jurisdiction = 'us' and b.session = x.session and b.bill_type = x.bill_type and b.number = x.number)`,
  [json(unique)])
  return { written: rowCount ?? 0, unmatched: rows.map(r => r.item) }
}

// Sync -----------------------------------------------------------------------------------

const iso = (ms: number) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z')

/**
 * Window for an incremental list read, newest first: from the cursor (less an
 * overlap) or the Congress's start, to now. Newest first because an item
 * updated while the list is read moves to the front: later pages then repeat
 * an item instead of skipping one.
 */
async function window(db: Db, key: string, congress: number, now: Date) {
  const cursor = await readCursor(db, key)
  const from = cursor ? new Date(cursor).getTime() - OVERLAP_MS : Date.UTC(congressStartYear(congress) - 1, 11, 1)
  return { fromDateTime: iso(from), toDateTime: iso(now.getTime()), sort: 'updateDate desc' }
}

const newest = (dates: string[]) => dates.reduce<string | null>((a, b) => later(a, b), null)

/**
 * Reads the bill list for one Congress from its cursor. The cursor moves only
 * once the whole list is read. Returns rows written; throws BudgetExhausted if
 * cut short.
 */
export async function listBills(db: Db, api: CongressApi, congress: number, now = new Date()): Promise<number> {
  const key = `list:bill/${congress}`
  let written = 0
  let seen: string | null = null
  for await (const page of api.pages<ApiBillListItem>(`bill/${congress}`, 'bills', await window(db, key, congress, now))) {
    written += await upsertBills(db, page.map(toBillRow).filter(r => r !== null))
    seen = later(seen, newest(page.map(b => b.updateDate)))
  }
  if (seen) await advanceCursor(db, key, seen)
  return written
}

/**
 * Reads CRS summaries for one Congress from its cursor. A summary of a bill
 * not loaded yet loads that bill first.
 */
export async function listSummaries(db: Db, api: CongressApi, congress: number, now = new Date()): Promise<{ written: number, unmatched: number }> {
  const key = `list:summaries/${congress}`
  const total = { written: 0, unmatched: 0 }
  let seen: string | null = null
  for await (const page of api.pages<ApiSummary>(`summaries/${congress}`, 'summaries', await window(db, key, congress, now))) {
    const docs = page.map(toCrsDocument).filter(d => d !== null)
    let result = await upsertDocuments(db, docs)
    if (result.unmatched.length) {
      const missing = new Set(result.unmatched)
      total.written += result.written + await ensureBills(db, api, [...missing])
      result = await upsertDocuments(db, docs.filter(d => missing.has(billItem(d.session, d.bill_type, d.number))))
    }
    total.written += result.written
    total.unmatched += result.unmatched.length
    seen = later(seen, newest(page.map(s => s.updateDate)))
  }
  if (seen) await advanceCursor(db, key, seen)
  return total
}

/** Loads bills that something references but no list has delivered yet. Returns rows written. */
export async function ensureBills(db: Db, api: CongressApi, items: string[]): Promise<number> {
  const details: BillDetail[] = []
  for (const item of new Set(items)) {
    try {
      const detail = await fetchBillDetail(api, item, null)
      if (detail) details.push(detail)
    } catch (error) {
      if (error instanceof BudgetExhausted) throw error
      console.warn(`congress-bills: ${item}: ${error instanceof Error ? error.message : error}`)
    }
  }
  return writeBillDetails(db, details)
}

/** Fetches one bill's detail (and titles when needed). */
export async function fetchBillDetail(api: CongressApi, item: string, storedTitles: number | null): Promise<BillDetail | null> {
  const { bill } = await api.get<{ bill: ApiBill }>(item)
  const count = bill.titles?.count ?? 0
  let titles: ApiTitle[] | null = null
  if (mayHaveShortTitle(count) && count !== storedTitles) {
    titles = (await api.get<{ titles: ApiTitle[] }>(`${item}/titles`, { limit: 250 })).titles ?? []
  }
  return toBillDetail(bill, titles)
}

/** Loads pending bill details within the budget. */
export async function loadBillDetails(db: Db, api: CongressApi, congresses: number[], write = plainWrite): Promise<{ written: number, pending: number, failed: number, cutShort: boolean }> {
  const pending = await pendingItems(db, congresses.map(c => `bill/${c}/`))
  let written = 0
  let failed = 0
  let cutShort = false
  for (let start = 0; start < pending.length && !api.exhausted; start += 100) {
    const chunk = pending.slice(start, start + 100)
    const { results, exhausted } = await mapLimit(chunk, CONCURRENCY, async (p) => {
      try {
        return await fetchBillDetail(api, p.item, p.titles_count)
      } catch (error) {
        if (error instanceof BudgetExhausted) throw error
        failed++
        console.warn(`congress-bills: ${p.item}: ${error instanceof Error ? error.message : error}`)
        if (failed > 25) throw new Error(`congress-bills: more than 25 bills failed to load; last: ${p.item}`, { cause: error })
        return null
      }
    })
    written += await write(() => writeBillDetails(db, results.filter(d => d !== null)))
    if (exhausted) {
      cutShort = true
      break
    }
  }
  const left = (await pendingItems(db, congresses.map(c => `bill/${c}/`))).length
  return { written, pending: left, failed, cutShort: cutShort || (api.exhausted && left > 0) }
}

/**
 * The whole bills sync. Stops cleanly when the request budget runs out; the rest
 * waits for the next run. When a list cannot be read the details still load, and
 * the error is thrown at the end, so the job still fails.
 */
export async function syncBills(db: Db, api: CongressApi, congresses: number[], now = new Date(), write = plainWrite): Promise<JobResult> {
  let rows = 0
  const listed = new Set<number>()
  let cutShort = false
  const steps = attempts()
  await steps.run(async () => {
    try {
      for (const c of congresses) {
        rows += await listBills(db, api, c, now)
        listed.add(c)
      }
      // Summaries attach to bills, so only for Congresses whose bill list is fully read.
      for (const c of congresses.filter(c => listed.has(c))) {
        const { written, unmatched } = await listSummaries(db, api, c, now)
        rows += written
        if (unmatched) console.warn(`congress-bills: ${unmatched} CRS summaries for bills Congress.gov did not return (Congress ${c})`)
      }
    } catch (error) {
      if (!(error instanceof BudgetExhausted)) throw error
      cutShort = true
      console.warn(`congress-bills: ${error.message} while reading lists; the rest waits for the next run`)
    }
  })
  await steps.run(async () => {
    const details = await loadBillDetails(db, api, congresses, write)
    rows += details.written
    cutShort ||= details.cutShort
    console.log(`congress-bills: ${api.requests} API requests, ${details.pending} bills awaiting detail, ${details.failed} failed`)
  })
  steps.rethrow()
  // A backlog the next run continues is normal; a run that got nowhere is not.
  if (!rows && cutShort) recordSkip('congress-bills', 'the Congress.gov request budget or hourly limit ran out before anything loaded')

  const { rows: [latest] } = await db.query<{ as_of: string | null }>(
    `select max(as_of)::text as as_of from public.bills where jurisdiction = 'us' and session = any($1::text[])`,
    [congresses.map(String)])
  return { rows, asOf: latest?.as_of ?? null }
}

/** Run order: see ingest/run.ts. After legislators (sponsors are people). */
export const order = 50

/** Reads and stores the lists and details as they arrive, each batch of details in a transaction of its own. */
export async function prepare(db: Db): Promise<JobResult> {
  const write: Write = work => inTransaction(db, work)
  return syncBills(db, CongressApi.fromEnv(), congressNumbers(), new Date(), write)
}

/** Nothing is left to write: prepare stored everything. */
export async function load(_db: Db, stored: JobResult): Promise<JobResult> {
  return stored
}
