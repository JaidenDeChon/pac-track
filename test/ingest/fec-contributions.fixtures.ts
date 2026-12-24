// Small FEC indiv, pas2 and oth samples for the contributions job. Recipients are the
// committees in ./fixtures.ts: C00100001 (Cantwell, Senate) and C00100002
// (Smith, House). Expected totals are worked out in the comments.
import { INDIV_COLUMNS, OTH_COLUMNS, PAS2_COLUMNS } from '../../ingest/jobs/fec-contributions.ts'

type Row<C extends readonly string[]> = Partial<Record<C[number], string>>
const line = <C extends readonly string[]>(columns: C, row: Row<C>) => columns.map(c => row[c as C[number]] ?? '').join('|')
const indiv = (row: Row<typeof INDIV_COLUMNS>) => line(INDIV_COLUMNS, { amndt_ind: 'N', rpt_tp: 'Q3', entity_tp: 'IND', ...row })
const pas2 = (row: Row<typeof PAS2_COLUMNS>) => line(PAS2_COLUMNS, { amndt_ind: 'N', rpt_tp: 'Q3', ...row })
const oth = (row: Row<typeof OTH_COLUMNS>) => line(OTH_COLUMNS, { amndt_ind: 'N', rpt_tp: 'Q3', ...row })

export const ACTBLUE = 'C00401224'
export const WINRED = 'C00694323'
export const PARTY = 'C00003418'
export const CONDUIT_PAC = 'C00797670'
export const ACME_PAC = 'C00000061'
export const JFC = 'C00900001'
export const CANTWELL = 'C00100001'
export const SMITH = 'C00100002'
/** Smith's earlier campaign committee: its gifts to Smith's current campaign are rule 12, not PAC money. */
export const OLD_SMITH = 'C00100003'

// Committees beyond ./fixtures.ts CM: two conduits, a party committee, a PAC that forwards
// earmarks, a PAC that gives through a joint fundraising committee, and that JFC (designation J).
export const CM_EXTRA = [
  `${ACME_PAC}|ACME CORP PAC|T|1 ST||DALLAS|TX|75201|B|Q||M|C|ACME CORP|`,
  `${JFC}|SMITH VICTORY COMMITTEE|T|1 ST||PHOENIX|AZ|85001|J|N||Q|||`,
  `${ACTBLUE}|ACTBLUE|T|1 ST||SOMERVILLE|MA|02144|U|V||M|||`,
  `${WINRED}|WINRED|T|1 ST||ARLINGTON|VA|22201|U|V||M|||`,
  `${PARTY}|REPUBLICAN NATIONAL COMMITTEE|T|1 ST||WASHINGTON|DC|20003|U|Y|REP|M|||`,
  `${CONDUIT_PAC}|CONDUIT PAC|T|1 ST||WASHINGTON|DC|20001|U|Q||M|||`,
  `${OLD_SMITH}|SMITH FOR CONGRESS 2024|T|1 ST||PHOENIX|AZ|85001|P|H|REP|Q|||H6AZ07001`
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
  pas2({ cmte_id: 'C00000060', transaction_tp: '24K', entity_tp: 'CCM', name: 'SOMEONE ELSE', transaction_dt: '05012026', transaction_amt: '1000', other_id: 'C00999999', cand_id: 'H6XX00000', tran_id: 'P7', file_num: '306', sub_id: '107' }),

  // Acme PAC -> Smith, three 24K rows. The first is a check to Smith's joint
  // fundraising committee (the JFC reports it as an 18K two days later, and Acme
  // did not report a gift to the JFC): JFC-routed, not direct. The second has a
  // matching JFC receipt that Acme itself reported as a gift to the JFC, so it
  // stays direct; the third's JFC receipt of the same amount is 76 days later.
  // direct_pac from Acme: 1,000 + 500 = 1,500 in 2.
  pas2({ cmte_id: ACME_PAC, transaction_tp: '24K', entity_tp: 'CCM', name: 'SMITH FOR CONGRESS', transaction_dt: '06012026', transaction_amt: '2000', other_id: SMITH, cand_id: 'H6AZ07001', tran_id: 'Q1', file_num: '289', sub_id: '108' }),
  pas2({ cmte_id: ACME_PAC, transaction_tp: '24K', entity_tp: 'CCM', name: 'SMITH FOR CONGRESS', transaction_dt: '06102026', transaction_amt: '1000', other_id: SMITH, cand_id: 'H6AZ07001', tran_id: 'Q2', file_num: '290', sub_id: '109' }),
  pas2({ cmte_id: ACME_PAC, transaction_tp: '24K', entity_tp: 'CCM', name: 'SMITH FOR CONGRESS', transaction_dt: '07012026', transaction_amt: '500', other_id: SMITH, cand_id: 'H6AZ07001', tran_id: 'Q3', file_num: '291', sub_id: '110' }),
  // The JFC's own transfer to Smith, filed as a 24K: a transfer, not a PAC contribution.
  pas2({ cmte_id: JFC, transaction_tp: '24K', entity_tp: 'CCM', name: 'SMITH FOR CONGRESS', transaction_dt: '10012026', transaction_amt: '3000', other_id: SMITH, cand_id: 'H6AZ07001', tran_id: 'Q7', file_num: '402', sub_id: '114' }),
  // The second Hallmark committee voids a check from the last cycle: a negative
  // committee row (-750, no contributions) that stays in direct_pac.
  pas2({ cmte_id: 'C00000060', transaction_tp: '24K', entity_tp: 'CCM', name: 'SMITH FOR CONGRESS', transaction_dt: '02012026', transaction_amt: '-750', other_id: SMITH, cand_id: 'H6AZ07001', tran_id: 'Q4', file_num: '292', memo_text: 'VOID OF 2024 CHECK', sub_id: '113' }),
  // Coordinated party expenditure for Smith (by candidate ID): 10,000. The memo entry is skipped.
  pas2({ cmte_id: PARTY, transaction_tp: '24C', entity_tp: 'ORG', name: 'MEDIA BUYERS LLC', transaction_dt: '09012026', transaction_amt: '10000', other_id: 'H6AZ07001', cand_id: 'H6AZ07001', tran_id: 'Q5', file_num: '307', sub_id: '111' }),
  pas2({ cmte_id: PARTY, transaction_tp: '24C', entity_tp: 'ORG', name: 'MEDIA BUYERS LLC', transaction_dt: '09012026', transaction_amt: '500', other_id: 'H6AZ07001', cand_id: 'H6AZ07001', tran_id: 'Q6', file_num: '307', memo_cd: 'X', sub_id: '112' }),
  // Smith's earlier campaign committee gives 2,500 to the current one (rule 12):
  // own_committee_transfers, not direct_pac, and the old committee is not a donor.
  pas2({ cmte_id: OLD_SMITH, transaction_tp: '24K', entity_tp: 'CCM', name: 'SMITH FOR CONGRESS', transaction_dt: '08012026', transaction_amt: '2500', other_id: SMITH, cand_id: 'H6AZ07001', tran_id: 'Q8', file_num: '308', sub_id: '115' })
].join('\n')

export const OTH = [
  // The JFC's receipts from Acme: 2,000 (matches Acme's first pas2 row), 1,000
  // (claimed by Acme's own 24K to the JFC below) and 500 (too late to match).
  oth({ cmte_id: JFC, transaction_tp: '18K', entity_tp: 'PAC', name: 'ACME CORP PAC', transaction_dt: '06032026', transaction_amt: '2000', other_id: ACME_PAC, tran_id: 'J1', file_num: '400', sub_id: '201' }),
  oth({ cmte_id: JFC, transaction_tp: '18K', entity_tp: 'PAC', name: 'ACME CORP PAC', transaction_dt: '06122026', transaction_amt: '1000', other_id: ACME_PAC, tran_id: 'J2', file_num: '400', sub_id: '202' }),
  oth({ cmte_id: ACME_PAC, transaction_tp: '24K', entity_tp: 'PAC', name: 'SMITH VICTORY COMMITTEE', transaction_dt: '06102026', transaction_amt: '1000', other_id: JFC, tran_id: 'J3', file_num: '293', sub_id: '203' }),
  oth({ cmte_id: JFC, transaction_tp: '18K', entity_tp: 'PAC', name: 'ACME CORP PAC', transaction_dt: '09152026', transaction_amt: '500', other_id: ACME_PAC, tran_id: 'J4', file_num: '401', sub_id: '204' }),
  // The JFC transfers 3,000 to Smith; Smith reports it (18G) with Acme's share as a memo (18J).
  oth({ cmte_id: JFC, transaction_tp: '24G', entity_tp: 'CCM', name: 'SMITH FOR CONGRESS', transaction_dt: '10012026', transaction_amt: '3000', other_id: SMITH, tran_id: 'J5', file_num: '402', sub_id: '205' }),
  oth({ cmte_id: SMITH, transaction_tp: '18G', entity_tp: 'COM', name: 'SMITH VICTORY COMMITTEE', transaction_dt: '10052026', transaction_amt: '3000', other_id: JFC, tran_id: 'K1', file_num: '106', sub_id: '206' }),
  oth({ cmte_id: SMITH, transaction_tp: '18J', entity_tp: 'PAC', name: 'ACME CORP PAC', transaction_dt: '10052026', transaction_amt: '1800', other_id: ACME_PAC, tran_id: 'K2', file_num: '106', memo_cd: 'X', memo_text: 'JFC MEMO: SMITH VICTORY COMMITTEE', sub_id: '207' }),
  oth({ cmte_id: SMITH, transaction_tp: '15J', entity_tp: 'IND', name: 'DOE, JANE', zip_code: '85001', transaction_dt: '10052026', transaction_amt: '1200', other_id: JFC, tran_id: 'K3', file_num: '106', memo_cd: 'X', sub_id: '208' }),
  // A transfer from a committee that is not a JFC: not in jfc_transfers.
  oth({ cmte_id: SMITH, transaction_tp: '18G', entity_tp: 'COM', name: 'HALLMARK', transaction_dt: '10062026', transaction_amt: '700', other_id: 'C00000060', tran_id: 'K4', file_num: '106', sub_id: '212' }),
  // Self-funding: a 10,000 loan from the candidate, a 4,000 repayment, and a memo loan entry (skipped).
  oth({ cmte_id: SMITH, transaction_tp: '16C', entity_tp: 'CAN', name: 'SMITH, JOHN', transaction_dt: '01022026', transaction_amt: '10000', other_id: 'H6AZ07001', tran_id: 'L1', file_num: '101', sub_id: '209' }),
  oth({ cmte_id: SMITH, transaction_tp: '20C', entity_tp: 'CAN', name: 'SMITH, JOHN', transaction_dt: '11012026', transaction_amt: '4000', other_id: 'H6AZ07001', tran_id: 'L2', file_num: '107', sub_id: '210' }),
  oth({ cmte_id: SMITH, transaction_tp: '16C', entity_tp: 'CAN', name: 'SMITH, JOHN', transaction_dt: '01022026', transaction_amt: '999', other_id: 'H6AZ07001', tran_id: 'L3', file_num: '101', memo_cd: 'X', sub_id: '211' })
].join('\n')
