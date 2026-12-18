// Small See The Money API samples for the Arizona contributions job, in the
// shapes the API returns. Expected totals are worked out in the comments.
import type { ApiCommittee, ApiReport, ApiTransaction, GetJson } from '../../ingest/jobs/az-contributions.ts'

export const FONTES = 100622
export const BREWER = 102139
export const BREWER_MASTER = 90000
export const SMITH = 102200
export const OFFICEHOLDER = 201200033

export const Q1 = '11111111-1111-4111-8111-111111111111'
export const Q2 = '22222222-2222-4222-8222-222222222222'
export const Q3 = '33333333-3333-4333-8333-333333333333'
export const Q4_2024 = '44444444-4444-4444-8444-444444444444'
export const HIDDEN = '55555555-5555-4555-8555-555555555555'

const base: ApiTransaction = {
  committeeId: FONTES, committeeName: 'Fontes For Az', amount: 0, transactionDate: '2026-09-30T00:00:00',
  transactionTypeId: 2, transactionTypeName: 'Contribution from Individuals', transactionFirstName: '',
  transactionMiddleName: null, transactionLastName: '', transactionCity: 'Phoenix', transactionState: 'AZ',
  transactionZipCode: '85018', transactionOccupation: null, transactionEmployer: null, memo: null, entityLastName: null
}
const tx = (row: Partial<ApiTransaction>): ApiTransaction => ({ ...base, ...row })
const indiv = (first: string, last: string, amount: number, row: Partial<ApiTransaction> = {}) =>
  tx({ transactionFirstName: first, transactionLastName: last, amount, ...row })

export const TRANSACTIONS_2026: ApiTransaction[] = [
  // Placeholder rows: skipped.
  tx({ committeeId: OFFICEHOLDER, committeeName: 'Kimberly Yee Officeholder Expense Account', transactionTypeId: -2, transactionTypeName: null, transactionDate: '2026-12-31T00:00:00' }),
  tx({ committeeId: BREWER, committeeName: 'River Brewer For State Representative - District 1', transactionTypeId: -1, transactionTypeName: null }),

  // Fontes (Secretary of State). Itemized individuals: 3,370 over 7 receipts.
  // Jane Doe: 600 + 500 - 100 refund = 1,000, at the threshold: named.
  indiv('Jane', 'Doe', 600, { transactionDate: '2026-01-15T00:00:00', transactionZipCode: '85001', transactionEmployer: 'ACME, INC.', transactionOccupation: 'Engineer' }),
  indiv('Jane', 'Doe', 500, { transactionDate: '2026-05-01T00:00:00', transactionZipCode: '85001-1234', transactionEmployer: 'ACME, INC.', transactionOccupation: 'Engineer' }),
  indiv('Jane', 'Doe', -100, { transactionDate: '2026-06-01T00:00:00', transactionZipCode: '85001', transactionTypeId: 43, transactionTypeName: 'Refund Contribution from Individual' }),
  // Two identical 10 gifts: two receipts with distinct IDs. Below the threshold: NOT EMPLOYED.
  indiv('Michael', 'Kucharo', 10, { transactionEmployer: 'Not Employed', transactionOccupation: 'Not Employed' }),
  indiv('Michael', 'Kucharo', 10, { transactionEmployer: 'Not Employed', transactionOccupation: 'Not Employed' }),
  indiv('Teresa', 'Gerschutz', 250, { transactionCity: 'Tucson', transactionZipCode: '85750', transactionEmployer: 'NOT EMPLOYED' }),
  indiv('Brian', 'Oregan', 600, { transactionCity: 'Berkeley', transactionState: 'CA', transactionZipCode: '94707', transactionEmployer: 'Self Employed' }),
  // After the last report: credited to the latest one (Q3). 1,500: named.
  indiv('Yu', 'Kim', 1500, { transactionDate: '2026-11-01T00:00:00', transactionCity: 'Tempe', transactionZipCode: '85281', transactionEmployer: 'City of Tempe', transactionOccupation: 'Planner' }),
  // A refund to a donor with no receipts from Fontes this cycle: left out.
  indiv('Carol', 'Garner', -500, { transactionMiddleName: 'F.', transactionCity: 'Peoria', transactionZipCode: '85381', transactionTypeId: 43, transactionTypeName: 'Refund Contribution from Individual' }),
  // Unitemized lump sum: logged, not counted.
  tx({ amount: 119246.96, transactionTypeId: 5, transactionTypeName: 'In-State Contributions $100 or Less', transactionLastName: 'Multiple Contributors' }),
  // The candidate's own money and a loan: other types, skipped.
  indiv('Adrian', 'Fontes', 5000, { transactionTypeId: 9, transactionTypeName: 'Contribution from Candidate' }),
  indiv('Adrian', 'Fontes', 2500, { transactionTypeId: 30, transactionTypeName: 'Loans Received' }),
  // PAC: 2,000 + 300 in kind = 2,300 over 2 receipts, one donor.
  tx({ amount: 2000, transactionTypeId: 115, transactionTypeName: 'Contributions from PACs', transactionLastName: 'National Federation of Independent Business Arizona Political Action Committee', transactionCity: 'Nashville', transactionState: 'TN', transactionZipCode: '37214' }),
  tx({ amount: 300, transactionDate: '2026-09-15T00:00:00', transactionTypeId: 185, transactionTypeName: 'PAC In-Kind Contribution', transactionLastName: 'NATIONAL FEDERATION OF INDEPENDENT BUSINESS ARIZONA POLITICAL ACTION COMMITTEE', memo: 'Event space' }),

  // Brewer (State Representative, no reports). Individuals 1,250 over 2; party 7,500.
  indiv('Jane', 'Doe', 1200, { committeeId: BREWER, committeeName: 'River Brewer For State Representative - District 1', transactionDate: '2026-08-01T00:00:00', transactionZipCode: '85001', transactionEmployer: 'Acme Corp', transactionOccupation: 'Engineer' }),
  indiv('Pat', 'Roe', 50, { committeeId: BREWER, committeeName: 'River Brewer For State Representative - District 1', transactionState: '', transactionZipCode: '' }),
  tx({ committeeId: BREWER, committeeName: 'River Brewer For State Representative - District 1', amount: 7500, transactionTypeId: 116, transactionTypeName: 'Contributions from Parties', transactionLastName: 'Republican Legislative District 4', transactionCity: 'Buckeye', transactionZipCode: '85326' }),

  // John Smith (State Senate, party N/A): 100 from one donor.
  indiv('Sam', 'Lee', 100, { committeeId: SMITH, committeeName: 'John Smith For State Senate', transactionCity: 'Mesa', transactionZipCode: '85201' }),

  // An officeholder expense account: not a candidate committee, skipped.
  indiv('Jane', 'Doe', 5000, { committeeId: OFFICEHOLDER, committeeName: 'Kimberly Yee Officeholder Expense Account', transactionZipCode: '85001' })
]

export const TRANSACTIONS_2024: ApiTransaction[] = [
  indiv('Sam', 'Lee', 300, { transactionDate: '2024-10-01T00:00:00', transactionCity: 'Mesa', transactionZipCode: '85201' })
]

const committee = (c: Partial<ApiCommittee['committee']> & { committeeId: number }): ApiCommittee => ({
  committee: {
    committeeName: null, masterCommitteeId: c.committeeId, committeeTypeName: 'Candidate', candidate: null,
    officeName: null, partyName: null, ...c
  }
})

export const COMMITTEES: Record<number, ApiCommittee> = {
  [FONTES]: committee({ committeeId: FONTES, committeeName: 'Fontes for AZ', candidate: 'Fontes, Adrian', officeName: 'Secretary of State', partyName: 'Democratic' }),
  [BREWER]: committee({ committeeId: BREWER, masterCommitteeId: BREWER_MASTER, committeeName: 'River Brewer For State Representative - District 1', candidate: 'Brewer, River', officeName: 'State Representative - District 1', partyName: 'Republican' }),
  [SMITH]: committee({ committeeId: SMITH, committeeName: 'John Smith For State Senate', candidate: 'Smith, John', officeName: 'State Senator - District No. 7', partyName: 'N/A' }),
  [OFFICEHOLDER]: committee({ committeeId: OFFICEHOLDER, committeeName: 'Kimberly Yee Officeholder Expense Account', committeeTypeName: 'Officeholder Expenses', candidate: 'Yee, Kimberly', officeName: 'State Treasurer' })
}

const report = (guid: string, name: string, end: string, filed = end, isPublic = true): ApiReport => ({
  reportFileURL: `https://seethemoney.az.gov/PublicReports/${end.slice(-4)}/${guid}.pdf`,
  reportInstanceName: name, filingPeriodEndDate: end, filingDate: filed, committeeId: FONTES, isPublic
})

// Out of order, as the API returns them.
export const REPORTS: Record<number, ApiReport[]> = {
  [FONTES]: [
    report(Q3, '2026 - Quarter 3', '10/15/2026'),
    report(Q1, '2026 - Quarter 1', '04/15/2026'),
    report(HIDDEN, '2026 - Quarter 2 (draft)', '07/10/2026', '07/10/2026', false),
    report(Q2, '2026 - Quarter 2', '07/15/2026'),
    report(Q4_2024, '2024 - Quarter 4', '01/15/2025')
  ],
  [BREWER]: [],
  [SMITH]: [],
  [OFFICEHOLDER]: []
}

/** A fake API: pages of transactions by cycle ID, committees and reports. Records every path asked for. */
export function fixtureApi(transactions: Record<number, ApiTransaction[]> = { 44: TRANSACTIONS_2026, 43: TRANSACTIONS_2024 }) {
  const requests: string[] = []
  const get: GetJson = async (path) => {
    requests.push(path)
    const url = new URL(path, 'https://example.test')
    if (url.pathname === '/api/transactions/search') {
      const rows = transactions[Number(url.searchParams.get('cycleId'))] ?? []
      const page = Number(url.searchParams.get('page'))
      const size = Number(url.searchParams.get('pageSize'))
      return { page, pageSize: size, totalCount: rows.length, data: rows.slice((page - 1) * size, page * size) }
    }
    const m = /^\/api\/committees\/(\d+)(\/reports)?$/.exec(url.pathname)
    if (m) return m[2] ? REPORTS[Number(m[1])] ?? [] : COMMITTEES[Number(m[1])]
    throw new Error(`GET ${path}: not in the fixtures`)
  }
  return { get, requests }
}
