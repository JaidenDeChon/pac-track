// FEC contributions to House and Senate candidates, from three bulk files per cycle:
//   indiv{yy}  contributions from individuals (Schedule A, itemized), 2.7 GB zipped for 2026
//   pas2{yy}   contributions from committees to candidates (filed by the giving committee)
//   oth{yy}    transactions between committees (joint fundraising receipts, transfers and
//              memo entries, candidate loans), 230 MB zipped for 2026
// https://www.fec.gov/campaign-finance-data/contributions-individuals-file-description/
// https://www.fec.gov/campaign-finance-data/contributions-committees-candidates-file-description/
// https://www.fec.gov/campaign-finance-data/any-transaction-one-committee-another-file-description/
//
// Pipeline, in two phases (PhasedJob, lib/db.ts). prepare, with no transaction
// open: fetch only the full text file's compressed bytes out of each zip as a
// .gz file (lib/remote-zip.ts; the by_date copies are never downloaded and the
// text is never written out), convert it to Parquet with DuckDB (kept in
// INGEST_PARQUET_DIR; the .gz is deleted), and upload the Parquet file to
// Supabase Storage (lib/storage.ts). load, in the job's transaction: compute
// every rollup in DuckDB, then load Postgres in batches. Peak disk for 2026,
// measured 2026-12-19: 2.5 GB of .cache (the 1.36 GB .gz and the 1.05 GB
// Parquet file during conversion), checked before each download.
//
// Four kinds of money from others, kept apart from the first query to the last
// table and never added together:
//   direct_individual  individuals' own contributions to the candidate's committee
//   earmarked          individuals' contributions passed through a conduit (ActBlue, WinRed, PACs)
//   direct_pac         committees other than party committees (pas2)
//   direct_party       party committees (pas2)
// and five more figures, each its own column with its own date and filing:
//   candidate_contributions, candidate_loans, candidate_loan_repayments (self-funding, rule 9)
//   jfc_transfers      transfers in from joint fundraising committees (rule 10)
//   coordinated_party  coordinated party expenditures (rule 11)
//   own_committee_transfers  money from the candidate's own campaign committees (rule 12)
//
// Rules, each from the FEC file descriptions and transaction type codes
// (https://www.fec.gov/campaign-finance-data/transaction-type-code-descriptions/):
//
// 1. Recipients. A row counts for a person when the committee it is credited to
//    is that person's principal (P) or authorized (A) House or Senate campaign
//    committee for the cycle, per public.committee_candidates. In indiv that is
//    the filing committee (CMTE_ID); in pas2 it is the receiving committee (OTHER_ID).
//
// 2. Earmarks are counted once, from the recipient's report. A conduit and the
//    recipient both report an earmarked dollar: the conduit (ActBlue, WinRed)
//    files it as 24T/24I "passed to intended recipient" with OTHER_ID = recipient,
//    and the recipient files the same dollar as a 15E "earmarked contribution"
//    with OTHER_ID = the conduit. Only rows filed by the recipient's own committee
//    are read, so conduit-side rows never count. 15E rows are `earmarked`, with
//    the conduit taken from OTHER_ID. Some conduit PACs also report forwarded
//    earmarks in pas2 as 24K with memo text such as "EARMARKED BY JANE DOE"; those
//    pas2 rows are skipped because the recipient's 15E already counts them.
//
// 3. Memo entries (MEMO_CD = 'X') are skipped. The FEC: "'X' indicates that the
//    amount of the transaction is not incorporated into the total figure
//    disclosed on the detailed summary page". In these files they are
//    redesignations between primary and general, partnership attributions,
//    pending refunds, conduit details and joint-fundraising allocations: none is
//    money in addition to the entries already counted. The one use of memo
//    entries is rule 10's committee shares, which are never added to anything.
//
// 4. Transaction types read from indiv: 15 and 11 (direct), 15E (earmarked),
//    22Y and 21Y (refunds to the contributor, Schedule B). 15C (the candidate's
//    own money) is rule 9; 24T/24I (money the filer passed on to someone else)
//    and party or super PAC account types are not contributions to the candidate
//    from others. Rows whose contributor is a committee or candidate (entity PAC,
//    CCM, COM, PTY, CAN) are skipped in indiv: committee money is read from pas2.
//    From pas2: 24K (contribution), 24Z (in-kind contribution) and 24P
//    (contribution to a possible candidate). Independent expenditures (24A, 24E)
//    are outside spending, loaded by another job; coordinated party expenditures
//    (24C) are rule 11; communication costs (24F, 24N) are spending, not
//    contributions.
//
// 5. Refunds and negative amounts. Amounts are summed with their sign, so
//    negative entries (chargebacks, voided checks) reduce the total. A refund
//    (22Y, 21Y) counts as minus its amount, against a gift this data holds: it
//    names the donor but not the kind of the original gift, so a donor's
//    refunds from a recipient reduce the kind of their gifts to it that covers
//    them, direct first (direct when direct gifts cover the refunds, else
//    earmarked when earmarked gifts do, else whichever kind they gave). A
//    refund to a donor with no receipts from that recipient in the cycle's
//    file is left out: it returns money this data does not count (a gift from
//    an earlier cycle, a joint fundraising allocation, or an unitemized gift),
//    and subtracting it would push totals below zero. Counts are numbers of
//    receipts with a positive amount; refunds and corrections change amounts,
//    not counts. A committee's void in this cycle of a check from an earlier
//    one is kept, so a committee donor's net for a cycle can be below zero; the
//    rows still add up to direct_pac and direct_party, and the app shows a
//    negative row as a refund line, not as a giver.
//
// 6. Duplicates. The bulk file holds the latest version of each report, but a
//    transaction is sometimes listed on two reports (e.g. a pre-primary report
//    and the quarterly that overlaps it). Within one committee, rows with the
//    same transaction ID, type, contributor, date and amount count once, from
//    the latest filing.
//
// 7. Donors. Individuals are keyed by normalized name + ZIP5 (lib/donor-key.ts),
//    an exact first pass of entity resolution. A donor is named, with a
//    public.donors row, only for recipients they gave $1,000 or more in the cycle
//    (net of refunds, direct and earmarked together, since the threshold is about
//    the person, not a displayed figure). Their gifts to that recipient get rows
//    in contributions / conduit_earmarks and recipient_donor_totals; every other
//    individual dollar is summed by employer in recipient_employer_totals.
//    Committee donors come from pas2 and the recipient's 18J memo entries and
//    are always named.
//
// 8. Dates and filings. as_of is the bulk file's date (Last-Modified). Each row
//    carries its FEC file number (FILE_NUM, the report ID) as filing_id; each
//    rollup carries the highest file number it includes.
//
// 9. Self-funding, from the candidate committee's own report: 15C (the
//    candidate's contributions, indiv), 16C (loans from the candidate, oth) and
//    20C (loan repayments to the candidate, oth). Three figures: a loan can be
//    repaid, so it is not a contribution, and a repayment is not negative
//    funding. Memo entries are skipped and duplicates removed as in rules 3 and 6.
//
// 10. Joint fundraising. A joint fundraising committee (JFC, FEC designation J)
//    collects gifts and transfers each participant its share; the participant
//    reports the transfer on line 12 (18G) and each contributor's share as a
//    memo entry (15J individuals, 18J committees). Its report's "contributions
//    from other committees" (line 11c) does not include these. Many PACs that
//    give through a JFC report the check in pas2 as a 24K to the participating
//    candidate's committee rather than to the JFC, which counted JFC money as
//    direct PAC money (Collins 2026: pas2 PAC money 57% above line 11c). A pas2
//    row is JFC-routed, and left out of direct money, when a JFC the recipient
//    takes transfers from reports a receipt (18K, 15Z) from the same committee
//    for the same amount within 30 days, that the giver did not itself report as
//    a contribution to the JFC; pairs are matched one to one, nearest date first.
//    A JFC's own 24K to a participant is a transfer of its proceeds (the
//    participant reports it as 18G), so pas2 rows from a JFC are left out of
//    direct money too (Speaker Johnson 2026: $1,000,000 in six rows).
//    jfc_transfers is the recipient's 18G total from JFCs. A committee donor's
//    share through JFCs is recipient_donor_totals.jfc, from the recipient's 18J
//    memo entries: part of jfc_transfers, never added to it or to direct.
//
// 11. Coordinated party expenditures (24C, pas2, filed by the party committee,
//    credited to CAND_ID). Spent by the party in coordination with the
//    campaign, not given to it: their own figure.
//
// 12. The candidate's own committees. A pas2 row whose giving committee is a
//    House, Senate or presidential campaign committee (principal or authorized)
//    of the same person, in any cycle on file, moves money inside that person's
//    campaigns (a House committee giving to the same candidate's Senate
//    campaign, an old campaign giving to the new one). It is not a gift from
//    another committee: own_committee_transfers, its own figure, never added to
//    direct_pac or direct_party, and the giving committee is not a donor (Allred
//    2026: $3.11M of $3.23M counted as PAC money before this rule).
//
// FEC donor data is loaded for display only and is never used for solicitation
// or commercial purposes (52 U.S.C. § 30111(a)(4)).
//
// The indiv file holds itemized contributions only (over $200 from a donor in
// the cycle); unitemized individual money is not in it, so direct_individual is
// itemized money. Earmarked contributions are itemized by recipients at any size.
// The campaign's own total of individual contributions (itemized and
// unitemized) is loaded from the candidate summary file by fec-summaries.
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { DuckDBConnection } from '@duckdb/node-api'
import { json, type Db, type JobResult } from '../lib/db.ts'
import { donorKeySql, employerKeySql, firstLast, nameKey } from '../lib/donor-key.ts'
import { ensureFreeSpace, formatBytes, limitDuckDbTemp, PARQUET_PER_COMPRESSED_BYTE } from '../lib/disk.ts'
import { createTextTable, forEachBatch, headFile, openDuckDb, sqlString } from '../lib/duckdb.ts'
import { bulkUrl } from '../lib/fec.ts'
import { fetchZipEntryAsGzip } from '../lib/remote-zip.ts'
import { replaceRows } from '../lib/replace.ts'
import { uploadToStorage } from '../lib/storage.ts'
import { SlugAllocator } from '../lib/slug.ts'
import { readCycles } from '../lib/fec-cycles.ts'

export const order = 40

/** Named individual donors: $1,000 or more to one recipient in a cycle (docs/PLAN.md). */
export const NAME_THRESHOLD = 1000
/** Days between a giver's check and a JFC's receipt for a pas2 row to be JFC-routed (rule 10). */
export const JFC_DAYS = 30
const BATCH = 5000

// https://www.fec.gov/campaign-finance-data/contributions-individuals-file-description/
export const INDIV_COLUMNS = [
  'cmte_id', 'amndt_ind', 'rpt_tp', 'transaction_pgi', 'image_num', 'transaction_tp', 'entity_tp', 'name',
  'city', 'state', 'zip_code', 'employer', 'occupation', 'transaction_dt', 'transaction_amt', 'other_id',
  'tran_id', 'file_num', 'memo_cd', 'memo_text', 'sub_id'
] as const

// https://www.fec.gov/campaign-finance-data/contributions-committees-candidates-file-description/
export const PAS2_COLUMNS = [
  'cmte_id', 'amndt_ind', 'rpt_tp', 'transaction_pgi', 'image_num', 'transaction_tp', 'entity_tp', 'name',
  'city', 'state', 'zip_code', 'employer', 'occupation', 'transaction_dt', 'transaction_amt', 'other_id',
  'cand_id', 'tran_id', 'file_num', 'memo_cd', 'memo_text', 'sub_id'
] as const

// https://www.fec.gov/campaign-finance-data/any-transaction-one-committee-another-file-description/
export const OTH_COLUMNS = INDIV_COLUMNS

export type BulkFile = 'indiv' | 'pas2' | 'oth'
const FILES: Record<BulkFile, { columns: readonly string[], entry: string }> = {
  indiv: { columns: INDIV_COLUMNS, entry: 'itcont.txt' },
  pas2: { columns: PAS2_COLUMNS, entry: 'itpas2.txt' },
  oth: { columns: OTH_COLUMNS, entry: 'itoth.txt' }
}

export interface Source {
  parquet: string
  /** Date of the bulk file, YYYY-MM-DD. */
  asOf: string
}

/** Whether a memo says the gift was earmarked ("EARMARKED BY JANE DOE"), as a DuckDB expression over `col`. */
export const earmarkMemoSql = (col: string) => `(regexp_matches(upper(coalesce(${col}, '')), 'EARMARK|EARMK|ERMK')
  and not regexp_matches(upper(coalesce(${col}, '')), 'NOT EARMARK|NON-?EARMARK'))`

/** Figures of rules 9-11, each a column pair (amount, count) in recipient_cycle_totals. */
export const OTHER_FIGURES = ['candidate_contributions', 'candidate_loans', 'candidate_loan_repayments', 'jfc_transfers', 'coordinated_party', 'own_committee_transfers'] as const

const repoRoot = resolve(import.meta.dirname, '../..')
const cacheDir = () => join(repoRoot, '.cache')
const parquetDir = () => resolve(process.env.INGEST_PARQUET_DIR ?? join(cacheDir(), 'parquet'))

const log = (message: string) => console.log(`fec-contributions: ${message}`)

/**
 * Converts a pipe-delimited FEC text file to Parquet with typed dates, amounts
 * and IDs. Every row is kept as filed; filtering happens later, so the Parquet
 * file can serve other uses.
 */
export async function textToParquet(duck: DuckDBConnection, text: string, parquet: string, columns: readonly string[]): Promise<void> {
  const typed = columns.map((c) => {
    if (c === 'transaction_dt') return `try_strptime(transaction_dt, '%m%d%Y')::date as transaction_dt`
    if (c === 'transaction_amt') return `try_cast(transaction_amt as decimal(14, 2)) as transaction_amt`
    if (c === 'file_num' || c === 'sub_id') return `try_cast(${c} as bigint) as ${c}`
    return `nullif(trim(${c}), '') as ${c}`
  })
  const partial = `${parquet}.partial`
  await duck.run(`
    copy (
      select ${typed.join(', ')}
      from read_csv(${sqlString(text)}, delim = '|', quote = '', escape = '', header = false, encoding = 'latin-1',
        all_varchar = true, null_padding = true, strict_mode = false,
        names = [${columns.map(sqlString).join(', ')}])
    ) to ${sqlString(partial)} (format parquet, compression zstd)`)
  renameSync(partial, parquet)
}

/**
 * The Parquet file for one bulk file and cycle. Reuses the Parquet file when it
 * was built from the zip the FEC serves now; otherwise fetches the full text
 * file's entry out of the zip as .gz (FEC zips also hold copies split by date,
 * which are skipped), converts it, and deletes the .gz. Either way the Parquet
 * file is copied to Supabase Storage unless Storage already has this version.
 */
export async function prepareSource(duck: DuckDBConnection, cycle: number, file: BulkFile): Promise<Source> {
  const url = bulkUrl(cycle, file)
  const parquet = join(parquetDir(), 'fec', String(cycle), `${file}.parquet`)
  const metaPath = `${parquet}.meta.json`
  const objectPath = `fec/${cycle}/${file}.parquet`
  const remote = await headFile(url)
  if (existsSync(parquet) && existsSync(metaPath)) {
    const meta = JSON.parse(readFileSync(metaPath, 'utf8')) as { size: number, modified: string | null, asOf: string }
    if (meta.size === remote.size && meta.modified === remote.modified) {
      log(`${file}${cycle}: Parquet is current (${meta.asOf})`)
      await uploadToStorage(parquet, objectPath, meta, { source: 'fec-contributions' })
      return { parquet, asOf: meta.asOf }
    }
  }
  const work = join(cacheDir(), 'fec', String(cycle))
  const gz = join(work, `${file}.txt.gz`)
  let t = Date.now()
  const got = await fetchZipEntryAsGzip(url, name => name === FILES[file].entry, gz, {
    // The .gz and the Parquet file built from it are on disk together.
    beforeDownload: bytes => ensureFreeSpace(work, bytes * (1 + PARQUET_PER_COMPRESSED_BYTE), `${file}${cycle}`)
  })
  log(`${file}${cycle}: ${got.fetched ? 'downloaded' : 'cached'} ${got.entry.name} (${formatBytes(got.entry.compressedSize)} compressed) in ${secs(t)}`)
  t = Date.now()
  mkdirSync(join(parquetDir(), 'fec', String(cycle)), { recursive: true })
  await textToParquet(duck, gz, parquet, FILES[file].columns)
  log(`${file}${cycle}: converted to Parquet in ${secs(t)}`)
  rmSync(gz, { force: true })
  rmSync(`${gz}.meta.json`, { force: true })
  const meta = { size: got.remote.size, modified: got.remote.modified, asOf: got.asOf }
  writeFileSync(metaPath, JSON.stringify(meta))
  await uploadToStorage(parquet, objectPath, meta, { source: 'fec-contributions' })
  return { parquet, asOf: got.asOf }
}

const secs = (since: number) => `${((Date.now() - since) / 1000).toFixed(1)}s`

/** Rows read from Postgres into DuckDB before computing. */
export interface Reference {
  /** One row per House/Senate campaign committee (P or A) linked to a person for the cycle. */
  recipients: { fec_id: string, committee_id: string, person_id: string }[]
  committees: { fec_id: string, committee_id: string, committee_type: string | null, designation: string | null }[]
  /** FEC candidate IDs of people, for coordinated party expenditures (rule 11). */
  candidates: { cand_id: string, person_id: string }[]
  /** Each person's own campaign committees (P or A, House, Senate or presidential), in any cycle (rule 12). */
  ownCommittees: { fec_id: string, person_id: string }[]
}

export async function readReference(db: Db, cycle: number): Promise<Reference> {
  // A committee linked to two people in one cycle (rare) is credited to one:
  // its principal-committee link first, then a fixed order.
  const recipients = (await db.query<Reference['recipients'][number]>(`
    select distinct on (c.fec_id) c.fec_id, c.id::text as committee_id, cc.person_id::text as person_id
    from public.committee_candidates cc
    join public.committees c on c.id = cc.committee_id
    where cc.cycle = $1 and cc.designation in ('P', 'A') and c.committee_type in ('H', 'S') and c.fec_id is not null
    order by c.fec_id, (cc.designation = 'P') desc, cc.person_id`, [cycle])).rows
  const committees = (await db.query<Reference['committees'][number]>(`
    select fec_id, id::text as committee_id, committee_type, designation from public.committees where fec_id is not null`)).rows
  const candidates = (await db.query<Reference['candidates'][number]>(`
    select value as cand_id, person_id::text as person_id from public.person_ids where scheme = 'fec_candidate'`)).rows
  const ownCommittees = (await db.query<Reference['ownCommittees'][number]>(`
    select distinct c.fec_id, cc.person_id::text as person_id
    from public.committee_candidates cc
    join public.committees c on c.id = cc.committee_id
    where cc.designation in ('P', 'A') and c.committee_type in ('H', 'S', 'P') and c.fec_id is not null`)).rows
  return { recipients, committees, candidates, ownCommittees }
}

/**
 * Computes every table for one cycle inside DuckDB, from the three Parquet
 * files and the reference rows. Leaves these DuckDB tables for loading:
 * receipts, pairs, receipt_rows, named_donors, donor_aliases, committee_rows, jfc_routed,
 * jfc_shares, committee_donor_totals, person_totals, employer_totals, state_totals.
 */
export async function computeCycle(duck: DuckDBConnection, indiv: string, pas2: string, oth: string, ref: Reference): Promise<void> {
  await createTextTable(duck, 'recipients', ['fec_id', 'committee_id', 'person_id'], ref.recipients)
  await createTextTable(duck, 'committees', ['fec_id', 'committee_id', 'committee_type', 'designation'], ref.committees)
  await createTextTable(duck, 'candidates', ['cand_id', 'person_id'], ref.candidates)
  await createTextTable(duck, 'own_committees', ['fec_id', 'person_id'], ref.ownCommittees ?? [])

  // Rules 1-6 for individuals. kind: direct | earmarked | refund.
  await duck.run(`
    create or replace table receipts as
    with src as (
      select i.*, r.person_id, r.committee_id as recipient_committee_id
      from read_parquet(${sqlString(indiv)}) i
      join recipients r on r.fec_id = i.cmte_id
      where coalesce(i.memo_cd, '') <> 'X'
        and i.transaction_tp in ('15', '15E', '11', '22Y', '21Y')
        and (i.transaction_tp in ('11', '21Y') or coalesce(i.entity_tp, 'IND') not in ('PAC', 'CCM', 'COM', 'PTY', 'CAN'))
        and i.transaction_amt is not null
      qualify i.tran_id is null or row_number() over (
        partition by i.cmte_id, i.tran_id, i.transaction_tp, i.name, i.transaction_dt, i.transaction_amt
        order by i.file_num desc nulls last, i.sub_id desc) = 1
    )
    select person_id, recipient_committee_id, sub_id, file_num,
      coalesce(file_num::varchar, image_num) as filing_id,
      case transaction_tp when '15E' then 'earmarked' when '22Y' then 'refund' when '21Y' then 'refund' else 'direct' end as kind,
      case when transaction_tp in ('22Y', '21Y') then -transaction_amt else transaction_amt end as amount,
      transaction_dt, other_id, entity_tp, name, city, state, employer, occupation, memo_text,
      ${donorKeySql('name', 'zip_code')} as donor_key,
      ${employerKeySql('employer')} as employer_key,
      (coalesce(transaction_dt, date '1900-01-01'), sub_id) as recency
    from src`)

  // One row per recipient person and donor key, with the refund rule (5) and
  // the naming threshold (7).
  await duck.run(`
    create or replace table pairs as
    with p as (
      select person_id, donor_key,
        coalesce(sum(amount) filter (where kind = 'direct'), 0) as direct_in,
        (count(*) filter (where kind = 'direct'))::int as direct_rows,
        (count(*) filter (where kind = 'direct' and amount > 0))::int as direct_count,
        coalesce(sum(amount) filter (where kind = 'earmarked'), 0) as earmarked_in,
        (count(*) filter (where kind = 'earmarked'))::int as earmarked_rows,
        (count(*) filter (where kind = 'earmarked' and amount > 0))::int as earmarked_count,
        coalesce(sum(amount) filter (where kind = 'refund'), 0) as refunds,
        min(transaction_dt) filter (where kind <> 'refund') as first_on,
        max(transaction_dt) filter (where kind <> 'refund') as last_on,
        max(file_num) filter (where kind <> 'refund') as receipt_file,
        max(file_num) filter (where kind = 'refund') as refund_file,
        arg_max(employer_key, recency) filter (where kind <> 'refund') as employer_key
      from receipts
      group by person_id, donor_key
    ), k as (
      select *, case
          when direct_rows > 0 and direct_in + refunds >= 0 then 'direct'
          when earmarked_rows > 0 and earmarked_in + refunds >= 0 then 'earmarked'
          when direct_rows > 0 then 'direct'
          when earmarked_rows > 0 then 'earmarked'
        end as refund_kind
      from p
    )
    select *,
      direct_in + case when refund_kind = 'direct' then refunds else 0 end as direct,
      earmarked_in + case when refund_kind = 'earmarked' then refunds else 0 end as earmarked,
      case when refund_kind is null then receipt_file else greatest(receipt_file, refund_file) end as max_file,
      direct_in + earmarked_in + case when refund_kind is null then 0 else refunds end >= ${NAME_THRESHOLD}
        and split_part(donor_key, '|', 1) <> '' as named
    from k`)

  await duck.run(`
    create or replace table receipt_rows as
    select r.*, case when r.kind = 'refund' then p.refund_kind else r.kind end as row_kind, p.named
    from receipts r join pairs p using (person_id, donor_key)`)

  // Named donors take their name and details from their latest receipt.
  await duck.run(`
    create or replace table named_donors as
    select donor_key, 'fec-indiv:' || md5(donor_key) as source_key,
      arg_max(name, recency) as name, arg_max(employer, recency) as employer,
      arg_max(occupation, recency) as occupation, arg_max(city, recency) as city,
      arg_max(state, recency) as state, arg_max(entity_tp, recency) as entity_tp
    from receipt_rows
    where named and kind <> 'refund'
    group by donor_key`)

  await duck.run(`
    create or replace table donor_aliases as
    select distinct n.source_key, r.name as raw_name, r.employer as raw_employer, r.city as raw_city, r.state as raw_state
    from receipt_rows r join named_donors n using (donor_key)
    where r.kind <> 'refund' and r.name is not null`)

  // Rows of the oth file this job reads: the recipients' own JFC transfers,
  // memo shares and candidate loans, and JFCs' receipts and the gifts to them.
  await duck.run(`
    create or replace table oth_rows as
    with jfcs as (select fec_id from committees where designation = 'J')
    select o.*
    from read_parquet(${sqlString(oth)}) o
    where o.transaction_amt is not null and (
      (o.transaction_tp in ('18G', '18J', '16C', '20C') and o.cmte_id in (select fec_id from recipients))
      or (o.transaction_tp in ('18K', '15Z', '24G') and o.cmte_id in (select fec_id from jfcs))
      or (o.transaction_tp in ('24K', '24Z') and o.other_id in (select fec_id from jfcs)))
    qualify o.tran_id is null or row_number() over (
      partition by o.cmte_id, o.tran_id, o.transaction_tp, o.other_id, o.transaction_dt, o.transaction_amt
      order by o.file_num desc nulls last, o.sub_id desc) = 1`)

  // Committees (pas2), rules 1-6. kind: pac | party.
  await duck.run(`
    create or replace table committee_src as
    select p.*, r.person_id, r.committee_id as recipient_committee_id
    from read_parquet(${sqlString(pas2)}) p
    join recipients r on r.fec_id = p.other_id
    where p.transaction_tp in ('24K', '24Z', '24P')
      and coalesce(p.memo_cd, '') <> 'X'
      and p.transaction_amt is not null
      and not ${earmarkMemoSql('p.memo_text')}
    qualify p.tran_id is null or row_number() over (
      partition by p.cmte_id, p.tran_id, p.transaction_tp, p.other_id, p.transaction_dt, p.transaction_amt
      order by p.file_num desc nulls last, p.sub_id desc) = 1`)

  // Rule 10: pas2 rows that are gifts to a JFC the recipient takes part in.
  await duck.run(`
    create or replace table jfc_routed as
    with jfcs as (select fec_id from committees where designation = 'J'),
    participants as (
      select distinct cmte_id as jfc, other_id as recipient from oth_rows
      where transaction_tp = '24G' and cmte_id in (select fec_id from jfcs) and other_id in (select fec_id from recipients)
      union
      select distinct other_id, cmte_id from oth_rows
      where transaction_tp in ('18G', '18J') and other_id in (select fec_id from jfcs)
    ),
    received as (
      select cmte_id as jfc, other_id as giver, transaction_amt as amount, transaction_dt, sub_id,
        row_number() over (partition by cmte_id, other_id, transaction_amt order by transaction_dt, sub_id) as k
      from oth_rows
      where transaction_tp in ('18K', '15Z') and coalesce(memo_cd, '') <> 'X' and other_id is not null
        and cmte_id in (select fec_id from jfcs)
    ),
    given as (
      select other_id as jfc, cmte_id as giver, transaction_amt as amount,
        row_number() over (partition by other_id, cmte_id, transaction_amt order by transaction_dt, sub_id) as k
      from oth_rows
      where transaction_tp in ('24K', '24Z') and coalesce(memo_cd, '') <> 'X'
    ),
    unclaimed as (select r.* from received r anti join given g using (jfc, giver, amount, k)),
    candidates as (
      select s.sub_id, u.sub_id as jfc_sub_id, u.jfc, abs(s.transaction_dt - u.transaction_dt) as days
      from committee_src s
      join participants pt on pt.recipient = s.other_id
      join unclaimed u on u.jfc = pt.jfc and u.giver = s.cmte_id and u.amount = s.transaction_amt
      where s.transaction_amt > 0 and abs(s.transaction_dt - u.transaction_dt) <= ${JFC_DAYS}
    )
    select sub_id, jfc_sub_id, jfc from candidates
    qualify row_number() over (partition by sub_id order by days, jfc_sub_id) = 1
      and row_number() over (partition by jfc_sub_id order by days, sub_id) = 1
    union all
    select s.sub_id, null, s.cmte_id from committee_src s where s.cmte_id in (select fec_id from jfcs)`)

  await duck.run(`
    create or replace table committee_rows as
    select s.person_id, s.recipient_committee_id, s.sub_id, s.file_num,
      coalesce(s.file_num::varchar, s.image_num) as filing_id,
      s.cmte_id as donor_fec_id, d.committee_id as donor_committee_id,
      case when d.committee_type in ('X', 'Y', 'Z') or (d.committee_type is null and s.entity_tp = 'PTY')
        then 'party' else 'pac' end as kind,
      s.transaction_amt as amount, s.transaction_dt, s.memo_text
    from committee_src s left join committees d on d.fec_id = s.cmte_id
    anti join jfc_routed j on j.sub_id = s.sub_id
    anti join own_committees w on w.fec_id = s.cmte_id and w.person_id = s.person_id`)

  // Rule 10: committee donors' shares through JFCs, from the recipient's 18J memo entries.
  await duck.run(`
    create or replace table jfc_shares as
    select r.person_id, o.other_id as donor_fec_id, d.committee_id as donor_committee_id,
      sum(o.transaction_amt) as jfc, (count(*) filter (where o.transaction_amt > 0))::int as jfc_count,
      min(o.transaction_dt) as first_on, max(o.transaction_dt) as last_on, max(o.file_num) as max_file
    from oth_rows o
    join recipients r on r.fec_id = o.cmte_id
    left join committees d on d.fec_id = o.other_id
    where o.transaction_tp = '18J' and o.other_id is not null
    group by all`)

  await duck.run(`
    create or replace table committee_donor_totals as
    with c as (
      select person_id, donor_committee_id, sum(amount) as direct, (count(*) filter (where amount > 0))::int as direct_count,
        min(transaction_dt) as first_on, max(transaction_dt) as last_on, max(file_num) as max_file
      from committee_rows where donor_committee_id is not null
      group by all
    ), j as (
      select person_id, donor_committee_id, sum(jfc) as jfc, sum(jfc_count)::int as jfc_count,
        min(first_on) as first_on, max(last_on) as last_on, max(max_file) as max_file
      from jfc_shares where donor_committee_id is not null
      group by all
    )
    select person_id, donor_committee_id,
      coalesce(c.direct, 0) as direct, coalesce(c.direct_count, 0) as direct_count,
      coalesce(j.jfc, 0) as jfc, coalesce(j.jfc_count, 0) as jfc_count,
      least(c.first_on, j.first_on) as first_on, greatest(c.last_on, j.last_on) as last_on,
      greatest(c.max_file, j.max_file) as max_file
    from c full join j using (person_id, donor_committee_id)`)

  // Rules 9-11: self-funding, JFC transfers and coordinated party expenditures.
  await duck.run(`
    create or replace table other_rows as
    select r.person_id, 'candidate_contributions' as figure, i.transaction_amt as amount, i.file_num
    from read_parquet(${sqlString(indiv)}) i
    join recipients r on r.fec_id = i.cmte_id
    where i.transaction_tp = '15C' and coalesce(i.memo_cd, '') <> 'X' and i.transaction_amt is not null
    qualify i.tran_id is null or row_number() over (
      partition by i.cmte_id, i.tran_id, i.transaction_tp, i.name, i.transaction_dt, i.transaction_amt
      order by i.file_num desc nulls last, i.sub_id desc) = 1
    union all
    select r.person_id, case o.transaction_tp when '16C' then 'candidate_loans' when '20C' then 'candidate_loan_repayments'
        else 'jfc_transfers' end,
      o.transaction_amt, o.file_num
    from oth_rows o
    join recipients r on r.fec_id = o.cmte_id
    where coalesce(o.memo_cd, '') <> 'X' and (o.transaction_tp in ('16C', '20C')
      or (o.transaction_tp = '18G' and o.other_id in (select fec_id from committees where designation = 'J')))
    union all
    select s.person_id, 'own_committee_transfers', s.transaction_amt, s.file_num
    from committee_src s
    semi join own_committees w on w.fec_id = s.cmte_id and w.person_id = s.person_id
    anti join jfc_routed j on j.sub_id = s.sub_id
    union all
    select c.person_id, 'coordinated_party', p.transaction_amt, p.file_num
    from read_parquet(${sqlString(pas2)}) p
    join candidates c on c.cand_id = p.cand_id
    where p.transaction_tp = '24C' and coalesce(p.memo_cd, '') <> 'X' and p.transaction_amt is not null
    qualify p.tran_id is null or row_number() over (
      partition by p.cmte_id, p.tran_id, p.transaction_tp, p.cand_id, p.transaction_dt, p.transaction_amt
      order by p.file_num desc nulls last, p.sub_id desc) = 1`)

  // Per person: every person with a campaign committee gets a row, zero or not.
  await duck.run(`
    create or replace table person_totals as
    with i as (
      select person_id,
        coalesce(sum(amount) filter (where row_kind = 'direct'), 0) as direct_individual,
        (count(*) filter (where kind = 'direct' and amount > 0))::int as direct_individual_count,
        max(file_num) filter (where row_kind = 'direct') as direct_file,
        coalesce(sum(amount) filter (where row_kind = 'earmarked'), 0) as earmarked,
        (count(*) filter (where kind = 'earmarked' and amount > 0))::int as earmarked_count,
        max(file_num) filter (where row_kind = 'earmarked') as earmarked_file
      from receipt_rows group by person_id
    ), c as (
      select person_id,
        coalesce(sum(amount) filter (where kind = 'pac'), 0) as direct_pac,
        (count(*) filter (where kind = 'pac' and amount > 0))::int as direct_pac_count,
        coalesce(sum(amount) filter (where kind = 'party'), 0) as direct_party,
        (count(*) filter (where kind = 'party' and amount > 0))::int as direct_party_count,
        max(file_num) as direct_file
      from committee_rows group by person_id
    ), o as (
      select person_id,
        ${OTHER_FIGURES.map(f => `coalesce(sum(amount) filter (where figure = '${f}'), 0) as ${f},
        (count(*) filter (where figure = '${f}' and amount > 0))::int as ${f}_count`).join(',\n        ')},
        max(file_num) filter (where figure like 'candidate%') as self_file,
        max(file_num) filter (where figure = 'jfc_transfers') as jfc_file,
        max(file_num) filter (where figure = 'coordinated_party') as coordinated_file,
        max(file_num) filter (where figure = 'own_committee_transfers') as own_file
      from other_rows group by person_id
    )
    select p.person_id,
      coalesce(i.direct_individual, 0) as direct_individual, coalesce(i.direct_individual_count, 0) as direct_individual_count,
      coalesce(c.direct_pac, 0) as direct_pac, coalesce(c.direct_pac_count, 0) as direct_pac_count,
      coalesce(c.direct_party, 0) as direct_party, coalesce(c.direct_party_count, 0) as direct_party_count,
      greatest(i.direct_file, c.direct_file) as direct_file,
      coalesce(i.earmarked, 0) as earmarked, coalesce(i.earmarked_count, 0) as earmarked_count,
      i.earmarked_file,
      ${OTHER_FIGURES.map(f => `coalesce(o.${f}, 0) as ${f}, coalesce(o.${f}_count, 0) as ${f}_count`).join(',\n      ')},
      o.self_file, o.jfc_file, o.coordinated_file, o.own_file
    from (select distinct person_id from recipients union select distinct person_id from other_rows) p
    left join i using (person_id)
    left join c using (person_id)
    left join o using (person_id)`)

  // Below-threshold individual money, by the employer on each donor's latest receipt.
  await duck.run(`
    create or replace table employer_totals as
    select r.person_id, coalesce(p.employer_key, '') as employer,
      coalesce(sum(r.amount) filter (where r.row_kind = 'direct'), 0) as direct,
      (count(*) filter (where r.kind = 'direct' and r.amount > 0))::int as direct_count,
      coalesce(sum(r.amount) filter (where r.row_kind = 'earmarked'), 0) as earmarked,
      (count(*) filter (where r.kind = 'earmarked' and r.amount > 0))::int as earmarked_count,
      max(r.file_num) as max_file
    from receipt_rows r join pairs p using (person_id, donor_key)
    where not p.named and r.row_kind is not null
    group by all`)

  // All itemized individual money, named or not, by the state on each receipt.
  await duck.run(`
    create or replace table state_totals as
    select person_id,
      case when regexp_matches(upper(coalesce(state, '')), '^[A-Z]{2}$') then lower(state) else '' end as state,
      coalesce(sum(amount) filter (where row_kind = 'direct'), 0) as direct,
      (count(*) filter (where kind = 'direct' and amount > 0))::int as direct_count,
      coalesce(sum(amount) filter (where row_kind = 'earmarked'), 0) as earmarked,
      (count(*) filter (where kind = 'earmarked' and amount > 0))::int as earmarked_count,
      max(file_num) as max_file
    from receipt_rows
    where row_kind is not null
    group by all`)
}

export interface CycleCounts {
  donors: number
  committeeDonors: number
  aliases: number
  contributions: number
  earmarks: number
  donorTotals: number
  employerTotals: number
  stateTotals: number
  cycleTotals: number
  removedDonors: number
  /** pas2 rows left out of direct money as gifts to a joint fundraising committee (rule 10). */
  jfcRouted: number
}

/**
 * Loads one computed cycle into Postgres, replacing that cycle's rows in this
 * job's tables (replaceRows, lib/replace.ts: only rows that differ are written,
 * so a night with no new FEC file writes almost nothing). In recipient_cycle_totals this job writes the direct_*,
 * earmarked*, candidate_*, self_*, jfc_* and coordinated_* columns; the
 * outside_* columns belong to the outside spending job.
 */
export async function loadCycle(db: Db, duck: DuckDBConnection, cycle: number, indiv: Source, pas2: Source, oth: Source): Promise<CycleCounts> {
  const counts: CycleCounts = {
    donors: 0, committeeDonors: 0, aliases: 0, contributions: 0, earmarks: 0,
    donorTotals: 0, employerTotals: 0, stateTotals: 0, cycleTotals: 0, removedDonors: 0, jfcRouted: 0
  }
  const older = (a: string, b: string) => (a < b ? a : b)
  const directAsOf = older(indiv.asOf, pas2.asOf)
  const committeeAsOf = older(pas2.asOf, oth.asOf)
  const selfAsOf = older(indiv.asOf, oth.asOf)
  const [routed] = (await duck.runAndReadAll(`select count(*)::int as n from jfc_routed`)).getRowObjectsJson()
  counts.jfcRouted = Number(routed?.n ?? 0)

  // The rows this job owns in the tables it shares with other jobs and cycles.
  const fecRows = `t.cycle = ${cycle} and t.source_txn_id like 'fec-%'`
  const federalRows = `t.cycle = ${cycle} and t.jurisdiction = 'us'`

  // Donors. Slugs are handed out once and kept.
  const slugs = new SlugAllocator((await db.query<{ slug: string }>('select slug from public.donors')).rows.map(r => r.slug))

  counts.donors = await forEachBatch<{ source_key: string, name: string, employer: string | null, occupation: string | null, city: string | null, state: string | null, entity_tp: string | null }>(
    duck, `select * from named_donors order by source_key`, BATCH, async (rows) => {
      const existing = new Set((await db.query<{ source_key: string }>(
        `select source_key from public.donors where source_key = any($1)`, [rows.map(r => r.source_key)])).rows.map(r => r.source_key))
      const records = rows.map((r) => {
        const plain = firstLast(nameKey(r.name))
        const state = r.state && /^[A-Z]{2}$/i.test(r.state) ? r.state.toLowerCase() : null
        return {
          source_key: r.source_key,
          slug: existing.has(r.source_key) ? null : slugs.take([plain, `${plain} ${state ?? ''}`, `${plain} ${r.city ?? ''} ${state ?? ''}`]),
          kind: r.entity_tp === 'ORG' ? 'organization' : 'individual',
          name: r.name.trim(),
          employer: r.employer,
          occupation: r.occupation,
          city: r.city,
          state
        }
      })
      await db.query(`
        update public.donors d set kind = x.kind, name = x.name, employer = x.employer,
          occupation = x.occupation, city = x.city, state = x.state
        from json_to_recordset($1::json) as x(source_key text, kind text, name text, employer text,
          occupation text, city text, state text)
        where d.source_key = x.source_key
          and (d.kind, d.name, d.employer, d.occupation, d.city, d.state)
            is distinct from (x.kind, x.name, x.employer, x.occupation, x.city, x.state)`,
      [json(records.filter(r => !r.slug))])
      await db.query(`
        insert into public.donors (source_key, slug, kind, name, employer, occupation, city, state)
        select source_key, slug, kind, name, employer, occupation, city, state
        from json_to_recordset($1::json) as x(source_key text, slug text, kind text, name text, employer text,
          occupation text, city text, state text)`,
      [json(records.filter(r => r.slug))])
    })

  counts.aliases = await forEachBatch(duck, `select * from donor_aliases order by all`, BATCH, async (rows) => {
    await db.query(`
      insert into public.donor_aliases (donor_id, raw_name, raw_employer, raw_city, raw_state, confidence, method)
      select d.id, x.raw_name, x.raw_employer, x.raw_city, x.raw_state, 1.0, 'exact'
      from json_to_recordset($1::json) as x(source_key text, raw_name text, raw_employer text, raw_city text, raw_state text)
      join public.donors d on d.source_key = x.source_key
      where not exists (
        select 1 from public.donor_aliases a
        where a.donor_id = d.id and a.method = 'exact' and a.raw_name = x.raw_name
          and a.raw_employer is not distinct from x.raw_employer
          and a.raw_city is not distinct from x.raw_city and a.raw_state is not distinct from x.raw_state)`,
    [json(rows)])
  })

  // Committee donors, one per giving committee, keyed by committee.
  counts.committeeDonors = await forEachBatch<{ committee_id: string }>(
    duck, `select distinct donor_committee_id as committee_id from committee_donor_totals where donor_committee_id is not null order by 1`,
    BATCH, async (rows) => {
      const committees = (await db.query<{ id: string, name: string, slug: string, fec_id: string, has_donor: boolean }>(`
        select c.id, c.name, c.slug, c.fec_id, exists (select 1 from public.donors d where d.committee_id = c.id) as has_donor
        from public.committees c where c.id = any($1::uuid[]) order by c.fec_id`, [rows.map(r => r.committee_id)])).rows
      await db.query(`
        update public.donors d set name = c.name
        from public.committees c
        where d.committee_id = c.id and c.id = any($1::uuid[]) and d.name is distinct from c.name`,
      [committees.filter(c => c.has_donor).map(c => c.id)])
      const records = committees.filter(c => !c.has_donor).map(c => ({
        committee_id: c.id,
        name: c.name,
        slug: slugs.take([c.slug, `${c.name} ${c.fec_id}`])
      }))
      await db.query(`
        insert into public.donors (slug, kind, name, committee_id)
        select slug, 'committee', name, committee_id
        from json_to_recordset($1::json) as x(slug text, name text, committee_id uuid)`,
      [json(records)])
    })

  // Contributions and earmarks from named individual donors.
  const contributions = await replaceRows(db, { table: 'contributions', scope: fecRows, key: ['source_txn_id'] }, async (stage) => {
    counts.contributions += await forEachBatch(duck, `
      select r.recipient_committee_id, r.person_id, n.source_key, r.amount::varchar as amount,
        r.transaction_dt::varchar as contributed_on, r.memo_text as memo, r.filing_id, 'fec-' || r.sub_id as source_txn_id
      from receipt_rows r join named_donors n using (donor_key)
      where r.named and r.row_kind = 'direct'
      order by r.sub_id`, BATCH, async (rows) => {
      await db.query(`
        insert into ${stage} (cycle, recipient_committee_id, recipient_person_id, donor_id, amount,
          contributed_on, memo, filing_id, source_txn_id, as_of)
        select $2, x.recipient_committee_id, x.person_id, d.id, x.amount, x.contributed_on, x.memo, x.filing_id, x.source_txn_id, $3
        from json_to_recordset($1::json) as x(recipient_committee_id uuid, person_id uuid, source_key text, amount numeric,
          contributed_on date, memo text, filing_id text, source_txn_id text)
        join public.donors d on d.source_key = x.source_key`,
      [json(rows), cycle, indiv.asOf])
    })

    // Committee contributions: every pas2 row from a known committee.
    counts.contributions += await forEachBatch(duck, `
      select recipient_committee_id, person_id, donor_committee_id, amount::varchar as amount,
        transaction_dt::varchar as contributed_on, memo_text as memo, filing_id, 'fec-' || sub_id as source_txn_id
      from committee_rows where donor_committee_id is not null
      order by sub_id`, BATCH, async (rows) => {
      await db.query(`
        insert into ${stage} (cycle, recipient_committee_id, recipient_person_id, donor_id, amount,
          contributed_on, memo, filing_id, source_txn_id, as_of)
        select $2, x.recipient_committee_id, x.person_id, d.id, x.amount, x.contributed_on, x.memo, x.filing_id, x.source_txn_id, $3
        from json_to_recordset($1::json) as x(recipient_committee_id uuid, person_id uuid, donor_committee_id uuid,
          amount numeric, contributed_on date, memo text, filing_id text, source_txn_id text)
        join public.donors d on d.committee_id = x.donor_committee_id`,
      [json(rows), cycle, pas2.asOf])
    })
  })

  const earmarks = await replaceRows(db, { table: 'conduit_earmarks', scope: fecRows, key: ['source_txn_id'] }, async (stage) => {
    counts.earmarks = await forEachBatch(duck, `
      select c.committee_id as conduit_committee_id, r.recipient_committee_id, r.person_id, n.source_key,
        r.amount::varchar as amount, r.transaction_dt::varchar as contributed_on, r.memo_text as memo, r.filing_id,
        'fec-' || r.sub_id as source_txn_id
      from receipt_rows r join named_donors n using (donor_key)
      left join committees c on c.fec_id = r.other_id and r.kind = 'earmarked'
      where r.named and r.row_kind = 'earmarked'
      order by r.sub_id`, BATCH, async (rows) => {
      await db.query(`
        insert into ${stage} (cycle, conduit_committee_id, recipient_committee_id, recipient_person_id, donor_id,
          amount, contributed_on, memo, filing_id, source_txn_id, as_of)
        select $2, x.conduit_committee_id, x.recipient_committee_id, x.person_id, d.id, x.amount, x.contributed_on, x.memo,
          x.filing_id, x.source_txn_id, $3
        from json_to_recordset($1::json) as x(conduit_committee_id uuid, recipient_committee_id uuid, person_id uuid,
          source_key text, amount numeric, contributed_on date, memo text, filing_id text, source_txn_id text)
        join public.donors d on d.source_key = x.source_key`,
      [json(rows), cycle, indiv.asOf])
    })
  })

  // Per donor and recipient: named individuals, then committees.
  const donorTotals = await replaceRows(db, { table: 'recipient_donor_totals', scope: federalRows, key: ['person_id', 'donor_id', 'cycle', 'jurisdiction'] }, async (stage) => {
    counts.donorTotals += await forEachBatch(duck, `
      select p.person_id, n.source_key, p.direct::varchar as direct, p.direct_count, p.earmarked::varchar as earmarked,
        p.earmarked_count, p.first_on::varchar as first_on, p.last_on::varchar as last_on, p.max_file::varchar as filing_id
      from pairs p join named_donors n using (donor_key)
      where p.named order by all`, BATCH, async (rows) => {
      await db.query(`
        insert into ${stage} (person_id, donor_id, cycle, direct, direct_count, earmarked,
          earmarked_count, first_on, last_on, as_of, source_filing_id)
        select x.person_id, d.id, $2, x.direct, x.direct_count, x.earmarked, x.earmarked_count, x.first_on, x.last_on, $3, x.filing_id
        from json_to_recordset($1::json) as x(person_id uuid, source_key text, direct numeric, direct_count int,
          earmarked numeric, earmarked_count int, first_on date, last_on date, filing_id text)
        join public.donors d on d.source_key = x.source_key`,
      [json(rows), cycle, indiv.asOf])
    })

    counts.donorTotals += await forEachBatch(duck, `
      select person_id, donor_committee_id, direct::varchar as direct, direct_count, jfc::varchar as jfc, jfc_count,
        first_on::varchar as first_on, last_on::varchar as last_on, max_file::varchar as filing_id
      from committee_donor_totals where donor_committee_id is not null
      order by all`, BATCH, async (rows) => {
      await db.query(`
        insert into ${stage} (person_id, donor_id, cycle, direct, direct_count, jfc, jfc_count,
          first_on, last_on, as_of, source_filing_id)
        select x.person_id, d.id, $2, x.direct, x.direct_count, x.jfc, x.jfc_count, x.first_on, x.last_on, $3, x.filing_id
        from json_to_recordset($1::json) as x(person_id uuid, donor_committee_id uuid, direct numeric, direct_count int,
          jfc numeric, jfc_count int, first_on date, last_on date, filing_id text)
        join public.donors d on d.committee_id = x.donor_committee_id`,
      [json(rows), cycle, committeeAsOf])
    })
  })

  const employerTotals = await replaceRows(db, { table: 'recipient_employer_totals', scope: federalRows, key: ['person_id', 'cycle', 'jurisdiction', 'employer'] }, async (stage) => {
    counts.employerTotals = await forEachBatch(duck, `
      select person_id, employer, direct::varchar as direct, direct_count, earmarked::varchar as earmarked, earmarked_count,
        max_file::varchar as filing_id
      from employer_totals order by all`, BATCH, async (rows) => {
      await db.query(`
        insert into ${stage} (person_id, cycle, employer, direct, direct_count, earmarked,
          earmarked_count, as_of, source_filing_id)
        select x.person_id, $2, x.employer, x.direct, x.direct_count, x.earmarked, x.earmarked_count, $3, x.filing_id
        from json_to_recordset($1::json) as x(person_id uuid, employer text, direct numeric, direct_count int,
          earmarked numeric, earmarked_count int, filing_id text)`,
      [json(rows), cycle, indiv.asOf])
    })
  })

  const stateTotals = await replaceRows(db, { table: 'recipient_state_totals', scope: federalRows, key: ['person_id', 'cycle', 'jurisdiction', 'state'] }, async (stage) => {
    counts.stateTotals = await forEachBatch(duck, `
      select person_id, state, direct::varchar as direct, direct_count, earmarked::varchar as earmarked, earmarked_count,
        max_file::varchar as filing_id
      from state_totals order by all`, BATCH, async (rows) => {
      await db.query(`
        insert into ${stage} (person_id, cycle, state, direct, direct_count, earmarked,
          earmarked_count, as_of, source_filing_id)
        select x.person_id, $2, x.state, x.direct, x.direct_count, x.earmarked, x.earmarked_count, $3, x.filing_id
        from json_to_recordset($1::json) as x(person_id uuid, state text, direct numeric, direct_count int,
          earmarked numeric, earmarked_count int, filing_id text)`,
      [json(rows), cycle, indiv.asOf])
    })
  })

  // Cycle totals: reset this job's columns for the cycle, then write them.
  const figureColumns = OTHER_FIGURES.flatMap(f => [f, `${f}_count`])
  await db.query(`
    update public.recipient_cycle_totals set
      direct_individual = 0, direct_individual_count = 0, direct_pac = 0, direct_pac_count = 0,
      direct_party = 0, direct_party_count = 0, direct_as_of = null, direct_filing_id = null,
      earmarked = 0, earmarked_count = 0, earmarked_as_of = null, earmarked_filing_id = null,
      ${figureColumns.map(c => `${c} = 0`).join(', ')},
      self_as_of = null, self_filing_id = null, jfc_as_of = null, jfc_filing_id = null,
      coordinated_as_of = null, coordinated_filing_id = null, own_transfers_as_of = null, own_transfers_filing_id = null
    where cycle = $1 and jurisdiction = 'us'`, [cycle])
  counts.cycleTotals = await forEachBatch(duck, `
    select person_id, direct_individual::varchar as direct_individual, direct_individual_count,
      direct_pac::varchar as direct_pac, direct_pac_count, direct_party::varchar as direct_party, direct_party_count,
      direct_file::varchar as direct_filing_id, earmarked::varchar as earmarked, earmarked_count,
      earmarked_file::varchar as earmarked_filing_id,
      ${OTHER_FIGURES.map(f => `${f}::varchar as ${f}, ${f}_count`).join(', ')},
      self_file::varchar as self_filing_id, jfc_file::varchar as jfc_filing_id, coordinated_file::varchar as coordinated_filing_id,
      own_file::varchar as own_transfers_filing_id
    from person_totals order by person_id`, BATCH, async (rows) => {
    await db.query(`
      insert into public.recipient_cycle_totals (person_id, cycle, direct_individual, direct_individual_count,
        direct_pac, direct_pac_count, direct_party, direct_party_count, direct_as_of, direct_filing_id,
        earmarked, earmarked_count, earmarked_as_of, earmarked_filing_id,
        ${figureColumns.join(', ')}, self_as_of, self_filing_id, jfc_as_of, jfc_filing_id, coordinated_as_of, coordinated_filing_id,
        own_transfers_as_of, own_transfers_filing_id)
      select x.person_id, $2, x.direct_individual, x.direct_individual_count, x.direct_pac, x.direct_pac_count,
        x.direct_party, x.direct_party_count, $3, x.direct_filing_id, x.earmarked, x.earmarked_count, $4, x.earmarked_filing_id,
        ${figureColumns.map(c => `x.${c}`).join(', ')}, $5, x.self_filing_id, $6, x.jfc_filing_id, $7, x.coordinated_filing_id,
        $7, x.own_transfers_filing_id
      from json_to_recordset($1::json) as x(person_id uuid, direct_individual numeric, direct_individual_count int,
        direct_pac numeric, direct_pac_count int, direct_party numeric, direct_party_count int, direct_filing_id text,
        earmarked numeric, earmarked_count int, earmarked_filing_id text,
        ${OTHER_FIGURES.map(f => `${f} numeric, ${f}_count int`).join(', ')},
        self_filing_id text, jfc_filing_id text, coordinated_filing_id text, own_transfers_filing_id text)
      on conflict (person_id, cycle, jurisdiction) do update set
        direct_individual = excluded.direct_individual, direct_individual_count = excluded.direct_individual_count,
        direct_pac = excluded.direct_pac, direct_pac_count = excluded.direct_pac_count,
        direct_party = excluded.direct_party, direct_party_count = excluded.direct_party_count,
        direct_as_of = excluded.direct_as_of, direct_filing_id = excluded.direct_filing_id,
        earmarked = excluded.earmarked, earmarked_count = excluded.earmarked_count,
        earmarked_as_of = excluded.earmarked_as_of, earmarked_filing_id = excluded.earmarked_filing_id,
        ${figureColumns.map(c => `${c} = excluded.${c}`).join(', ')},
        self_as_of = excluded.self_as_of, self_filing_id = excluded.self_filing_id,
        jfc_as_of = excluded.jfc_as_of, jfc_filing_id = excluded.jfc_filing_id,
        coordinated_as_of = excluded.coordinated_as_of, coordinated_filing_id = excluded.coordinated_filing_id,
        own_transfers_as_of = excluded.own_transfers_as_of, own_transfers_filing_id = excluded.own_transfers_filing_id`,
    [json(rows), cycle, directAsOf, indiv.asOf, selfAsOf, oth.asOf, pas2.asOf])
  })

  // An individual named in an earlier run who no longer reaches the threshold
  // for any recipient in any cycle (after an amendment or refund) is removed,
  // so no name stays public below it. Donors that tags point to are kept.
  const { rowCount } = await db.query(`
    delete from public.donors d
    where d.source_key like 'fec-indiv:%'
      and not exists (select 1 from public.recipient_donor_totals t where t.donor_id = d.id)
      and not exists (select 1 from public.contributions c where c.donor_id = d.id)
      and not exists (select 1 from public.conduit_earmarks e where e.donor_id = d.id)
      and not exists (select 1 from public.tags t where t.holder_donor_id = d.id)`)
  counts.removedDonors = rowCount ?? 0
  const written = { contributions, earmarks, donorTotals, employerTotals, stateTotals }
  log(`${cycle}: rows written: ${Object.entries(written).map(([table, w]) => `${table} +${w.inserted} -${w.deleted}`).join(', ')}`)
  return counts
}

/** Computes and loads one cycle from three Parquet sources. */
export async function ingestCycle(db: Db, duck: DuckDBConnection, cycle: number, indiv: Source, pas2: Source, oth: Source): Promise<CycleCounts> {
  let t = Date.now()
  const ref = await readReference(db, cycle)
  await computeCycle(duck, indiv.parquet, pas2.parquet, oth.parquet, ref)
  log(`${cycle}: computed ${ref.recipients.length} recipient committees in ${secs(t)}`)
  t = Date.now()
  const counts = await loadCycle(db, duck, cycle, indiv, pas2, oth)
  log(`${cycle}: loaded in ${secs(t)} ${JSON.stringify(counts)}`)
  return counts
}

export interface Prepared {
  cycle: number
  indiv: Source
  pas2: Source
  oth: Source
}

/** Downloads, converts and uploads every cycle's files, with no transaction open (see PhasedJob in lib/db.ts). */
export function prepare(db: Db): Promise<Prepared[]> {
  const tempDir = join(cacheDir(), 'duckdb-tmp')
  return readCycles(db, {
    source: 'fec-contributions',
    stored: `select from public.contributions where cycle = $1 and source_txn_id like 'fec-%'`,
    read: async (cycle) => {
      const { duck, close } = await openDuckDb(tempDir)
      try {
        await limitDuckDbTemp(duck, tempDir)
        return {
          cycle,
          indiv: await prepareSource(duck, cycle, 'indiv'),
          pas2: await prepareSource(duck, cycle, 'pas2'),
          oth: await prepareSource(duck, cycle, 'oth')
        }
      } finally {
        close()
      }
    }
  })
}

export async function load(db: Db, prepared: Prepared[]): Promise<JobResult> {
  const tempDir = join(cacheDir(), 'duckdb-tmp')
  let rows = 0
  let asOf: string | null = null
  for (const { cycle, indiv, pas2, oth } of prepared) {
    const { duck, close } = await openDuckDb(tempDir, join(cacheDir(), `fec-contributions-${cycle}.duckdb`))
    try {
      await limitDuckDbTemp(duck, tempDir)
      const counts = await ingestCycle(db, duck, cycle, indiv, pas2, oth)
      rows += counts.donors + counts.committeeDonors + counts.contributions + counts.earmarks
        + counts.donorTotals + counts.employerTotals + counts.cycleTotals
      for (const d of [indiv.asOf, pas2.asOf, oth.asOf]) if (!asOf || d > asOf) asOf = d
    } finally {
      close()
    }
  }
  return { rows, asOf }
}
