// Small FEC indiv and pas2 samples for the contributions job. Recipients are the
// committees in ./fixtures.ts: C00100001 (Cantwell, Senate) and C00100002
// (Smith, House). Expected totals are worked out in the comments.
import { INDIV_COLUMNS, PAS2_COLUMNS } from '../../ingest/jobs/fec-contributions.ts'

type Row<C extends readonly string[]> = Partial<Record<C[number], string>>
const line = <C extends readonly string[]>(columns: C, row: Row<C>) => columns.map(c => row[c as C[number]] ?? '').join('|')
const indiv = (row: Row<typeof INDIV_COLUMNS>) => line(INDIV_COLUMNS, { amndt_ind: 'N', rpt_tp: 'Q3', entity_tp: 'IND', ...row })
const pas2 = (row: Row<typeof PAS2_COLUMNS>) => line(PAS2_COLUMNS, { amndt_ind: 'N', rpt_tp: 'Q3', ...row })

export const ACTBLUE = 'C00401224'
export const WINRED = 'C00694323'
export const PARTY = 'C00003418'
export const CONDUIT_PAC = 'C00797670'
export const CANTWELL = 'C00100001'
export const SMITH = 'C00100002'

// Committees beyond ./fixtures.ts CM: two conduits, a party committee and a PAC that forwards earmarks.
export const CM_EXTRA = [
  `${ACTBLUE}|ACTBLUE|T|1 ST||SOMERVILLE|MA|02144|U|V||M|||`,
  `${WINRED}|WINRED|T|1 ST||ARLINGTON|VA|22201|U|V||M|||`,
  `${PARTY}|REPUBLICAN NATIONAL COMMITTEE|T|1 ST||WASHINGTON|DC|20003|U|Y|REP|M|||`,
  `${CONDUIT_PAC}|CONDUIT PAC|T|1 ST||WASHINGTON|DC|20001|U|Q||M|||`
].join('\n')

export const INDIV = [
  // Jane Doe -> Smith: direct 600 + 500 = 1,100 and earmarked 200 (ActBlue). Named.
  indiv({ cmte_id: SMITH, image_num: '202610159000000001', transaction_tp: '15', name: 'DOE, JANE', city: 'PHOENIX', state: 'AZ', zip_code: '85001', employer: 'ACME, INC.', occupation: 'ENGINEER', transaction_dt: '01152026', transaction_amt: '600', tran_id: 'A1', file_num: '100', sub_id: '1' }),
  // The same transaction listed again on a later report: counted once, from file 102.
  indiv({ cmte_id: SMITH, image_num: '202610159000000002', transaction_tp: '15', name: 'DOE, JANE', city: 'PHOENIX', state: 'AZ', zip_code: '85001', employer: 'ACME, INC.', occupation: 'ENGINEER', transaction_dt: '01152026', transaction_amt: '600', tran_id: 'A1', file_num: '102', sub_id: '2' }),
  // Same donor key: title, punctuation and ZIP+4 differ.
  indiv({ cmte_id: SMITH, transaction_tp: '15', name: 'Doe, Jane Mrs.', city: 'PHOENIX', state: 'AZ', zip_code: '850011234', employer: 'ACME CORP', occupation: 'ENGINEER', transaction_dt: '03012026', transaction_amt: '500', tran_id: 'A2', file_num: '101', sub_id: '3' }),
  indiv({ cmte_id: SMITH, transaction_tp: '15E', name: 'DOE, JANE', city: 'PHOENIX', state: 'AZ', zip_code: '85001', employer: 'ACME, INC.', occupation: 'ENGINEER', transaction_dt: '04012026', transaction_amt: '200', other_id: ACTBLUE, tran_id: 'A3', file_num: '101', memo_text: '* EARMARKED CONTRIBUTION: SEE BELOW', sub_id: '4' }),
  // Memo entry (a redesignation): not additional money, skipped.
  indiv({ cmte_id: SMITH, transaction_tp: '15', name: 'DOE, JANE', zip_code: '85001', transaction_dt: '01152026', transaction_amt: '-600', tran_id: 'A4', file_num: '101', memo_cd: 'X', memo_text: 'REDESIGNATION TO GENERAL', sub_id: '5' }),
  // The conduit's own report of Jane's earmark: filed by ActBlue, not the recipient, so skipped.
  indiv({ cmte_id: ACTBLUE, transaction_tp: '24T', name: 'DOE, JANE', zip_code: '85001', transaction_dt: '04012026', transaction_amt: '200', other_id: SMITH, tran_id: 'B1', file_num: '200', memo_text: 'EARMARKED FOR SMITH FOR CONGRESS (C00100002)', sub_id: '6' }),

  // Richard Roe -> Smith: earmarked 800 + 400 through WinRed, then a 300 refund.
  // Net 900 stays below the $1,000 threshold, so Roe is not named; the refund
  // reduces earmarked money because Roe gave no direct money.
  indiv({ cmte_id: SMITH, transaction_tp: '15E', name: 'ROE, RICHARD', city: 'SEATTLE', state: 'WA', zip_code: '98101', employer: 'Acme, Inc.', occupation: 'TEACHER', transaction_dt: '02012026', transaction_amt: '800', other_id: WINRED, tran_id: 'C1', file_num: '101', memo_text: 'EARMARKED FROM WINRED', sub_id: '7' }),
  indiv({ cmte_id: SMITH, transaction_tp: '15E', name: 'ROE, RICHARD', city: 'SEATTLE', state: 'WA', zip_code: '98101', employer: 'Acme, Inc.', occupation: 'TEACHER', transaction_dt: '02022026', transaction_amt: '400', other_id: WINRED, tran_id: 'C2', file_num: '101', memo_text: 'EARMARKED FROM WINRED', sub_id: '8' }),
  indiv({ cmte_id: SMITH, transaction_tp: '22Y', name: 'ROE, RICHARD', city: 'SEATTLE', state: 'WA', zip_code: '98101', transaction_dt: '05012026', transaction_amt: '300', tran_id: 'C3', file_num: '105', sub_id: '9' }),

  // Two small donors with the same employer spelled two ways: SELF-EMPLOYED, 550 in 2.
  indiv({ cmte_id: SMITH, transaction_tp: '15', name: 'POE, EDGAR', city: 'BALTIMORE', state: 'MD', zip_code: '21201', employer: 'SELF EMPLOYED', transaction_dt: '02012026', transaction_amt: '250', tran_id: 'D1', file_num: '101', sub_id: '10' }),
  indiv({ cmte_id: SMITH, transaction_tp: '15', name: 'LEE, ANN', city: 'BALTIMORE', state: 'MD', zip_code: '21201', employer: 'Self-Employed', transaction_dt: '02012026', transaction_amt: '300', tran_id: 'D2', file_num: '101', sub_id: '11' }),

  // Not contributions from others: the candidate's own money (15C) and a committee filed as 15.
  indiv({ cmte_id: SMITH, transaction_tp: '15C', entity_tp: 'CAN', name: 'SMITH, JOHN', zip_code: '85001', transaction_dt: '01012026', transaction_amt: '5000', other_id: 'H6AZ07001', tran_id: 'E1', file_num: '101', sub_id: '12' }),
  indiv({ cmte_id: SMITH, transaction_tp: '15', entity_tp: 'PAC', name: 'SOME PAC', zip_code: '20001', transaction_dt: '01012026', transaction_amt: '1000', tran_id: 'E2', file_num: '101', sub_id: '13' }),

  // John Q Public: 3,300 direct to Cantwell, a 300 refund, and 500 earmarked
  // through a processor that is not a committee (no conduit ID). Named for
  // Cantwell: direct 3,000, earmarked 500. His 200 to Smith is below the
  // threshold and goes to Smith's RETIRED employer total.
  indiv({ cmte_id: CANTWELL, transaction_tp: '15', name: 'PUBLIC, JOHN Q', city: 'SEATTLE', state: 'WA', zip_code: '98101', employer: 'RETIRED', occupation: 'RETIRED', transaction_dt: '06012026', transaction_amt: '3300', tran_id: 'F1', file_num: '110', sub_id: '14' }),
  indiv({ cmte_id: CANTWELL, transaction_tp: '22Y', name: 'PUBLIC, JOHN Q', city: 'SEATTLE', state: 'WA', zip_code: '98101', transaction_dt: '06152026', transaction_amt: '300', tran_id: 'F2', file_num: '111', memo_text: 'REFUND OF EXCESSIVE CONTRIBUTION', sub_id: '15' }),
  indiv({ cmte_id: CANTWELL, transaction_tp: '15E', name: 'PUBLIC, JOHN Q', city: 'SEATTLE', state: 'WA', zip_code: '98101', employer: 'RETIRED', occupation: 'RETIRED', transaction_dt: '07012026', transaction_amt: '500', tran_id: 'F3', file_num: '111', memo_text: 'EARMARK VIA FOURTHWALL, INC. ON 2026-07-01', sub_id: '16' }),
  indiv({ cmte_id: SMITH, transaction_tp: '15', name: 'PUBLIC, JOHN Q', city: 'SEATTLE', state: 'WA', zip_code: '98101', employer: 'RETIRED', occupation: 'RETIRED', transaction_dt: '06012026', transaction_amt: '200', tran_id: 'F4', file_num: '101', sub_id: '17' }),

  // Yu Kim -> Cantwell: 250 direct, 2,000 earmarked, then a 1,000 refund. The
  // direct gift cannot cover the refund, so it reduces earmarked: direct 250,
  // earmarked 1,000. Named (1,250).
  indiv({ cmte_id: CANTWELL, transaction_tp: '15', name: 'KIM, YU', city: 'TACOMA', state: 'WA', zip_code: '98402', employer: 'CITY OF TACOMA', transaction_dt: '08012026', transaction_amt: '250', tran_id: 'J1', file_num: '112', sub_id: '20' }),
  indiv({ cmte_id: CANTWELL, transaction_tp: '15E', name: 'KIM, YU', city: 'TACOMA', state: 'WA', zip_code: '98402', employer: 'CITY OF TACOMA', transaction_dt: '08022026', transaction_amt: '2000', other_id: ACTBLUE, tran_id: 'J2', file_num: '112', sub_id: '21' }),
  indiv({ cmte_id: CANTWELL, transaction_tp: '22Y', name: 'KIM, YU', city: 'TACOMA', state: 'WA', zip_code: '98402', transaction_dt: '08152026', transaction_amt: '1000', tran_id: 'J3', file_num: '113', sub_id: '22' }),

  // A refund to someone with no receipts in the file (an earlier cycle's gift): left out.
  indiv({ cmte_id: SMITH, transaction_tp: '22Y', name: 'GONE, OLD', zip_code: '85001', transaction_dt: '02012026', transaction_amt: '1000', tran_id: 'H1', file_num: '130', sub_id: '19' }),

  // A committee that is not a House or Senate campaign committee: skipped.
  indiv({ cmte_id: 'C00000059', transaction_tp: '15', name: 'DOE, JANE', zip_code: '85001', transaction_dt: '01152026', transaction_amt: '5000', tran_id: 'G1', file_num: '120', sub_id: '18' })
].join('\n')

export const PAS2 = [
  // Hallmark PAC -> Smith: 5,000, then a 1,000 void. direct_pac 4,000 in 1 contribution.
  pas2({ cmte_id: 'C00000059', transaction_tp: '24K', entity_tp: 'CCM', name: 'SMITH FOR CONGRESS', transaction_dt: '03012026', transaction_amt: '5000', other_id: SMITH, cand_id: 'H6AZ07001', tran_id: 'P1', file_num: '300', sub_id: '101' }),
  pas2({ cmte_id: 'C00000059', transaction_tp: '24K', entity_tp: 'CCM', name: 'SMITH FOR CONGRESS', transaction_dt: '03152026', transaction_amt: '-1000', other_id: SMITH, cand_id: 'H6AZ07001', tran_id: 'P2', file_num: '301', memo_text: 'VOID', sub_id: '102' }),
  // Party committee -> Smith: direct_party 5,000.
  pas2({ cmte_id: PARTY, transaction_tp: '24K', entity_tp: 'CCM', name: 'SMITH FOR CONGRESS', transaction_dt: '04012026', transaction_amt: '5000', other_id: SMITH, cand_id: 'H6AZ07001', tran_id: 'P3', file_num: '302', sub_id: '103' }),
  // Outside spending (24E), a memo entry, a forwarded earmark already counted
  // as Smith's 15E, and a contribution to a committee no person is linked to: all skipped.
  pas2({ cmte_id: 'C00000059', transaction_tp: '24E', entity_tp: 'CAN', name: 'SMITH, JOHN', transaction_dt: '05012026', transaction_amt: '10000', other_id: SMITH, cand_id: 'H6AZ07001', tran_id: 'P4', file_num: '303', sub_id: '104' }),
  pas2({ cmte_id: 'C00000060', transaction_tp: '24K', entity_tp: 'CCM', name: 'SMITH FOR CONGRESS', transaction_dt: '05012026', transaction_amt: '1000', other_id: SMITH, cand_id: 'H6AZ07001', tran_id: 'P5', file_num: '304', memo_cd: 'X', sub_id: '105' }),
  pas2({ cmte_id: CONDUIT_PAC, transaction_tp: '24K', entity_tp: 'CCM', name: 'SMITH FOR CONGRESS', transaction_dt: '05012026', transaction_amt: '2500', other_id: SMITH, cand_id: 'H6AZ07001', tran_id: 'P6', file_num: '305', memo_text: 'EARMARK OF JAMES GRAY. TRANSMITTED BY CHECK/EFT', sub_id: '106' }),
  pas2({ cmte_id: 'C00000060', transaction_tp: '24K', entity_tp: 'CCM', name: 'SOMEONE ELSE', transaction_dt: '05012026', transaction_amt: '1000', other_id: 'C00999999', cand_id: 'H6XX00000', tran_id: 'P7', file_num: '306', sub_id: '107' })
].join('\n')
