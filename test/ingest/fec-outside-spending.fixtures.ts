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
