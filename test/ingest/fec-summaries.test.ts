import { describe, expect, it } from 'vitest'
import { amount, toCommitteeSummaries, toSummaries, usDate, WEBALL_COLUMNS, WEBK_COLUMNS } from '../../ingest/jobs/fec-summaries.ts'
import { WEBALL, WEBK } from './fec-summaries.fixtures'

describe('FEC candidate summaries', () => {
  it('reads the 30 weball columns', () => {
    expect(WEBALL_COLUMNS).toHaveLength(30)
    expect(WEBALL.split('\n')[0].split('|')).toHaveLength(30)
  })

  it('keeps money as exact two-place decimals and rejects anything else', () => {
    expect(amount('5000000.5')).toBe('5000000.50')
    expect(amount('-12')).toBe('-12.00')
    expect(amount('.09')).toBe('0.09')
    expect(amount('-.5')).toBe('-0.50')
    expect(amount(null)).toBe('0.00')
    expect(() => amount('-', 'COH_COP')).toThrow(/bad COH_COP/)
    expect(() => amount('1,000', 'TTL_RECEIPTS')).toThrow(/bad TTL_RECEIPTS/)
  })

  it('reads coverage end dates as ISO dates', () => {
    expect(usDate('09/30/2026')).toBe('2026-09-30')
    expect(usDate(null)).toBeNull()
    expect(usDate('2026-09-30')).toBeNull()
  })

  it('maps each candidate once, with the summary file as source', () => {
    const rows = toSummaries(WEBALL, '2026-12-13', 'weball26')
    expect(rows.map(r => r.fec_candidate_id)).toEqual(['H6AZ07001', 'H6AZ09999', 'S8WA00194'])
    expect(rows[2]).toEqual({
      fec_candidate_id: 'S8WA00194',
      coverage_end_on: '2026-09-30',
      as_of: '2026-12-13',
      source_file: 'weball26',
      receipts: '5000000.50',
      individual_contributions: '4200000.00',
      committee_contributions: '300000.00',
      party_contributions: '12000.00',
      candidate_contributions: '0.00',
      candidate_loans: '0.00',
      other_loans: '0.00',
      candidate_loan_repayments: '0.00',
      other_loan_repayments: '0.00',
      transfers_from_authorized: '250000.00',
      transfers_to_authorized: '0.00',
      individual_refunds: '15000.25',
      committee_refunds: '2000.00',
      disbursements: '3000000.00',
      cash_start: '1000000.00',
      cash_end: '3000000.50',
      debts: '0.00'
    })
    expect(rows[0]).toMatchObject({
      candidate_contributions: '5000.00', candidate_loans: '10000.00', other_loans: '20000.00',
      candidate_loan_repayments: '4000.00', debts: '25000.00', coverage_end_on: '2026-11-23'
    })
    expect(rows[1]).toMatchObject({ coverage_end_on: null, committee_contributions: '0.00', individual_refunds: '0.00' })
  })

  it('reads each committee\'s total receipts and coverage end', () => {
    expect(WEBK.split('\n')[0].split('|')).toHaveLength(WEBK_COLUMNS.length)
    expect(toCommitteeSummaries(WEBK, '2026-12-29', 'webk26')).toEqual([
      { fec_id: 'C00000059', receipts: '80018.15', coverage_end_on: '2026-11-23', as_of: '2026-12-29', source_file: 'webk26' },
      { fec_id: 'C09999999', receipts: '50.00', coverage_end_on: null, as_of: '2026-12-29', source_file: 'webk26' }
    ])
  })
})
