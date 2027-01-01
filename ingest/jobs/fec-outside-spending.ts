import { json, type Db, type JobResult } from '../lib/db.ts'
import { download } from '../lib/fetch.ts'
import { FEC_BULK } from '../lib/fec.ts'
import { OpenFecApi, OpenFecBudgetExhausted, type ApiScheduleE } from '../lib/openfec.ts'
import { recordSkip } from '../lib/report.ts'
import { cycles, readCycles } from '../lib/fec-cycles.ts'

// Independent expenditures (FEC Schedule E) for and against House and Senate
// candidates, from two sources:
// - the FEC bulk file independent_expenditure_{cycle}.csv (24- and 48-hour
//   notices), https://www.fec.gov/campaign-finance-data/independent-expenditures-file-description/
// - OpenFEC /v1/schedules/schedule_e/ with is_notice=false (Schedule E of
//   regular reports: Form 3X for committees, Form 5 for other persons).
//
// What the bulk file holds. The FEC describes it as the 24- and 48-hour reports of
// independent expenditures (Schedule E filed on Form 24 by committees, Form 5 by
// other persons); in the 2026 file three quarters of rows arrived within three
// days of dissemination. Filers disclose the same expenditures a second time on
// their next regular report; the FEC does not list regular reports as part of
// this file, and a regular-report copy that does appear with the same
// transaction ID is caught by rule 2. The file keeps every version of an
// amended report, and the same expenditure can be listed again on a later 24-
// or 48-hour report.
//
// Rule for counting each notice once:
// 1. Amendments. An amended report (AMN_IND A1, A2, ...) restates the whole
//    report and names the report it replaces in PREV_FILE_NUM. A report named
//    there by another report in the file is replaced: none of its rows count.
// 2. Repeats. Across the reports left, rows with the same spender, transaction
//    ID, candidate, support/oppose code, amount, expenditure date and
//    dissemination date are one expenditure; the row from the latest report
//    (receipt date, then file number) counts. The transaction ID is part of the
//    match because filers reuse IDs such as "F57.000001" in unrelated reports,
//    and two separate purchases can share an amount and a date.
// Rows that differ in any of those fields count separately.
//
// Regular reports. Every independent expenditure is itemized on the filer's next
// regular report, including those already disclosed on a 24- or 48-hour notice,
// and some appear only there (below the notice thresholds, or outside the notice
// windows). Regular-report rows are read with most_recent=true (the latest
// version of each report) and checked again with rule 1. Memo entries
// (memo code X) are not counted, as in OpenFEC's own totals.
//
// Rule for counting a notice and its regular-report copy once: the regular-report
// row counts and the notice is dropped when, for the same spender, candidate and
// support/oppose code,
// 3. the regular row has the notice's own filing and transaction ID (the bulk file
//    held a regular-report row), or
// 4. the regular row has the notice's transaction ID and the same amount or the
//    same date (dissemination or expenditure date), or
// 5. the regular row has the notice's amount and the same date.
// Each regular row stands in for at most one notice, so two equal purchases on
// one day stay two expenditures. Tier 4 is tried for every notice before tier 5.
// A notice with no match is kept: the regular report covering it may not be
// filed yet. Kept notices dated on or before the spender's latest regular-report
// row are counted and logged, since those may be restated with another amount.
//
// Also not counted, each with its own skip count:
// - rows without a House or Senate candidate ID (presidential, or blank),
// - rows without an S or O code, or with an amount that is not a number,
// - spenders missing from public.committees, which the fec-committees job fills
//   from the FEC committee master file for the same cycles. Of the 13 filers in
//   the 2024 and 2026 files that are absent from the master file, 10 reported
//   single amounts of $1 million to $9.8 billion under names such as "WARREN
//   BUFFET"; the other 3 reported $250,000 or less,
// - candidates with no person_ids row of scheme 'fec_candidate'.
//
// Without API_DATA_GOV_KEY the job loads the notices alone. When the request
// budget or OpenFEC's limit runs out partway, the regular rows read so far are
// used (each still replaces its notice, so nothing is counted twice) and the
// cycle is logged as incomplete.
// Either way the missing rows are recorded as a skip, which fails the run: the
// next run reads them from the start, so it does not make up for the gap.

/** The file starts with the 2010 cycle. */
export const FIRST_CYCLE = 2010

/** e.g. ieUrl(2026) -> .../2026/independent_expenditure_2026.csv */
export function ieUrl(cycle: number): string {
  return `${FEC_BULK}/${cycle}/independent_expenditure_${cycle}.csv`
}

export const IE_COLUMNS = [
  'cand_id', 'cand_name', 'spe_id', 'spe_nam', 'ele_type', 'can_office_state', 'can_office_dis', 'can_office',
  'cand_pty_aff', 'exp_amo', 'exp_date', 'agg_amo', 'sup_opp', 'pur', 'pay', 'file_num', 'amndt_ind', 'tran_id',
  'image_num', 'receipt_dat', 'fec_election_yr', 'prev_file_num', 'dissem_dt'
] as const

type IeRow = Record<(typeof IE_COLUMNS)[number], string | null>

/** RFC 4180 CSV: quoted fields may hold commas, doubled quotes and line breaks. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i++
        } else {
          quoted = false
        }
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
      if (row.length > 1 || row[0] !== '') rows.push(row)
      row = []
      field = ''
    } else {
      field += ch
    }
  }
  row.push(field)
  if (row.length > 1 || row[0] !== '') rows.push(row)
  return rows
}

/** Rows keyed by the file's own header names (lowercase). Empty fields become null. */
export function parseIeCsv(text: string): IeRow[] {
  const [header, ...body] = parseCsv(text)
  if (!header) return []
  const index = header.map(h => h.trim().toLowerCase())
  const missing = IE_COLUMNS.filter(c => !index.includes(c))
  if (missing.length) throw new Error(`Independent expenditure file is missing columns: ${missing.join(', ')}`)
  return body.map((fields) => {
    const row = {} as IeRow
    for (const name of IE_COLUMNS) {
      const value = fields[index.indexOf(name)]?.trim()
      row[name] = value ? value : null
    }
    return row
  })
}

const MONTHS: Record<string, string> = {
  JAN: '01', FEB: '02', MAR: '03', APR: '04', MAY: '05', JUN: '06',
  JUL: '07', AUG: '08', SEP: '09', OCT: '10', NOV: '11', DEC: '12'
}

/** FEC dates as YYYY-MM-DD: "16-MAY-26", "05/16/2026" or "2026-05-16". Two-digit years 70-99 are 19xx. */
export function fecDate(v: string | null): string | null {
  if (!v) return null
  let y: string, m: string | undefined, d: string
  let match = /^(\d{1,2})-([A-Za-z]{3})-(\d{2}|\d{4})$/.exec(v)
  if (match) {
    d = match[1]!
    m = MONTHS[match[2]!.toUpperCase()]
    y = match[3]!.length === 2 ? `${Number(match[3]) < 70 ? '20' : '19'}${match[3]}` : match[3]!
  } else if ((match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v))) {
    m = match[1]!.padStart(2, '0')
    d = match[2]!
    y = match[3]!
  } else if ((match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v))) {
    y = match[1]!
    m = match[2]!
    d = match[3]!
  } else {
    return null
  }
  if (!m) return null
  const iso = `${y}-${m}-${d.padStart(2, '0')}`
  const date = new Date(`${iso}T00:00:00Z`)
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso ? null : iso
}

/** Largest amount public.usd (numeric(14, 2)) holds, exclusive. */
const USD_LIMIT = 1e12

/** A dollar amount as a string with two decimals, or null. The file writes 0.5 as ".5". */
export function money(v: string | null): string | null {
  if (!v || !/^-?(\d+(\.\d*)?|\.\d+)$/.test(v)) return null
  const n = Number(v)
  return Math.abs(n) < USD_LIMIT ? n.toFixed(2) : null
}

export interface ExpenditureRecord {
  spender_fec_id: string
  cand_id: string
  stance: 'supports' | 'opposes'
  amount: string
  spent_on: string | null
  disseminated_on: string | null
  purpose: string | null
  payee: string | null
  /** FEC file number of the report. */
  filing_id: string
  tran_id: string
  /**
   * `${filing_id}:${tran_id}`, unique in the file. A regular-report row whose
   * transaction ID is missing or repeated in its report uses `${filing_id}:sub${sub_id}`.
   */
  source_txn_id: string
  received_on: string | null
  /** 24/48-hour notice (bulk file) or regular report (OpenFEC). */
  report_kind: 'notice' | 'regular'
  image_number: string | null
}

export const SKIP_REASONS = [
  'not House or Senate', 'no support/oppose code', 'amount not a number', 'no filing or transaction ID',
  'replaced by amendment', 'repeated in a later report', 'memo entry', 'notice in regular-report feed',
  'notice on a regular report (same row)', 'notice on a regular report (transaction ID)',
  'notice on a regular report (amount and date)', 'spender not in committees', 'unknown candidate'
] as const

export type SkipReason = (typeof SKIP_REASONS)[number]

export type Skipped = Partial<Record<SkipReason, number>>

const STANCES: Record<string, 'supports' | 'opposes'> = { S: 'supports', O: 'opposes' }

const CANDIDATE_ID = /^[HS][0-9][A-Z]{2}[0-9]{5}$/

const bySourceId = (a: ExpenditureRecord, b: ExpenditureRecord) => a.source_txn_id.localeCompare(b.source_txn_id)

const skip = (skipped: Skipped, reason: SkipReason, n = 1) => {
  if (n > 0) skipped[reason] = (skipped[reason] ?? 0) + n
}

/** Reports that another report in the file names as the one it amends. */
export function replacedFilings(rows: Pick<IeRow, 'prev_file_num'>[]): Set<string> {
  return new Set(rows.map(r => r.prev_file_num).filter((v): v is string => !!v))
}

/** Keeps one row per expenditure, from the latest report. See rule 2 at the top of this file. */
export function dropRepeats(records: ExpenditureRecord[]): ExpenditureRecord[] {
  const latest = new Map<string, ExpenditureRecord>()
  const newer = (a: ExpenditureRecord, b: ExpenditureRecord) => {
    const [ra, rb] = [a.received_on ?? '', b.received_on ?? '']
    return ra !== rb ? ra > rb : Number(a.filing_id) > Number(b.filing_id)
  }
  for (const r of records) {
    const key = [r.spender_fec_id, r.tran_id, r.cand_id, r.stance, r.amount, r.spent_on, r.disseminated_on].join('|')
    const seen = latest.get(key)
    if (!seen || newer(r, seen)) latest.set(key, r)
  }
  return [...latest.values()]
}

/** Parses the bulk file and applies the counting rule. Skip counts are added to `skipped`. */
export function toExpenditures(text: string, skipped: Skipped = {}): ExpenditureRecord[] {
  const rows = parseIeCsv(text)
  const replaced = replacedFilings(rows)
  const records: ExpenditureRecord[] = []
  for (const r of rows) {
    const candId = r.cand_id?.toUpperCase() ?? null
    const stance = STANCES[r.sup_opp?.toUpperCase() ?? '']
    const amount = money(r.exp_amo)
    if (!candId || !CANDIDATE_ID.test(candId)) skip(skipped, 'not House or Senate')
    else if (!stance) skip(skipped, 'no support/oppose code')
    else if (amount === null) skip(skipped, 'amount not a number')
    else if (!r.file_num || !r.tran_id || !r.spe_id) skip(skipped, 'no filing or transaction ID')
    else if (replaced.has(r.file_num)) skip(skipped, 'replaced by amendment')
    else {
      records.push({
        spender_fec_id: r.spe_id.toUpperCase(),
        cand_id: candId,
        stance,
        amount,
        spent_on: fecDate(r.exp_date),
        disseminated_on: fecDate(r.dissem_dt),
        purpose: r.pur,
        payee: r.pay,
        filing_id: r.file_num,
        tran_id: r.tran_id,
        source_txn_id: `${r.file_num}:${r.tran_id}`,
        received_on: fecDate(r.receipt_dat),
        report_kind: 'notice',
        image_number: r.image_num
      })
    }
  }
  const kept = dropRepeats(records)
  skip(skipped, 'repeated in a later report', records.length - kept.length)
  return kept.sort(bySourceId)
}

/** OpenFEC dates: "2026-10-02" or "2026-10-02T00:00:00". */
const apiDate = (v: string | null | undefined) => (v ? fecDate(v.slice(0, 10)) : null)

const text = (v: string | null | undefined) => (v?.trim() ? v.trim() : null)

/**
 * Maps OpenFEC Schedule E rows from regular reports to records. Skips notices,
 * memo entries, rows outside House and Senate races, and rows of a report that
 * another row names as the one it amends (rule 1).
 */
export function toRegularExpenditures(rows: ApiScheduleE[], skipped: Skipped = {}): ExpenditureRecord[] {
  const replaced = new Set(rows.map(r => r.previous_file_number).filter(v => v != null).map(String))
  const kept: (Omit<ExpenditureRecord, 'source_txn_id'> & { sub_id: string })[] = []
  for (const r of rows) {
    const candId = text(r.candidate_id)?.toUpperCase() ?? null
    const stance = STANCES[text(r.support_oppose_indicator)?.toUpperCase() ?? '']
    const amount = r.expenditure_amount == null ? null : money(String(r.expenditure_amount))
    const fileNum = r.file_number == null ? null : String(r.file_number)
    const spender = text(r.committee_id)?.toUpperCase() ?? null
    if (r.is_notice) skip(skipped, 'notice in regular-report feed')
    else if (text(r.memo_code)?.toUpperCase() === 'X') skip(skipped, 'memo entry')
    else if (!candId || !CANDIDATE_ID.test(candId)) skip(skipped, 'not House or Senate')
    else if (!stance) skip(skipped, 'no support/oppose code')
    else if (amount === null) skip(skipped, 'amount not a number')
    else if (!fileNum || !spender || !text(r.sub_id)) skip(skipped, 'no filing or transaction ID')
    else if (r.most_recent === false || replaced.has(fileNum)) skip(skipped, 'replaced by amendment')
    else {
      kept.push({
        spender_fec_id: spender,
        cand_id: candId,
        stance,
        amount,
        spent_on: apiDate(r.expenditure_date),
        disseminated_on: apiDate(r.dissemination_date),
        purpose: text(r.expenditure_description),
        payee: text(r.payee_name),
        filing_id: fileNum,
        tran_id: text(r.transaction_id) ?? '',
        received_on: apiDate(r.filing_date),
        report_kind: 'regular',
        image_number: text(r.image_number),
        sub_id: text(r.sub_id)!
      })
    }
  }
  const uses = new Map<string, number>()
  for (const r of kept) uses.set(`${r.filing_id}:${r.tran_id}`, (uses.get(`${r.filing_id}:${r.tran_id}`) ?? 0) + 1)
  return kept.map(({ sub_id, ...r }) => {
    const id = `${r.filing_id}:${r.tran_id}`
    return { ...r, source_txn_id: r.tran_id && uses.get(id) === 1 ? id : `${r.filing_id}:sub${sub_id}` }
  }).sort(bySourceId)
}

const dates = (r: ExpenditureRecord) => [r.disseminated_on, r.spent_on].filter((d): d is string => !!d)

/** True when the two rows share a dissemination or expenditure date, in either field. */
const sameDay = (a: ExpenditureRecord, b: ExpenditureRecord) => dates(a).some(d => dates(b).includes(d))

export interface Merged {
  records: ExpenditureRecord[]
  /** Kept notices dated on or before their spender's latest regular-report row. */
  unmatchedCovered: number
}

/**
 * Combines notices and regular-report rows, dropping each notice that a regular
 * row restates (rules 3 to 5 at the top of this file). Skip counts are added to `skipped`.
 */
export function mergeRegular(notices: ExpenditureRecord[], regular: ExpenditureRecord[], skipped: Skipped = {}): Merged {
  const regularIds = new Set(regular.map(r => r.source_txn_id))
  const bucket = (r: ExpenditureRecord) => [r.spender_fec_id, r.cand_id, r.stance].join('|')
  const open = new Map<string, ExpenditureRecord[]>()
  for (const r of [...regular].sort(bySourceId)) {
    const list = open.get(bucket(r))
    if (list) list.push(r)
    else open.set(bucket(r), [r])
  }
  const take = (n: ExpenditureRecord, test: (r: ExpenditureRecord) => boolean) => {
    const list = open.get(bucket(n))
    const i = list?.findIndex(test) ?? -1
    if (i < 0) return false
    list!.splice(i, 1)
    return true
  }

  let left: ExpenditureRecord[] = []
  for (const n of [...notices].sort(bySourceId)) {
    if (regularIds.has(n.source_txn_id)) {
      skip(skipped, 'notice on a regular report (same row)')
      take(n, r => r.source_txn_id === n.source_txn_id)
    } else {
      left.push(n)
    }
  }
  left = left.filter((n) => {
    const hit = !!n.tran_id && take(n, r => r.tran_id === n.tran_id && (r.amount === n.amount || sameDay(n, r)))
    if (hit) skip(skipped, 'notice on a regular report (transaction ID)')
    return !hit
  })
  left = left.filter((n) => {
    const hit = take(n, r => r.amount === n.amount && sameDay(n, r))
    if (hit) skip(skipped, 'notice on a regular report (amount and date)')
    return !hit
  })

  const latest = new Map<string, string>()
  for (const r of regular) {
    for (const d of dates(r)) if (d > (latest.get(r.spender_fec_id) ?? '')) latest.set(r.spender_fec_id, d)
  }
  const unmatchedCovered = left.filter((n) => {
    const through = latest.get(n.spender_fec_id)
    return !!through && dates(n).some(d => d <= through)
  }).length

  return { records: [...left, ...regular].sort(bySourceId), unmatchedCovered }
}

/**
 * Search filters for regular-report Schedule E rows of one cycle. Sorted by
 * expenditure date ascending: OpenFEC's keyset cursor puts rows without a date
 * last and pages through them with sort_null_only (descending order does not).
 * No candidate_office filter, since that field can be blank on a row with a House
 * or Senate candidate ID; toRegularExpenditures checks the ID instead.
 */
export const regularParams = (cycle: number) => ({
  cycle,
  is_notice: false,
  most_recent: true,
  sort: 'expenditure_date'
})

/**
 * Reads one cycle's regular-report Schedule E rows. Stops early, with
 * `complete` false, when the request budget or OpenFEC's request limit runs out.
 */
export async function fetchRegular(api: OpenFecApi, cycle: number): Promise<{ rows: ApiScheduleE[], complete: boolean }> {
  const rows: ApiScheduleE[] = []
  try {
    for await (const page of api.seek<ApiScheduleE>('schedules/schedule_e/', regularParams(cycle))) rows.push(...page)
    return { rows, complete: true }
  } catch (error) {
    if (error instanceof OpenFecBudgetExhausted) return { rows, complete: false }
    throw error
  }
}

const CHUNK = 5000

/**
 * Replaces one cycle's outside_spending rows. Spenders are matched by FEC ID in
 * public.committees and candidates by person_ids scheme 'fec_candidate'; rows
 * without a match are skipped and counted. Each row's as_of is the data date of
 * its source: `asOf` for notices (the bulk file's date), `regularAsOf` for
 * regular-report rows (the day OpenFEC was read). Returns rows written.
 */
export async function loadOutsideSpending(
  db: Db, cycle: number, records: ExpenditureRecord[], asOf: string, skipped: Skipped = {}, regularAsOf = asOf
): Promise<number> {
  const spenderIds = [...new Set(records.map(r => r.spender_fec_id))]
  const candIds = [...new Set(records.map(r => r.cand_id))]
  const committees = new Map((await db.query<{ fec_id: string, id: string }>(
    `select fec_id, id from public.committees where fec_id = any($1)`, [spenderIds])).rows.map(r => [r.fec_id, r.id]))
  const people = new Map((await db.query<{ value: string, person_id: string }>(
    `select value, person_id from public.person_ids where scheme = 'fec_candidate' and value = any($1)`, [candIds]))
    .rows.map(r => [r.value, r.person_id]))

  const withSpender = records.filter(r => committees.has(r.spender_fec_id))
  // A missing committees load would otherwise wipe the cycle. Fail and keep the old rows.
  if (records.length > 0 && withSpender.length < records.length / 2) {
    throw new Error(`fec-outside-spending ${cycle}: ${records.length - withSpender.length} of ${records.length} rows have a spender missing from public.committees; run fec-committees first`)
  }
  skip(skipped, 'spender not in committees', records.length - withSpender.length)
  const rows = withSpender
    .filter(r => people.has(r.cand_id))
    .map(r => ({
      cycle,
      spender_committee_id: committees.get(r.spender_fec_id),
      candidate_person_id: people.get(r.cand_id),
      stance: r.stance,
      amount: r.amount,
      spent_on: r.spent_on,
      disseminated_on: r.disseminated_on,
      purpose: r.purpose,
      payee: r.payee,
      filing_id: r.filing_id,
      source_txn_id: r.source_txn_id,
      report_kind: r.report_kind,
      image_number: r.image_number,
      as_of: r.report_kind === 'regular' ? regularAsOf : asOf
    }))
  skip(skipped, 'unknown candidate', withSpender.length - rows.length)

  await db.query(`delete from public.outside_spending where cycle = $1`, [cycle])
  for (let i = 0; i < rows.length; i += CHUNK) {
    await db.query(`
      insert into public.outside_spending (cycle, spender_committee_id, candidate_person_id, stance, amount,
        spent_on, disseminated_on, purpose, payee, filing_id, source_txn_id, report_kind, image_number, as_of)
      select cycle, spender_committee_id, candidate_person_id, stance, amount,
        spent_on, disseminated_on, purpose, payee, filing_id, source_txn_id, report_kind, image_number, as_of
      from json_to_recordset($1::json) as x(cycle int, spender_committee_id uuid, candidate_person_id uuid,
        stance text, amount numeric, spent_on date, disseminated_on date, purpose text, payee text,
        filing_id text, source_txn_id text, report_kind text, image_number text, as_of date)`,
    [json(rows.slice(i, i + CHUNK))])
  }
  return rows.length
}

// The latest filing among a group's rows: FEC file numbers grow over time.
const LATEST_FILING = `(array_agg(filing_id order by length(filing_id) desc, filing_id desc))[1]`

/**
 * Rebuilds one cycle's outside-spending rollups from public.outside_spending.
 * Supports and opposes stay in separate columns. In recipient_cycle_totals only
 * the outside_* columns are written; people with no rows this cycle get zeros
 * dated `asOf`. Returns rows written.
 */
export async function rollUpOutsideSpending(db: Db, cycle: number, asOf: string): Promise<number> {
  await db.query(`delete from public.recipient_spender_totals where cycle = $1 and jurisdiction = 'us'`, [cycle])
  const spender = await db.query(`
    insert into public.recipient_spender_totals (person_id, committee_id, cycle, supports, supports_count,
      opposes, opposes_count, as_of, source_filing_id)
    select candidate_person_id, spender_committee_id, cycle,
      coalesce(sum(amount) filter (where stance = 'supports'), 0), count(*) filter (where stance = 'supports'),
      coalesce(sum(amount) filter (where stance = 'opposes'), 0), count(*) filter (where stance = 'opposes'),
      max(as_of), ${LATEST_FILING}
    from public.outside_spending where cycle = $1
    group by candidate_person_id, spender_committee_id, cycle`, [cycle])

  const totals = await db.query(`
    insert into public.recipient_cycle_totals (person_id, cycle, outside_support, outside_support_count,
      outside_oppose, outside_oppose_count, outside_as_of, outside_filing_id)
    select candidate_person_id, cycle,
      coalesce(sum(amount) filter (where stance = 'supports'), 0), count(*) filter (where stance = 'supports'),
      coalesce(sum(amount) filter (where stance = 'opposes'), 0), count(*) filter (where stance = 'opposes'),
      max(as_of), ${LATEST_FILING}
    from public.outside_spending where cycle = $1
    group by candidate_person_id, cycle
    on conflict (person_id, cycle, jurisdiction) do update set
      outside_support = excluded.outside_support, outside_support_count = excluded.outside_support_count,
      outside_oppose = excluded.outside_oppose, outside_oppose_count = excluded.outside_oppose_count,
      outside_as_of = excluded.outside_as_of, outside_filing_id = excluded.outside_filing_id`, [cycle])

  const zeroed = await db.query(`
    update public.recipient_cycle_totals t set
      outside_support = 0, outside_support_count = 0, outside_oppose = 0, outside_oppose_count = 0,
      outside_as_of = $2, outside_filing_id = null
    where t.cycle = $1 and t.jurisdiction = 'us'
      and not exists (select 1 from public.outside_spending o where o.cycle = $1 and o.candidate_person_id = t.person_id)
      and (t.outside_as_of is distinct from $2 or t.outside_support_count <> 0 or t.outside_oppose_count <> 0)`,
  [cycle, asOf])

  return (spender.rowCount ?? 0) + (totals.rowCount ?? 0) + (zeroed.rowCount ?? 0)
}

/** Run order: see ingest/run.ts. After legislators, candidates and fec-committees. */
export const order = 40

const today = () => new Date().toISOString().slice(0, 10)

export interface CycleData {
  records: ExpenditureRecord[]
  /** Date of the bulk notice file. */
  asOf: string
  /** Day the regular-report rows were read, or null when none were read. */
  regularAsOf: string | null
  skipped: Skipped
  /** Log lines about the regular-report read. */
  notes: string[]
}

/**
 * Downloads and merges one cycle's notices and regular-report rows. Makes no
 * database calls, so it can run before the job's transaction opens.
 */
export async function fetchCycle(cycle: number, api: OpenFecApi): Promise<CycleData> {
  const file = await download(ieUrl(cycle))
  const skipped: Skipped = {}
  const notices = toExpenditures(new TextDecoder('utf-8').decode(file.body), skipped)
  if (!api.key) {
    recordSkip('fec-outside-spending', `${cycle}: API_DATA_GOV_KEY is not set; regular-report rows not loaded`)
    return {
      records: notices, asOf: file.asOf, regularAsOf: null, skipped,
      notes: ['regular-report rows skipped: API_DATA_GOV_KEY is not set; notices only']
    }
  }
  const requestsBefore = api.requests
  const { rows, complete } = await fetchRegular(api, cycle)
  const regularAsOf = today()
  const regular = toRegularExpenditures(rows, skipped)
  const { records, unmatchedCovered } = mergeRegular(notices, regular, skipped)
  const notes = [`${regular.length} regular-report rows read in ${api.requests - requestsBefore} OpenFEC requests`]
  if (!complete) {
    recordSkip('fec-outside-spending', `${cycle}: the OpenFEC request budget or limit ran out; only part of the regular-report rows loaded`)
    notes.push(`regular-report rows INCOMPLETE: request budget or limit reached; notices without a regular copy read are kept`)
  }
  if (unmatchedCovered) notes.push(`${unmatchedCovered} notices kept with no regular-report copy, dated on or before their spender's latest regular-report row`)
  return { records, asOf: file.asOf, regularAsOf, skipped, notes }
}

/** Downloads every cycle's notices and regular-report rows, with no transaction open (see PhasedJob in lib/db.ts). */
export function prepare(db: Db): Promise<Array<{ cycle: number, data: CycleData }>> {
  const api = OpenFecApi.fromEnv()
  const wanted = cycles().filter((cycle) => {
    if (cycle < FIRST_CYCLE) console.log(`fec-outside-spending ${cycle}: skipped, the FEC file starts with ${FIRST_CYCLE}`)
    return cycle >= FIRST_CYCLE
  })
  return readCycles(db, {
    source: 'fec-outside-spending',
    stored: 'select from public.outside_spending where cycle = $1',
    read: async cycle => ({ cycle, data: await fetchCycle(cycle, api) })
  }, wanted)
}

export async function load(db: Db, prepared: Awaited<ReturnType<typeof prepare>>): Promise<JobResult> {
  let rows = 0
  let asOf: string | null = null
  for (const { cycle, data } of prepared) {
    const cycleAsOf = data.regularAsOf && data.regularAsOf > data.asOf ? data.regularAsOf : data.asOf
    const loaded = await loadOutsideSpending(db, cycle, data.records, data.asOf, data.skipped, data.regularAsOf ?? data.asOf)
    rows += loaded + await rollUpOutsideSpending(db, cycle, cycleAsOf)
    const kinds = data.records.reduce((n, r) => n + (r.report_kind === 'regular' ? 1 : 0), 0)
    const skips = Object.entries(data.skipped).map(([reason, n]) => `${reason} ${n}`).join(', ')
    console.log(`fec-outside-spending ${cycle}: ${loaded} expenditures loaded (${data.records.length - kinds} notices, ${kinds} regular-report rows before spender and candidate matching); skipped: ${skips || 'none'}`)
    for (const note of data.notes) console.log(`fec-outside-spending ${cycle}: ${note}`)
    if (!asOf || cycleAsOf > asOf) asOf = cycleAsOf
  }
  return { rows, asOf }
}
