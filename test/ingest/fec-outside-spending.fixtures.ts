import type { ApiScheduleE } from '../../ingest/lib/openfec.ts'

// A small independent expenditure file in the shape of the FEC bulk CSV.
// Spenders and candidates match test/ingest/fixtures.ts (CM, LEGISLATORS_*).

const HEADER = 'cand_id,cand_name,spe_id,spe_nam,ele_type,can_office_state,can_office_dis,can_office,cand_pty_aff,exp_amo,exp_date,agg_amo,sup_opp,pur,pay,file_num,amndt_ind,tran_id,image_num,receipt_dat,fec_election_yr,prev_file_num,dissem_dt'

interface Row {
  cand: string
  spender: string
  amount: string
  so: string
  file: string
  amend?: string
  prev?: string
  tran: string
  received: string
  dissem?: string
  spent?: string
  pur?: string
  pay?: string
}

const q = (v: string) => `"${v.replace(/"/g, '""')}"`

const line = (r: Row) => [
  r.cand, 'NAME, CANDIDATE', r.spender, 'SPENDER', 'G', 'WA', '00', 'S', '', r.amount, r.spent ?? '', r.amount, r.so,
  r.pur ?? 'TV AD', r.pay ?? 'VENDOR LLC', r.file, r.amend ?? 'N', r.tran, '202610019000000001', r.received, '2026',
  r.prev ?? '', r.dissem ?? ''
].map(q).join(',')

export const IE_ROWS: Row[] = [
  // 24-hour report 1001, later replaced by its amendment 1002.
  { cand: 'S8WA00194', spender: 'C00000059', amount: '1000', so: 'S', file: '1001', tran: 'SE.1', received: '01-OCT-26', dissem: '30-SEP-26' },
  { cand: 'H6AZ07001', spender: 'C00000059', amount: '500', so: 'O', file: '1001', tran: 'SE.2', received: '01-OCT-26', dissem: '30-SEP-26' },
  // Amendment of 1001: SE.1 corrected to 1200, SE.2 unchanged.
  { cand: 'S8WA00194', spender: 'C00000059', amount: '1200', so: 'S', file: '1002', amend: 'A1', prev: '1001', tran: 'SE.1', received: '03-OCT-26', dissem: '30-SEP-26' },
  { cand: 'H6AZ07001', spender: 'C00000059', amount: '500', so: 'O', file: '1002', amend: 'A1', prev: '1001', tran: 'SE.2', received: '03-OCT-26', dissem: '30-SEP-26' },
  // A later 24-hour report lists SE.1 again, plus a new expenditure.
  { cand: 'S8WA00194', spender: 'C00000059', amount: '1200', so: 'S', file: '1003', tran: 'SE.1', received: '05-OCT-26', dissem: '30-SEP-26' },
  { cand: 'S8WA00194', spender: 'C00000059', amount: '2500.5', so: 'S', file: '1003', tran: 'SE.3', received: '05-OCT-26', dissem: '04-OCT-26', spent: '02-OCT-26', pur: 'TV ad, "Vote" spot' },
  // Two Form 5 style reports reuse a transaction ID for different expenditures.
  { cand: 'h6az07001', spender: 'C00000060', amount: '300', so: 'S', file: '1004', tran: 'F57.000001', received: '10-OCT-26' },
  { cand: 'H6AZ07001', spender: 'C00000060', amount: '400', so: 'S', file: '1005', tran: 'F57.000001', received: '20-OCT-26' },
  // Skipped rows.
  { cand: 'H9XX99999', spender: 'C00000059', amount: '700', so: 'O', file: '1006', tran: 'SE.9', received: '20-OCT-26' },
  { cand: 'P00009423', spender: 'C00000059', amount: '800', so: 'S', file: '1006', tran: 'SE.10', received: '20-OCT-26' },
  { cand: '', spender: 'C00000059', amount: '900', so: 'S', file: '1006', tran: 'SE.11', received: '20-OCT-26' },
  { cand: 'H6AZ07001', spender: 'C00000059', amount: '100', so: '', file: '1006', tran: 'SE.12', received: '20-OCT-26' },
  { cand: 'H6AZ07001', spender: 'C00999999', amount: '9000000000', so: 'O', file: '1007', tran: 'WFT1-1', received: '20-OCT-26' }
]

export const IE_CSV = [HEADER, ...IE_ROWS.map(line)].join('\r\n') + '\r\n'

// Schedule E rows of regular reports, in the shape of OpenFEC /v1/schedules/schedule_e/
// results (only the fields the ingest reads). Matched against IE_ROWS above.

interface ApiRow {
  sub: string
  spender: string
  cand: string
  so: string
  amount: number | null
  file: number
  tran: string | null
  dissem?: string
  spent?: string
  memo?: string
  notice?: boolean
  prev?: number
  recent?: boolean | null
}

const apiRow = (r: ApiRow): ApiScheduleE => ({
  sub_id: r.sub,
  committee_id: r.spender,
  candidate_id: r.cand,
  support_oppose_indicator: r.so,
  expenditure_amount: r.amount,
  expenditure_date: r.spent ?? null,
  dissemination_date: r.dissem ?? null,
  expenditure_description: 'TV AD ',
  payee_name: 'VENDOR LLC',
  file_number: r.file,
  transaction_id: r.tran,
  image_number: `2026102${r.sub}`,
  filing_date: '2026-10-15',
  is_notice: r.notice ?? false,
  memo_code: r.memo ?? null,
  amendment_indicator: r.prev ? 'A' : 'N',
  previous_file_number: r.prev ?? null,
  most_recent: r.recent === undefined ? true : r.recent,
  report_type: 'Q3',
  filing_form: r.spender === 'C00000060' ? 'F5' : 'F3X'
})

export const SCHEDULE_E_ROWS: ApiScheduleE[] = [
  // Same transaction ID and amount as notice 1003:SE.1.
  { sub: '1', spender: 'C00000059', cand: 'S8WA00194', so: 'S', amount: 1200, file: 2001, tran: 'SE.1', dissem: '2026-09-30T00:00:00' },
  // Same transaction ID and date as notice 1002:SE.2, amount corrected from 500.
  { sub: '2', spender: 'C00000059', cand: 'H6AZ07001', so: 'O', amount: 550, file: 2001, tran: 'SE.2', dissem: '2026-09-30' },
  // New transaction IDs; the first restates notice 1003:SE.3 by amount and date, the second is another equal purchase.
  { sub: '3', spender: 'C00000059', cand: 'S8WA00194', so: 'S', amount: 2500.5, file: 2001, tran: 'REG.5', spent: '2026-10-02', dissem: '2026-10-04' },
  { sub: '4', spender: 'C00000059', cand: 'S8WA00194', so: 'S', amount: 2500.5, file: 2001, tran: 'REG.6', dissem: '2026-10-04' },
  // Below the notice thresholds: only on the regular report.
  { sub: '5', spender: 'C00000059', cand: 'H6AZ07001', so: 'O', amount: 75, file: 2001, tran: 'REG.7', dissem: '2026-10-20' },
  // Form 5 report reusing one transaction ID for two expenditures (notices 1004 and 1005).
  { sub: '6', spender: 'C00000060', cand: 'H6AZ07001', so: 'S', amount: 300, file: 2002, tran: 'F57.000001' },
  { sub: '7', spender: 'C00000060', cand: 'h6az07001', so: 'S', amount: 400, file: 2002, tran: 'F57.000001' },
  // Report 2003, replaced by its amendment 2004.
  { sub: '8', spender: 'C00000059', cand: 'S8WA00194', so: 'S', amount: 990, file: 2003, tran: 'AM.1', dissem: '2026-10-15' },
  { sub: '9', spender: 'C00000059', cand: 'S8WA00194', so: 'S', amount: 999, file: 2004, tran: 'AM.1', dissem: '2026-10-15', prev: 2003 },
  // Skipped rows.
  { sub: '10', spender: 'C00000059', cand: 'S8WA00194', so: 'S', amount: 1200, file: 2001, tran: 'SE.1.M', dissem: '2026-09-30', memo: 'X' },
  { sub: '11', spender: 'C00000059', cand: 'P00009423', so: 'S', amount: 800, file: 2001, tran: 'REG.8' },
  { sub: '12', spender: 'C00000059', cand: 'S8WA00194', so: 'S', amount: 10, file: 3001, tran: 'N.1', notice: true },
  { sub: '13', spender: 'C00000059', cand: 'S8WA00194', so: 'S', amount: 20, file: 2000, tran: 'OLD.1', recent: false }
].map(apiRow)
