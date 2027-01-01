// Who funds each PAC, party and other FEC committee: the money the committee
// itself received, from the same bulk files fec-contributions reads (indiv, oth).
// Shown on donor pages as "Funded by".
//
// A job of its own, after fec-contributions and in the same part (lib/parts.ts),
// so it finds that job's Parquet files on disk and downloads nothing. A failure
// here leaves the donations to candidates as loaded.
//
// Who is covered: every committee in public.committees except the House and
// Senate campaign committees whose receipts are already on the candidate's own
// page (the recipients of fec-contributions, rule 1).
//
// Three kinds of money, each its own rows and totals and never added together:
//   direct     contributions to the committee
//   earmarked  contributions passed on by a conduit (ActBlue, WinRed)
//   transfer   transfers in from affiliated and joint fundraising committees
//
// Four kinds of giver:
//   individual    people who gave this committee $1,000 or more in the cycle, by name
//   employer      everyone who gave less, summed by the employer they reported
//   organization  corporations, unions, tribes and others that are not committees
//   committee     PACs, parties and campaigns
//
// Rules, each from the FEC transaction type codes
// (https://www.fec.gov/campaign-finance-data/transaction-type-code-descriptions/).
// Memo entries, duplicates, donor keys and the naming threshold follow rules 3,
// 6 and 7 of fec-contributions.
//
// 1. Contributions: 10 (to a super PAC), 15, 11 (tribes), 15C (a candidate), and
//    30, 31, 32 with their T variants (a party's convention, headquarters and
//    legal accounts) in indiv; 18K, 15Z, 30K, 31K, 32K (from a committee) in oth.
//    Earmarked: 15E, 30E, 31E, 32E. Super PACs have no earmark code and file
//    those gifts as type 10 with a memo such as "EARMARKED CONTRIBUTION THROUGH
//    ACTBLUE", so a contribution with an earmark memo is earmarked too.
//    Transfers: 18G, 30G, 31G, 32G. Loans, interest and offsets are not funding.
//
// 2. What a conduit passes on (24T, 24I) is not its own money: ActBlue's page
//    lists gifts to ActBlue, and the gifts it forwards are on their recipients'.
//
// 3. Refunds (20Y, 21Y, 22Y, 40Y, 41Y, 42Y; 22Z, 42Z to a committee) reduce the
//    kind of that giver's gifts that covers them, direct first, as in rule 5 of
//    fec-contributions. A refund to a giver with no receipts in the file is left
//    out. A corrected refund is filed as a negative refund: it cancels refunds and
//    never adds to gifts (WinRed's 2026 file holds $4.9M more of them than refunds).
//
// 4. Committees named without an ID. In indiv a gift from a committee has a name
//    and no FEC ID. It is linked to a committee when exactly one has that name,
//    and marked as linked by name; otherwise it stays as filed. Money a committee
//    moves between its own accounts (its own ID as the giver) is left out.
//
// 5. Only the ROWS_PER_LIST largest rows of each list are stored, with totals over
//    all of them: a page shows no more, and no more people are named than it shows.
//
// FEC donor data is loaded for display only and is never used for solicitation
// or commercial purposes (52 U.S.C. § 30111(a)(4)).
import { join, resolve } from 'node:path'
import type { DuckDBConnection } from '@duckdb/node-api'
import { json, type Db, type JobResult } from '../lib/db.ts'
import { donorKeySql, employerKeySql, zip5Sql } from '../lib/donor-key.ts'
import { limitDuckDbTemp } from '../lib/disk.ts'
import { createTextTable, forEachBatch, openDuckDb, sqlString } from '../lib/duckdb.ts'
import { replaceRows, type Replaced } from '../lib/replace.ts'
import { readCycles } from '../lib/fec-cycles.ts'
import { earmarkMemoSql, NAME_THRESHOLD, prepareSource, readReference, type Source } from './fec-contributions.ts'

/** After fec-contributions (40), which leaves the Parquet files this job reads. */
export const order = 41

/** Rows stored per list: one committee, kind of giver and kind of money (rule 5). */
export const ROWS_PER_LIST = 50
const BATCH = 5000

const DIRECT_TYPES = ['10', '11', '15', '15C', '30', '30T', '31', '31T', '32', '32T']
const EARMARKED_TYPES = ['15E', '30E', '31E', '32E']
const REFUND_TYPES = ['20Y', '21Y', '22Y', '40Y', '41Y', '42Y']
const COMMITTEE_DIRECT_TYPES = ['15Z', '18K', '30K', '31K', '32K']
const TRANSFER_TYPES = ['18G', '30G', '31G', '32G']
const COMMITTEE_REFUND_TYPES = ['22Z', '42Z']

const sqlList = (values: readonly string[]) => values.map(sqlString).join(', ')

export interface FundingReference {
  /** Committees whose receipts this job adds up. */
  funded: { fec_id: string, committee_id: string }[]
  /** Every committee that can appear as a giver. */
  committees: { fec_id: string, committee_id: string, name: string }[]
}

export async function readFundingReference(db: Db, cycle: number): Promise<FundingReference> {
  const { rows: committees } = await db.query<FundingReference['committees'][number]>(`
    select fec_id, id::text as committee_id, name from public.committees where fec_id is not null`)
  const onCandidatePages = new Set((await readReference(db, cycle)).recipients.map(r => r.fec_id))
  return { committees, funded: committees.filter(c => !onCandidatePages.has(c.fec_id)) }
}

/**
 * Computes one cycle in DuckDB. Leaves two tables for loading:
 * funders (the largest rows of each list) and funding_totals (each list's totals).
 */
export async function computeFunding(duck: DuckDBConnection, indiv: string, oth: string, ref: FundingReference): Promise<void> {
  await createTextTable(duck, 'funded', ['fec_id', 'committee_id'], ref.funded)
  await createTextTable(duck, 'givers', ['fec_id', 'committee_id', 'name'], ref.committees)

  // The committee a name belongs to, for names only one committee has (rule 4).
  await duck.run(`
    create or replace table giver_names as
    select ${employerKeySql('name')} as name_key, any_value(fec_id) as fec_id
    from givers group by 1 having count(*) = 1`)

  // One row per committee and giver as filed, by kind of money; each transaction once.
  await duck.run(`
    create or replace table gifts as
    with src as (
      select cmte_id, tran_id, transaction_tp, name, zip_code, employer, occupation, transaction_dt, transaction_amt,
        null as other_id, file_num, sub_id,
        case when entity_tp in ('PAC', 'COM', 'CCM', 'PTY') then 'committee' when entity_tp = 'ORG' then 'organization'
          else 'individual' end as giver,
        case when transaction_tp in (${sqlList(REFUND_TYPES)}) then 'refund'
          when transaction_tp in (${sqlList(EARMARKED_TYPES)}) or ${earmarkMemoSql('memo_text')} then 'earmarked'
          else 'direct' end as money
      from read_parquet(${sqlString(indiv)})
      where coalesce(memo_cd, '') <> 'X' and transaction_amt is not null
        and transaction_tp in (${sqlList([...DIRECT_TYPES, ...EARMARKED_TYPES, ...REFUND_TYPES])})
        and cmte_id in (select fec_id from funded)
      union all
      select cmte_id, tran_id, transaction_tp, name, zip_code, null, null, transaction_dt, transaction_amt,
        other_id, file_num, sub_id, 'committee',
        case when transaction_tp in (${sqlList(COMMITTEE_REFUND_TYPES)}) then 'refund'
          when transaction_tp in (${sqlList(TRANSFER_TYPES)}) then 'transfer' else 'direct' end
      from read_parquet(${sqlString(oth)})
      where coalesce(memo_cd, '') <> 'X' and transaction_amt is not null
        and transaction_tp in (${sqlList([...COMMITTEE_DIRECT_TYPES, ...TRANSFER_TYPES, ...COMMITTEE_REFUND_TYPES])})
        and cmte_id in (select fec_id from funded)
        and other_id is distinct from cmte_id
    ), once as (
      select * from src
      qualify tran_id is null or row_number() over (
        partition by cmte_id, tran_id, transaction_tp, name, other_id, transaction_dt, transaction_amt
        order by file_num desc nulls last, sub_id desc) = 1
    )
    select cmte_id, giver, money, name, ${zip5Sql('zip_code')} as zip, employer, occupation, other_id,
      sum(transaction_amt) as amount, (count(*) filter (where transaction_amt > 0))::int as gifts,
      min(transaction_dt) as first_on, max(transaction_dt) as last_on, max(file_num) as max_file,
      max((coalesce(transaction_dt, date '1900-01-01'), sub_id)) as recency
    from once
    group by all`)

  await duck.run(`
    create or replace table keyed as
    select g.*, case g.giver
        when 'individual' then ${donorKeySql('g.name', 'g.zip')}
        when 'organization' then ${employerKeySql('g.name')}
        else coalesce(by_id.fec_id, by_name.fec_id, ${employerKeySql('g.name')}) end as funder_key,
      coalesce(by_id.committee_id, named.committee_id) as funder_committee_id,
      by_id.fec_id is null and by_name.fec_id is not null as linked_by_name
    from gifts g
    left join givers by_id on by_id.fec_id = g.other_id
    left join giver_names by_name on g.giver = 'committee' and by_id.fec_id is null
      and by_name.name_key = ${employerKeySql('g.name')} and by_name.fec_id <> g.cmte_id
    left join givers named on named.fec_id = by_name.fec_id`)

  // One row per committee and giver, refunds taken off (rule 3).
  await duck.run(`
    create or replace table giver_sums as
    with sums as (
      select cmte_id, giver, funder_key,
        coalesce(sum(amount) filter (where money = 'direct'), 0) as direct,
        coalesce(sum(gifts) filter (where money = 'direct'), 0)::int as direct_gifts,
        coalesce(sum(amount) filter (where money = 'earmarked'), 0) as earmarked,
        coalesce(sum(gifts) filter (where money = 'earmarked'), 0)::int as earmarked_gifts,
        coalesce(sum(amount) filter (where money = 'transfer'), 0) as transfer,
        coalesce(sum(gifts) filter (where money = 'transfer'), 0)::int as transfer_gifts,
        greatest(coalesce(sum(amount) filter (where money = 'refund'), 0), 0) as refunds,
        min(first_on) filter (where money <> 'refund') as first_on, max(last_on) filter (where money <> 'refund') as last_on,
        max(max_file) as max_file,
        arg_max(name, recency) filter (where money <> 'refund') as name,
        arg_max(employer, recency) filter (where money <> 'refund') as employer,
        arg_max(occupation, recency) filter (where money <> 'refund') as occupation,
        any_value(funder_committee_id) as funder_committee_id, bool_and(linked_by_name) as linked_by_name
      from keyed
      group by all
    ), refunded as (
      select *, case
          when refunds = 0 then 'none'
          when direct_gifts > 0 and direct >= refunds then 'direct'
          when earmarked_gifts > 0 and earmarked >= refunds then 'earmarked'
          when direct_gifts > 0 then 'direct'
          when earmarked_gifts > 0 then 'earmarked'
          else 'none'
        end as refund_from
      from sums
    )
    select * exclude (direct, earmarked, refunds, refund_from),
      direct - case when refund_from = 'direct' then refunds else 0 end as direct,
      earmarked - case when refund_from = 'earmarked' then refunds else 0 end as earmarked
    from refunded
    where direct_gifts > 0 or earmarked_gifts > 0 or transfer_gifts > 0`)

  // Each kind of money on its own rows. People below the threshold become their employer.
  await duck.run(`
    create or replace table funder_rows as
    with people as (
      select *, giver = 'individual'
          and (direct + earmarked < ${NAME_THRESHOLD} or split_part(funder_key, '|', 1) = '') as unnamed,
        ${employerKeySql('employer')} as employer_key
      from giver_sums
    ), by_money as (
      select *, 'direct' as money, direct as amount, direct_gifts as gifts from people where direct_gifts > 0
      union all
      select *, 'earmarked', earmarked, earmarked_gifts from people where earmarked_gifts > 0
      union all
      select *, 'transfer', transfer, transfer_gifts from people where transfer_gifts > 0
    )
    select cmte_id, giver, money, case when giver = 'individual' then md5(funder_key) else funder_key end as funder_key,
      name, case when giver = 'individual' then employer end as employer, case when giver = 'individual' then occupation end as occupation,
      funder_committee_id, linked_by_name, amount, gifts, first_on, last_on, max_file
    from by_money where not unnamed
    union all
    select cmte_id, 'employer', money, employer_key, employer_key, null, null, null, false,
      sum(amount), sum(gifts)::int, min(first_on), max(last_on), max(max_file)
    from by_money where unnamed
    group by cmte_id, money, employer_key`)

  await duck.run(`
    create or replace table funders as
    select f.committee_id, r.* exclude (cmte_id, max_file), r.max_file::varchar as filing_id
    from funder_rows r join funded f on f.fec_id = r.cmte_id
    where r.amount > 0
    qualify row_number() over (partition by r.cmte_id, r.giver, r.money order by r.amount desc, r.funder_key) <= ${ROWS_PER_LIST}`)

  await duck.run(`
    create or replace table funding_totals as
    select f.committee_id, r.giver, r.money, sum(r.amount) as amount, sum(r.gifts)::int as gifts,
      (count(*) filter (where r.amount > 0))::int as funders, max(r.last_on) as last_on, max(r.max_file)::varchar as filing_id
    from funder_rows r join funded f on f.fec_id = r.cmte_id
    group by f.committee_id, r.giver, r.money`)
}

export interface FundingCounts {
  funders: Replaced
  totals: Replaced
  rows: number
}

/**
 * Loads one computed cycle, replacing its rows. The data date is kept on the
 * totals only, so a new weekly file rewrites the rows that changed and no others.
 */
export async function loadFunding(db: Db, duck: DuckDBConnection, cycle: number, indiv: Source, oth: Source): Promise<FundingCounts> {
  let rows = 0
  const scope = `t.cycle = ${cycle}`
  const list = ['committee_id', 'cycle', 'giver', 'money']
  const funders = await replaceRows(db, { table: 'committee_funders', scope, key: [...list, 'funder_key'] }, async (stage) => {
    rows += await forEachBatch(duck, `
      select committee_id, giver, money, funder_key, name, employer, occupation, funder_committee_id, linked_by_name,
        amount::varchar as amount, gifts, first_on::varchar as first_on, last_on::varchar as last_on, filing_id
      from funders order by committee_id, giver, money, funder_key`, BATCH, async (batch) => {
      await db.query(`
        insert into ${stage} (committee_id, cycle, giver, money, funder_key, name, employer, occupation, funder_committee_id,
          linked_by_name, amount, gifts, first_on, last_on, source_filing_id)
        select committee_id, $2, giver, money, funder_key, coalesce(name, ''), employer, occupation, funder_committee_id,
          linked_by_name, amount, gifts, first_on, last_on, filing_id
        from json_to_recordset($1::json) as x(committee_id uuid, giver text, money text, funder_key text, name text, employer text,
          occupation text, funder_committee_id uuid, linked_by_name boolean, amount numeric, gifts int, first_on date, last_on date,
          filing_id text)`,
      [json(batch), cycle])
    })
  })
  const older = indiv.asOf < oth.asOf ? indiv.asOf : oth.asOf
  const totals = await replaceRows(db, { table: 'committee_funding_totals', scope, key: list }, async (stage) => {
    rows += await forEachBatch(duck, `
      select committee_id, giver, money, amount::varchar as amount, gifts, funders, last_on::varchar as last_on, filing_id
      from funding_totals order by committee_id, giver, money`, BATCH, async (batch) => {
      await db.query(`
        insert into ${stage} (committee_id, cycle, giver, money, amount, gifts, funders, last_on, as_of, source_filing_id)
        select committee_id, $2, giver, money, amount, gifts, funders, last_on,
          case when giver = 'committee' then $4::date else $3::date end, filing_id
        from json_to_recordset($1::json) as x(committee_id uuid, giver text, money text, amount numeric, gifts int, funders int,
          last_on date, filing_id text)`,
      [json(batch), cycle, indiv.asOf, older])
    })
  })
  return { funders, totals, rows }
}

/** Computes and loads one cycle from two Parquet sources. */
export async function ingestFunding(db: Db, duck: DuckDBConnection, cycle: number, indiv: Source, oth: Source): Promise<FundingCounts> {
  const seconds = (since: number) => `${((Date.now() - since) / 1000).toFixed(1)}s`
  let started = Date.now()
  await computeFunding(duck, indiv.parquet, oth.parquet, await readFundingReference(db, cycle))
  console.log(`fec-committee-funding: ${cycle}: computed in ${seconds(started)}`)
  started = Date.now()
  const counts = await loadFunding(db, duck, cycle, indiv, oth)
  console.log(`fec-committee-funding: ${cycle}: loaded in ${seconds(started)} ${JSON.stringify(counts)}`)
  return counts
}

export interface Prepared {
  cycle: number
  indiv: Source
  oth: Source
}

const cacheDir = resolve(import.meta.dirname, '../../.cache')

/** Finds each cycle's Parquet files, downloading only what fec-contributions has not (see PhasedJob in lib/db.ts). */
export async function prepare(db: Db): Promise<Prepared[]> {
  const { duck, close } = await openDuckDb(join(cacheDir, 'duckdb-tmp'))
  try {
    await limitDuckDbTemp(duck, join(cacheDir, 'duckdb-tmp'))
    return await readCycles(db, {
      source: 'fec-committee-funding',
      stored: 'select from public.committee_funding_totals where cycle = $1',
      read: async cycle => ({ cycle, indiv: await prepareSource(duck, cycle, 'indiv'), oth: await prepareSource(duck, cycle, 'oth') })
    })
  } finally {
    close()
  }
}

export async function load(db: Db, prepared: Prepared[]): Promise<JobResult> {
  const tempDir = join(cacheDir, 'duckdb-tmp')
  let rows = 0
  let asOf: string | null = null
  for (const { cycle, indiv, oth } of prepared) {
    const { duck, close } = await openDuckDb(tempDir, join(cacheDir, `fec-committee-funding-${cycle}.duckdb`))
    try {
      await limitDuckDbTemp(duck, tempDir)
      rows += (await ingestFunding(db, duck, cycle, indiv, oth)).rows
      for (const date of [indiv.asOf, oth.asOf]) if (!asOf || date > asOf) asOf = date
    } finally {
      close()
    }
  }
  return { rows, asOf }
}
