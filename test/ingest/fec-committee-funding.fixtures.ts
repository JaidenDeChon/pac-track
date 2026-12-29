// Small FEC indiv and oth samples for the committee funding job. The funded committees are
// ACME_PAC (a PAC), SUPER_PAC and the party committee; totals are worked out in the comments.
import { INDIV_COLUMNS, OTH_COLUMNS } from '../../ingest/jobs/fec-contributions.ts'
import { ACME_PAC, ACTBLUE, JFC, PARTY, SMITH } from './fec-contributions.fixtures'

type Row = Partial<Record<(typeof INDIV_COLUMNS)[number], string>>
let id = 0
const line = (columns: readonly string[], row: Row) => {
  id += 1
  const full: Row = { amndt_ind: 'N', rpt_tp: 'Q3', entity_tp: 'IND', tran_id: `T${id}`, sub_id: String(id), transaction_dt: '03012026', file_num: '500', ...row }
  return columns.map(c => full[c as keyof Row] ?? '').join('|')
}
const indiv = (row: Row) => line(INDIV_COLUMNS, row)
const oth = (row: Row) => line(OTH_COLUMNS, row)

export const HALLMARK = 'C00000059'
export const SUPER_PAC = 'C00900010'
export const TWIN_A = 'C00900011'
export const TWIN_B = 'C00900012'

export const CM_FUNDING = [
  `${SUPER_PAC}|BIG RIVER PAC|T|1 ST||DENVER|CO|80201|U|O||Q|||`,
  // Two committees with one name: a gift that gives the name alone is linked to neither.
  `${TWIN_A}|TWIN PAC|T|1 ST||DENVER|CO|80201|U|N||Q|||`,
  `${TWIN_B}|TWIN PAC|T|1 ST||AUSTIN|TX|78701|U|N||Q|||`
].join('\n')

const LEE = { name: 'LEE, ANA', zip_code: '750011234', city: 'DALLAS', state: 'TX', employer: 'ACME CORP', occupation: 'ENGINEER' }
const FINN = { name: 'FINN, HUCK', zip_code: '75002', employer: 'RIVER CO.' }
const ACTBLUE_MEMO = '* EARMARKED CONTRIBUTION THROUGH ACTBLUE ON 06/28/2026'

export const FUNDING_INDIV = [
  // Ana Lee -> Acme PAC: 900 + 400 direct, 200 earmarked, a 300 refund. Named: direct 1,000, earmarked 200.
  indiv({ cmte_id: ACME_PAC, transaction_tp: '15', transaction_amt: '900', tran_id: 'L1', file_num: '501', ...LEE }),
  // The same transaction on a later report counts once, from the later filing.
  indiv({ cmte_id: ACME_PAC, transaction_tp: '15', transaction_amt: '900', tran_id: 'L1', file_num: '502', ...LEE }),
  indiv({ cmte_id: ACME_PAC, transaction_tp: '15', transaction_amt: '400', transaction_dt: '05012026', ...LEE, name: 'Lee, Ana Ms.', occupation: 'CHIEF ENGINEER' }),
  indiv({ cmte_id: ACME_PAC, transaction_tp: '15E', transaction_amt: '200', other_id: ACTBLUE, ...LEE }),
  indiv({ cmte_id: ACME_PAC, transaction_tp: '22Y', transaction_amt: '300', file_num: '510', ...LEE }),
  // Another Ana Lee, by ZIP code: a second person, 1,500.
  indiv({ cmte_id: ACME_PAC, transaction_tp: '15', transaction_amt: '1500', ...LEE, zip_code: '98101', employer: 'RETIRED', occupation: 'RETIRED' }),
  // Two people below $1,000 with one employer, spelled two ways: RIVER CO, 700 in 2.
  indiv({ cmte_id: ACME_PAC, transaction_tp: '15', transaction_amt: '300', ...FINN }),
  indiv({ cmte_id: ACME_PAC, transaction_tp: '15', transaction_amt: '400', name: 'SAWYER, TOM', zip_code: '75002', employer: 'River Co' }),
  // Negative refund (a corrected one) for someone who gave 50: never adds to the gift.
  indiv({ cmte_id: ACME_PAC, transaction_tp: '15', transaction_amt: '50', name: 'GAAL, KIT', zip_code: '75003', employer: 'NONE' }),
  indiv({ cmte_id: ACME_PAC, transaction_tp: '22Y', transaction_amt: '-239760', name: 'GAAL, KIT', zip_code: '75003' }),
  // Memo entries, conduit pass-throughs and refunds to people with no gifts on file: not counted.
  indiv({ cmte_id: ACME_PAC, transaction_tp: '15', transaction_amt: '9999', memo_cd: 'X', ...LEE }),
  indiv({ cmte_id: ACTBLUE, transaction_tp: '24T', transaction_amt: '200', other_id: ACME_PAC, ...LEE }),
  indiv({ cmte_id: ACME_PAC, transaction_tp: '22Y', transaction_amt: '800', name: 'GONE, OLD', zip_code: '75009' }),
  // Money with no name is never a named donor, whatever its size.
  indiv({ cmte_id: ACME_PAC, transaction_tp: '15', transaction_amt: '2000', name: '', zip_code: '75010', employer: '' }),
  // A campaign committee's receipts are on the candidate's page: left out here.
  indiv({ cmte_id: SMITH, transaction_tp: '15', transaction_amt: '3000', ...LEE }),

  // Super PAC: 5,000 direct and 2,000 through ActBlue, both filed as type 10.
  indiv({ cmte_id: SUPER_PAC, transaction_tp: '10', transaction_amt: '5000', ...LEE }),
  indiv({ cmte_id: SUPER_PAC, transaction_tp: '10', transaction_amt: '2000', memo_text: ACTBLUE_MEMO, ...LEE }),
  // Organizations by name, one name spelled two ways: 70,000 in 2.
  indiv({ cmte_id: SUPER_PAC, transaction_tp: '10', entity_tp: 'ORG', transaction_amt: '50000', name: 'ONE RIVER, INC.' }),
  indiv({ cmte_id: SUPER_PAC, transaction_tp: '10', entity_tp: 'ORG', transaction_amt: '20000', name: 'ONE RIVER INC' }),
  // Committees named without an ID: Acme PAC is the only one of its name, Twin PAC is not.
  indiv({ cmte_id: SUPER_PAC, transaction_tp: '10', entity_tp: 'PAC', transaction_amt: '8000', name: 'ACME CORP PAC' }),
  indiv({ cmte_id: SUPER_PAC, transaction_tp: '10', entity_tp: 'PAC', transaction_amt: '6000', name: 'TWIN PAC' })
].join('\n')

export const FUNDING_OTH = [
  // Party committee: 5,000 + 2,500 in contributions from Hallmark's PAC less a 500 refund, and
  // 30,000 in transfers from the joint fundraising committee. The share memo (18J) is not counted.
  oth({ cmte_id: PARTY, transaction_tp: '18K', entity_tp: 'PAC', transaction_amt: '5000', name: 'HALLMARK PAC', other_id: HALLMARK }),
  oth({ cmte_id: PARTY, transaction_tp: '31K', entity_tp: 'PAC', transaction_amt: '2500', name: 'HALLMARK PAC', other_id: HALLMARK }),
  oth({ cmte_id: PARTY, transaction_tp: '22Z', entity_tp: 'PAC', transaction_amt: '500', name: 'HALLMARK PAC', other_id: HALLMARK }),
  oth({ cmte_id: PARTY, transaction_tp: '18G', entity_tp: 'COM', transaction_amt: '30000', name: 'SMITH VICTORY', other_id: JFC, file_num: '520' }),
  oth({ cmte_id: PARTY, transaction_tp: '18J', entity_tp: 'PAC', transaction_amt: '1000', name: 'HALLMARK PAC', other_id: HALLMARK, memo_cd: 'X' }),
  // Between a committee's own accounts, and a bank loan: not funding.
  oth({ cmte_id: PARTY, transaction_tp: '18G', entity_tp: 'PTY', transaction_amt: '7777', name: 'OWN ACCOUNT', other_id: PARTY }),
  oth({ cmte_id: PARTY, transaction_tp: '16F', entity_tp: 'ORG', transaction_amt: '8888', name: 'BANK' }),
  // Acme PAC gives the super PAC another 1,000, with its ID: one row with the gift filed by name.
  oth({ cmte_id: SUPER_PAC, transaction_tp: '18K', entity_tp: 'PAC', transaction_amt: '1000', name: 'ACME CORP PAC', other_id: ACME_PAC })
].join('\n')
