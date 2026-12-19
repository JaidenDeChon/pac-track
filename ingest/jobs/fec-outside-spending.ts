import { json, type Db, type JobResult } from '../lib/db.ts'
import { download } from '../lib/fetch.ts'
import { FEC_BULK } from '../lib/fec.ts'
import { cycles } from './fec-committees.ts'

// Independent expenditures (FEC Schedule E) for and against House and Senate
// candidates, from the FEC bulk file independent_expenditure_{cycle}.csv.
// https://www.fec.gov/campaign-finance-data/independent-expenditures-file-description/
//
// What the file holds. The FEC describes it as the 24- and 48-hour reports of
// independent expenditures (Schedule E filed on Form 24 by committees, Form 5 by
// other persons); in the 2026 file three quarters of rows arrived within three
// days of dissemination. Filers disclose the same expenditures a second time on
// their next regular report; the FEC does not list regular reports as part of
// this file, and a regular-report copy that does appear with the same
// transaction ID is caught by rule 2. The file keeps every version of an
// amended report, and the same expenditure can be listed again on a later 24-
// or 48-hour report.
//
// Rule for counting each expenditure once:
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
// Also not counted, each with its own skip count:
// - rows without a House or Senate candidate ID (presidential, or blank),
// - rows without an S or O code, or with an amount that is not a number,
// - spenders missing from public.committees, which the fec-committees job fills
//   from the FEC committee master file for the same cycles. Of the 13 filers in
//   the 2024 and 2026 files that are absent from the master file, 10 reported
//   single amounts of $1 million to $9.8 billion under names such as "WARREN
//   BUFFET"; the other 3 reported $250,000 or less,
// - candidates with no person_ids row of scheme 'fec_candidate'.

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
  /** `${filing_id}:${tran_id}`, unique in the file. */
  source_txn_id: string
  received_on: string | null
}

export const SKIP_REASONS = [
  'not House or Senate', 'no support/oppose code', 'amount not a number', 'no filing or transaction ID',
  'replaced by amendment', 'repeated in a later report', 'spender not in committees', 'unknown candidate'
] as const

export type SkipReason = (typeof SKIP_REASONS)[number]

export type Skipped = Partial<Record<SkipReason, number>>

const STANCES: Record<string, 'supports' | 'opposes'> = { S: 'supports', O: 'opposes' }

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
    if (!candId || !/^[HS][0-9][A-Z]{2}[0-9]{5}$/.test(candId)) skip(skipped, 'not House or Senate')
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
        received_on: fecDate(r.receipt_dat)
      })
    }
  }
  const kept = dropRepeats(records)
  skip(skipped, 'repeated in a later report', records.length - kept.length)
  return kept.sort((a, b) => a.source_txn_id.localeCompare(b.source_txn_id))
}

const CHUNK = 5000

/**
 * Replaces one cycle's outside_spending rows. Spenders are matched by FEC ID in
 * public.committees and candidates by person_ids scheme 'fec_candidate'; rows
 * without a match are skipped and counted. Returns rows written.
 */
export async function loadOutsideSpending(
  db: Db, cycle: number, records: ExpenditureRecord[], asOf: string, skipped: Skipped = {}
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
      as_of: asOf
    }))
  skip(skipped, 'unknown candidate', withSpender.length - rows.length)

  await db.query(`delete from public.outside_spending where cycle = $1`, [cycle])
  for (let i = 0; i < rows.length; i += CHUNK) {
    await db.query(`
      insert into public.outside_spending (cycle, spender_committee_id, candidate_person_id, stance, amount,
        spent_on, disseminated_on, purpose, payee, filing_id, source_txn_id, as_of)
      select cycle, spender_committee_id, candidate_person_id, stance, amount,
        spent_on, disseminated_on, purpose, payee, filing_id, source_txn_id, as_of
      from json_to_recordset($1::json) as x(cycle int, spender_committee_id uuid, candidate_person_id uuid,
        stance text, amount numeric, spent_on date, disseminated_on date, purpose text, payee text,
        filing_id text, source_txn_id text, as_of date)`,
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

/** Downloads and parses every cycle's file, with no transaction open (see PhasedJob in lib/db.ts). */
export async function prepare() {
  const files = []
  for (const cycle of cycles()) {
    if (cycle < FIRST_CYCLE) {
      console.log(`fec-outside-spending ${cycle}: skipped, the FEC file starts with ${FIRST_CYCLE}`)
      continue
    }
    const file = await download(ieUrl(cycle))
    const skipped: Skipped = {}
    const records = toExpenditures(new TextDecoder('utf-8').decode(file.body), skipped)
    files.push({ cycle, file: { asOf: file.asOf }, records, skipped })
  }
  return files
}

export async function load(db: Db, files: Awaited<ReturnType<typeof prepare>>): Promise<JobResult> {
  let rows = 0
  let asOf: string | null = null
  for (const { cycle, file, records, skipped } of files) {
    const loaded = await loadOutsideSpending(db, cycle, records, file.asOf, skipped)
    rows += loaded + await rollUpOutsideSpending(db, cycle, file.asOf)
    const skips = Object.entries(skipped).map(([reason, n]) => `${reason} ${n}`).join(', ')
    console.log(`fec-outside-spending ${cycle}: ${loaded} expenditures loaded; skipped: ${skips || 'none'}`)
    if (!asOf || file.asOf > asOf) asOf = file.asOf
  }
  return { rows, asOf }
}
