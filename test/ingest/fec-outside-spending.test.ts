import { describe, expect, it } from 'vitest'
import {
  fecDate, ieUrl, money, parseCsv, parseIeCsv, toExpenditures, type Skipped
} from '../../ingest/jobs/fec-outside-spending.ts'
import { IE_CSV } from './fec-outside-spending.fixtures'

describe('independent expenditure file', () => {
  it('builds the bulk file URL', () => {
    expect(ieUrl(2026)).toMatch(/\/bulk-downloads\/2026\/independent_expenditure_2026\.csv$/)
  })

  it('parses quoted CSV with commas, doubled quotes, line breaks and CRLF', () => {
    expect(parseCsv('a,"b, c","say ""hi"""\r\n"multi\nline",,x\r\n')).toEqual([
      ['a', 'b, c', 'say "hi"'],
      ['multi\nline', '', 'x']
    ])
    expect(parseCsv('a,b\nc,d')).toEqual([['a', 'b'], ['c', 'd']])
  })

  it('reads rows by header name, with empty fields as null', () => {
    const [row] = parseIeCsv(IE_CSV)
    expect(row).toMatchObject({ cand_id: 'S8WA00194', spe_id: 'C00000059', exp_amo: '1000', prev_file_num: null })
    expect(() => parseIeCsv('cand_id,spe_id\nx,y')).toThrow(/missing columns/)
  })

  it('reads FEC dates', () => {
    expect(fecDate('16-MAY-26')).toBe('2026-05-16')
    expect(fecDate('05-oct-98')).toBe('1998-10-05')
    expect(fecDate('05/16/2026')).toBe('2026-05-16')
    expect(fecDate('2026-05-16')).toBe('2026-05-16')
    expect(fecDate('31-FEB-26')).toBeNull()
    expect(fecDate('')).toBeNull()
    expect(fecDate('soon')).toBeNull()
  })

  it('reads amounts as filed, within the column range', () => {
    expect(money('2500.5')).toBe('2500.50')
    expect(money('-50')).toBe('-50.00')
    expect(money('.5')).toBe('0.50')
    expect(money('-.25')).toBe('-0.25')
    expect(money('.')).toBeNull()
    expect(money('1,000')).toBeNull()
    expect(money('1000000000000')).toBeNull()
  })
})

describe('counting each expenditure once', () => {
  const skipped: Skipped = {}
  const records = toExpenditures(IE_CSV, skipped)

  it('drops replaced reports and repeats, keeping the latest report', () => {
    expect(records.map(r => [r.source_txn_id, r.amount])).toEqual([
      ['1002:SE.2', '500.00'],
      ['1003:SE.1', '1200.00'],
      ['1003:SE.3', '2500.50'],
      ['1004:F57.000001', '300.00'],
      ['1005:F57.000001', '400.00'],
      ['1006:SE.9', '700.00'],
      ['1007:WFT1-1', '9000000000.00']
    ])
  })

  it('maps stance, dates, candidate IDs and text fields', () => {
    expect(records[2]).toEqual({
      spender_fec_id: 'C00000059',
      cand_id: 'S8WA00194',
      stance: 'supports',
      amount: '2500.50',
      spent_on: '2026-10-02',
      disseminated_on: '2026-10-04',
      purpose: 'TV ad, "Vote" spot',
      payee: 'VENDOR LLC',
      filing_id: '1003',
      tran_id: 'SE.3',
      source_txn_id: '1003:SE.3',
      received_on: '2026-10-05'
    })
    expect(records[0]!.stance).toBe('opposes')
    expect(records[3]!.cand_id).toBe('H6AZ07001')
  })

  it('counts what it skips', () => {
    expect(skipped).toEqual({
      'not House or Senate': 2,
      'no support/oppose code': 1,
      'replaced by amendment': 2,
      'repeated in a later report': 1
    })
  })
})
