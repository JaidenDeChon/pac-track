/* CSV files for an organization's and a firm's lobbying pages. Amounts are whole reports', and the kinds are never added. */
import type { LobbyAmount, LobbyEngagement, LobbyFilingRow, LobbyFirmProfile, LobbyOrgProfile, LobbySample } from '#shared/types/lobbying'
import { stampColumns, type CsvColumn, type CsvFile } from '../csv'
import { amountStamp, filerName, issueAreaName, lobbyFilingLabel, lobbySource, NO_AMOUNT } from '../lobbying'
import { countOf } from '../format'
import { csvFile, presentFiles, type ExportPage } from './common'

export const issueAreas = (codes: string[]) => codes.map(issueAreaName).join('; ')

/** An amount with its own data date and filing. A report that leaves the amount out says so. */
export function lobbyAmountColumns<Row>(label: string, amount: (row: Row) => LobbyAmount | null): CsvColumn<Row>[] {
  return [
    {
      header: `${label} (USD)`,
      value: (row) => {
        const reported = amount(row)
        return reported && (reported.amount ?? NO_AMOUNT)
      }
    },
    ...stampColumns<Row>(
      row => amount(row)?.as_of,
      (row) => {
        const reported = amount(row)
        return reported && amountStamp(reported).source
      },
      label
    )
  ]
}

/** While the lobbying pages read a sample of filings, every row says what the sample covers. */
export function sampleColumns<Row>(sample: LobbySample | null): CsvColumn<Row>[] {
  return sample ? [{ header: sample.label, value: () => sample.note }] : []
}

function engagementsFile(page: ExportPage, spec: { key: string, label: string, noun: string, rows: LobbyEngagement[], sample: LobbySample | null }): CsvFile | null {
  const { key, label, noun, rows, sample } = spec
  return csvFile<LobbyEngagement>(page, {
    key,
    label,
    detail: countOf(rows.length, noun),
    rows,
    fecNotice: false,
    columns: [
      { header: noun === 'firm' ? 'Firm' : 'Client', value: r => filerName(r.name) },
      ...lobbyAmountColumns<LobbyEngagement>('Income the firm reported', r => r.income),
      { header: 'Issue areas', value: r => issueAreas(r.issue_codes) },
      ...sampleColumns<LobbyEngagement>(sample)
    ]
  })
}

/** For the amount a filing doesn't ask for: a firm reports income, an organization its own expenses. */
const NOT_THIS_KIND = 'Not this kind of report'

function filingsFile(page: ExportPage, rows: LobbyFilingRow[], sample: LobbySample | null): CsvFile | null {
  const reported = (amount: number | null, other: number | null) => amount ?? (other === null ? NO_AMOUNT : NOT_THIS_KIND)
  return csvFile<LobbyFilingRow>(page, {
    key: 'filings',
    label: 'Filings',
    detail: countOf(rows.length, 'filing'),
    rows,
    fecNotice: false,
    columns: [
      { header: 'Filed by', value: r => filerName(r.filed_by) },
      { header: 'Client', value: r => filerName(r.client) },
      { header: 'Filing type', value: r => lobbyFilingLabel(r.filing_type) },
      { header: 'Year', value: r => r.year },
      { header: 'Firm\'s income from the client (USD)', value: r => reported(r.income, r.expenses) },
      { header: 'Organization\'s own expenses (USD)', value: r => reported(r.expenses, r.income) },
      { header: 'Replaced by a later filing', value: r => (r.superseded ? 'Yes' : 'No') },
      ...stampColumns<LobbyFilingRow>(r => r.posted_on, r => lobbySource(r.filing_uuid)),
      ...sampleColumns<LobbyFilingRow>(sample)
    ]
  })
}

export function lobbyOrganizationFiles(page: ExportPage, profile: LobbyOrgProfile): CsvFile[] {
  return presentFiles([
    engagementsFile(page, { key: 'firms', label: 'Firms hired', noun: 'firm', rows: profile.firms, sample: profile.sample }),
    filingsFile(page, profile.filings, profile.sample)
  ])
}

export function lobbyFirmFiles(page: ExportPage, profile: LobbyFirmProfile): CsvFile[] {
  return presentFiles([
    engagementsFile(page, { key: 'clients', label: 'Clients', noun: 'client', rows: profile.clients, sample: profile.sample }),
    filingsFile(page, profile.filings, profile.sample)
  ])
}
