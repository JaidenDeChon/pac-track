// FEC candidate summary file (weball{yy}, "all candidates"): one row per
// candidate with the totals of their campaign committees' reports for the
// two-year period, as the FEC computes them, through the coverage end date.
// https://www.fec.gov/campaign-finance-data/all-candidates-file-description/
//
// webl{yy} ("current campaigns for House and Senate") has the same columns and,
// for every candidate in it, the same row as weball, so only weball is read.
//
// These are the campaign's own figures, loaded as their own columns of
// public.fec_candidate_summaries. They are shown beside the itemized rollups
// of fec-contributions and never added to them or subtracted from them:
//
// - individual_contributions (TTL_INDIV_CONTRIB, Form 3 line 11a) is all
//   individual money the campaign received: itemized, unitemized and earmarked,
//   before refunds (individual_refunds). The file has no itemized/unitemized
//   split, and "this total minus the itemized rows" is not a reported number:
//   the itemized rollups are de-duplicated, net of refunds, and can cover
//   reports past the summary's coverage end, so the difference would mix
//   two sources' netting and dates. Unitemized money is therefore not derived.
// - committee_contributions (OTHER_POL_CMTE_CONTRIB, line 11c) and
//   party_contributions (POL_PTY_CONTRIB, line 11b) are the campaign's
//   receipts from committees. The direct_pac and direct_party rollups come from
//   the giving committees' reports (pas2) and differ by timing and reporting.
// - transfers_from_authorized (TRANS_FROM_AUTH, line 12) includes transfers
//   from joint fundraising committees.
//
// The committee summary file (webk{yy}, "PAC summary") has the same totals for
// PACs, party committees and other committees that are not one candidate's
// campaign. Only total receipts and the coverage end are kept, in
// public.fec_committee_summaries: donor pages show them beside the itemized
// "Funded by" lists, because gifts too small to itemize and reports the FEC has
// not itemized yet are in this total and in no list.
// https://www.fec.gov/campaign-finance-data/pac-and-party-summary-file-description/
//
// The files name no filing: the source of every figure is the summary file
// itself (source_file, e.g. weball26), with its date (as_of) and coverage end.
import { json, type Db, type JobResult } from '../lib/db.ts'
import { download } from '../lib/fetch.ts'
import { bulkUrl, parsePipe, unzipText } from '../lib/fec.ts'
import { readCycles } from '../lib/fec-cycles.ts'

/** Run order: see ingest/run.ts. Needs people (fec-candidates). */
export const order = 35

// https://www.fec.gov/campaign-finance-data/all-candidates-file-description/
export const WEBALL_COLUMNS = [
  'CAND_ID', 'CAND_NAME', 'CAND_ICI', 'PTY_CD', 'CAND_PTY_AFFILIATION', 'TTL_RECEIPTS', 'TRANS_FROM_AUTH',
  'TTL_DISB', 'TRANS_TO_AUTH', 'COH_BOP', 'COH_COP', 'CAND_CONTRIB', 'CAND_LOANS', 'OTHER_LOANS',
  'CAND_LOAN_REPAY', 'OTHER_LOAN_REPAY', 'DEBTS_OWED_BY', 'TTL_INDIV_CONTRIB', 'CAND_OFFICE_ST',
  'CAND_OFFICE_DISTRICT', 'SPEC_ELECTION', 'PRIM_ELECTION', 'RUN_ELECTION', 'GEN_ELECTION',
  'GEN_ELECTION_PRECENT', 'OTHER_POL_CMTE_CONTRIB', 'POL_PTY_CONTRIB', 'CVG_END_DT', 'INDIV_REFUNDS', 'CMTE_REFUNDS'
] as const

type Column = typeof WEBALL_COLUMNS[number]

/** Money columns: table column <- file column. */
export const AMOUNTS = {
  receipts: 'TTL_RECEIPTS',
  individual_contributions: 'TTL_INDIV_CONTRIB',
  committee_contributions: 'OTHER_POL_CMTE_CONTRIB',
  party_contributions: 'POL_PTY_CONTRIB',
  candidate_contributions: 'CAND_CONTRIB',
  candidate_loans: 'CAND_LOANS',
  other_loans: 'OTHER_LOANS',
  candidate_loan_repayments: 'CAND_LOAN_REPAY',
  other_loan_repayments: 'OTHER_LOAN_REPAY',
  transfers_from_authorized: 'TRANS_FROM_AUTH',
  transfers_to_authorized: 'TRANS_TO_AUTH',
  individual_refunds: 'INDIV_REFUNDS',
  committee_refunds: 'CMTE_REFUNDS',
  disbursements: 'TTL_DISB',
  cash_start: 'COH_BOP',
  cash_end: 'COH_COP',
  debts: 'DEBTS_OWED_BY'
} as const satisfies Record<string, Column>

// https://www.fec.gov/campaign-finance-data/pac-and-party-summary-file-description/
export const WEBK_COLUMNS = [
  'CMTE_ID', 'CMTE_NM', 'CMTE_TP', 'CMTE_DSGN', 'CMTE_FILING_FREQ', 'TTL_RECEIPTS', 'TRANS_FROM_AFF', 'INDV_CONTRIB',
  'OTHER_POL_CMTE_CONTRIB', 'CAND_CONTRIB', 'CAND_LOANS', 'TTL_LOANS_RECEIVED', 'TTL_DISB', 'TRANF_TO_AFF',
  'INDV_REFUNDS', 'OTHER_POL_CMTE_REFUNDS', 'CAND_LOAN_REPAY', 'LOAN_REPAY', 'COH_BOP', 'COH_COP', 'DEBTS_OWED_BY',
  'NONFED_TRANS_RECEIVED', 'CONTRIB_TO_OTHER_CMTE', 'IND_EXP', 'PTY_COORD_EXP', 'NONFED_SHARE_EXP', 'CVG_END_DT'
] as const

export type Amount = keyof typeof AMOUNTS

export type SummaryRecord = {
  fec_candidate_id: string
  coverage_end_on: string | null
  as_of: string
  source_file: string
} & Record<Amount, string>

/** A money field as a decimal string with two places (".09" is 0.09); blank is 0. Throws on anything else. */
export function amount(v: string | null, column = 'amount'): string {
  if (v == null || v === '') return '0.00'
  const m = v.match(/^(-?)(\d*)(?:\.(\d{1,2}))?$/)
  if (!m || (!m[2] && !m[3])) throw new Error(`fec-summaries: bad ${column} ${JSON.stringify(v)}`)
  return `${m[1]}${m[2] || '0'}.${(m[3] ?? '').padEnd(2, '0')}`
}

/** MM/DD/YYYY -> YYYY-MM-DD, or null. */
export function usDate(v: string | null): string | null {
  const m = v?.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  return m ? `${m[3]}-${m[1]}-${m[2]}` : null
}

export function toSummaries(text: string, asOf: string, sourceFile: string): SummaryRecord[] {
  const byId = new Map<string, SummaryRecord>()
  for (const r of parsePipe(text, WEBALL_COLUMNS)) {
    if (!r.CAND_ID || !/^[HSP][0-9A-Z]{8}$/.test(r.CAND_ID)) continue
    const record = { fec_candidate_id: r.CAND_ID, coverage_end_on: usDate(r.CVG_END_DT), as_of: asOf, source_file: sourceFile } as SummaryRecord
    for (const [to, from] of Object.entries(AMOUNTS) as [Amount, Column][]) record[to] = amount(r[from], from)
    byId.set(r.CAND_ID, record)
  }
  return [...byId.values()].sort((a, b) => a.fec_candidate_id.localeCompare(b.fec_candidate_id))
}

export interface CommitteeSummaryRecord {
  fec_id: string
  receipts: string
  coverage_end_on: string | null
  as_of: string
  source_file: string
}

export function toCommitteeSummaries(text: string, asOf: string, sourceFile: string): CommitteeSummaryRecord[] {
  const byId = new Map<string, CommitteeSummaryRecord>()
  for (const r of parsePipe(text, WEBK_COLUMNS)) {
    if (!r.CMTE_ID || !/^C[0-9]{8}$/.test(r.CMTE_ID)) continue
    byId.set(r.CMTE_ID, {
      fec_id: r.CMTE_ID,
      receipts: amount(r.TTL_RECEIPTS, 'TTL_RECEIPTS'),
      coverage_end_on: usDate(r.CVG_END_DT),
      as_of: asOf,
      source_file: sourceFile
    })
  }
  return [...byId.values()]
}

/** Replaces the cycle's committee summaries, for committees on file. Returns rows written. */
export async function loadCommitteeSummaries(db: Db, cycle: number, records: CommitteeSummaryRecord[]): Promise<number> {
  await db.query(`delete from public.fec_committee_summaries where cycle = $1`, [cycle])
  const { rowCount } = await db.query(`
    insert into public.fec_committee_summaries (committee_id, cycle, receipts, coverage_end_on, as_of, source_file)
    select c.id, $2, x.receipts, x.coverage_end_on, x.as_of, x.source_file
    from json_to_recordset($1::json) as x(fec_id text, receipts numeric, coverage_end_on date, as_of date, source_file text)
    join public.committees c on c.fec_id = x.fec_id`,
  [json(records), cycle])
  return rowCount ?? 0
}

/**
 * Replaces the cycle's summaries with these records, for candidate IDs that
 * belong to a person. Returns rows written.
 */
export async function loadSummaries(db: Db, cycle: number, records: SummaryRecord[]): Promise<number> {
  await db.query(`delete from public.fec_candidate_summaries where cycle = $1`, [cycle])
  const columns = Object.keys(AMOUNTS) as Amount[]
  const { rowCount } = await db.query(`
    insert into public.fec_candidate_summaries (person_id, cycle, fec_candidate_id, coverage_end_on, ${columns.join(', ')},
      as_of, source_file)
    select pi.person_id, $2, x.fec_candidate_id, x.coverage_end_on, ${columns.map(c => `x.${c}`).join(', ')}, x.as_of, x.source_file
    from json_to_recordset($1::json) as x(fec_candidate_id text, coverage_end_on date, ${columns.map(c => `${c} numeric`).join(', ')},
      as_of date, source_file text)
    join public.person_ids pi on pi.scheme = 'fec_candidate' and pi.value = x.fec_candidate_id`,
  [json(records), cycle])
  return rowCount ?? 0
}

export interface Prepared {
  cycle: number
  candidates: { sourceFile: string, records: SummaryRecord[], asOf: string }
  committees: { sourceFile: string, records: CommitteeSummaryRecord[], asOf: string }
}

async function summaryFile<R>(cycle: number, name: string, parse: (text: string, asOf: string, sourceFile: string) => R[]) {
  const file = await download(bulkUrl(cycle, name))
  const sourceFile = `${name}${String(cycle).slice(2)}`
  return { sourceFile, records: parse(unzipText(file.body), file.asOf, sourceFile), asOf: file.asOf }
}

/** Downloads and parses every cycle's files, with no transaction open (see PhasedJob in lib/db.ts). */
export function prepare(db: Db): Promise<Prepared[]> {
  return readCycles(db, {
    source: 'fec-summaries',
    stored: 'select from public.fec_candidate_summaries where cycle = $1',
    read: async cycle => ({
      cycle,
      candidates: await summaryFile(cycle, 'weball', toSummaries),
      committees: await summaryFile(cycle, 'webk', toCommitteeSummaries)
    })
  })
}

export async function load(db: Db, prepared: Prepared[]): Promise<JobResult> {
  let rows = 0
  let asOf: string | null = null
  for (const { cycle, candidates, committees } of prepared) {
    const people = await loadSummaries(db, cycle, candidates.records)
    const filers = await loadCommitteeSummaries(db, cycle, committees.records)
    console.log(`fec-summaries: ${cycle}: ${candidates.records.length} candidates in ${candidates.sourceFile}, ${people} linked to people; `
      + `${committees.records.length} committees in ${committees.sourceFile}, ${filers} on file`)
    rows += people + filers
    for (const date of [candidates.asOf, committees.asOf]) if (!asOf || date > asOf) asOf = date
  }
  return { rows, asOf }
}
