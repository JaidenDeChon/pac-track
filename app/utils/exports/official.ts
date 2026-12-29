/*
 * CSV files for the record and PAC money pages. Named individual donors are left out: a file of names,
 * jobs and employers is easier to misuse than the page. Employer totals, which name no donor, are in.
 */
import type { CampaignSummary, CommitteeDonor, EmployerTotal, JurisdictionMoney, OfficialRecord, OutsideSpender, StateTotal } from '#shared/types/official'
import { stampColumns, type CsvColumn, type CsvFile } from '../csv'
import { mainFigures, otherFigures } from '../figures'
import { committeeTypeLabel, directPacs, employerLabel } from '../money'
import { filingSource, titleCaseName } from '../record'
import { stateName } from '../states'
import { countOf } from '../format'
import { csvFile, figureColumns, presentFiles, stateCode, type ExportPage } from './common'

/** Said in the Download menu. */
export const NAMED_DONORS_NOTE = 'Named individual donors are listed on the page only.'

const rowStamp = <Row extends { as_of: string, filing_id: string }>(jurisdiction: string): CsvColumn<Row>[] =>
  stampColumns<Row>(r => r.as_of, r => filingSource(jurisdiction, r.filing_id))

/** Every committee in the page's PAC table: direct PAC money, with joint fundraising shares in their own column. */
export function pacContributorsFile(page: ExportPage, money: JurisdictionMoney): CsvFile | null {
  const rows = directPacs(money.pacs).sort((a, b) => b.direct - a.direct || a.name.localeCompare(b.name))
  return csvFile<CommitteeDonor>(page, {
    key: 'pac-contributors',
    label: 'PAC contributors',
    detail: countOf(rows.length, 'committee'),
    rows,
    columns: [
      { header: 'Committee', value: r => titleCaseName(r.name) },
      { header: 'FEC committee ID', value: r => r.fec_id },
      { header: 'Type', value: r => committeeTypeLabel(r.committee_type) },
      { header: 'Registered state', value: r => stateCode(r.state) },
      { header: 'Direct contributions (USD)', value: r => r.direct },
      { header: 'Gifts', value: r => r.direct_count },
      { header: 'Via joint fundraising (USD, separate from direct)', value: r => r.jfc },
      { header: 'First gift', value: r => r.first_on },
      { header: 'Last gift', value: r => r.last_on },
      ...rowStamp<CommitteeDonor>(money.jurisdiction)
    ]
  })
}

function outsideSpendersFile(page: ExportPage, money: JurisdictionMoney): CsvFile | null {
  return csvFile<OutsideSpender>(page, {
    key: 'outside-spending',
    label: 'Outside spending',
    detail: countOf(money.spenders.length, 'spender'),
    rows: money.spenders,
    columns: [
      { header: 'Spender', value: r => titleCaseName(r.name) },
      { header: 'FEC committee ID', value: r => r.fec_id },
      { header: 'Type', value: r => committeeTypeLabel(r.committee_type) },
      { header: 'Registered state', value: r => stateCode(r.state) },
      { header: 'Supporting (USD)', value: r => r.supports },
      { header: 'Supporting: entries', value: r => r.supports_count },
      { header: 'Opposing (USD)', value: r => r.opposes },
      { header: 'Opposing: entries', value: r => r.opposes_count },
      ...rowStamp<OutsideSpender>(money.jurisdiction)
    ]
  })
}

/** Amounts individuals gave, direct and via conduits, as two columns. */
const individualColumns: CsvColumn<EmployerTotal | StateTotal>[] = [
  { header: 'Direct contributions (USD)', value: r => r.direct },
  { header: 'Direct: gifts', value: r => r.direct_count },
  { header: 'Via conduits (USD, separate from direct)', value: r => r.earmarked },
  { header: 'Via conduits: gifts', value: r => r.earmarked_count }
]

function statesFile(page: ExportPage, money: JurisdictionMoney): CsvFile | null {
  return csvFile<StateTotal>(page, {
    key: 'individuals-by-state',
    label: 'Individuals, by donor\'s state',
    detail: countOf(money.states.length, 'place'),
    rows: money.states,
    columns: [
      { header: 'State or place', value: r => stateName(r.state) },
      ...individualColumns,
      ...rowStamp<StateTotal>(money.jurisdiction)
    ]
  })
}

function employersFile(page: ExportPage, money: JurisdictionMoney): CsvFile | null {
  const { length } = money.employers
  const all = money.employer_stats.count
  return csvFile<EmployerTotal>(page, {
    key: 'employers',
    label: 'Employers of donors under $1,000',
    detail: length < all ? `Largest ${length.toLocaleString('en-US')} of ${countOf(all, 'employer')}` : countOf(length, 'employer'),
    rows: money.employers,
    columns: [
      { header: 'Employer, as donors reported it', value: r => titleCaseName(employerLabel(r.employer)) },
      ...individualColumns,
      ...rowStamp<EmployerTotal>(money.jurisdiction)
    ]
  })
}

/** A campaign's report totals with every candidate ID the FEC lists them under. */
export interface ListedCampaign extends CampaignSummary {
  candidateIds: string[]
}

/** Figures that two separate campaigns would not both report, to the cent, in one cycle. */
const CAMPAIGN_FIGURES = ['receipts', 'individual_contributions', 'committee_contributions', 'cash_start', 'cash_end'] as const

const isSameCampaign = (a: CampaignSummary, b: CampaignSummary) =>
  a.cycle === b.cycle && CAMPAIGN_FIGURES.some(k => Number(a[k]) !== 0 && Number(a[k]) === Number(b[k]))

/**
 * Each campaign once. The FEC file has one row per candidate ID, so one committee behind a person's House and
 * Senate IDs is in it twice. The row with the most receipts is kept, with both IDs.
 */
export function campaignsOnce(summaries: CampaignSummary[]): ListedCampaign[] {
  const kept: ListedCampaign[] = []
  for (const s of [...summaries].sort((a, b) => b.cycle - a.cycle || Number(b.receipts) - Number(a.receipts))) {
    const same = kept.find(k => isSameCampaign(k, s))
    if (same) same.candidateIds.push(s.fec_candidate_id)
    else kept.push({ ...s, candidateIds: [s.fec_candidate_id] })
  }
  return kept
}

const REPORT_LINES: { key: keyof CampaignSummary, header: string }[] = [
  { key: 'receipts', header: 'Total receipts' },
  { key: 'individual_contributions', header: 'Of receipts: individuals' },
  { key: 'committee_contributions', header: 'Of receipts: PACs and other committees' },
  { key: 'party_contributions', header: 'Of receipts: party committees' },
  { key: 'candidate_contributions', header: 'Of receipts: candidate\'s own money' },
  { key: 'candidate_loans', header: 'Of receipts: loans from the candidate' },
  { key: 'other_loans', header: 'Of receipts: other loans' },
  { key: 'transfers_from_authorized', header: 'Of receipts: transfers from other committees of the candidate' },
  { key: 'disbursements', header: 'Total spent' },
  { key: 'cash_end', header: 'Cash at the end' },
  { key: 'debts', header: 'Debts' }
]

function reportsFile(page: ExportPage, summaries: CampaignSummary[]): CsvFile | null {
  const rows = campaignsOnce(summaries)
  return csvFile<ListedCampaign>(page, {
    key: 'campaign-reports',
    label: 'Campaign\'s own report totals',
    detail: countOf(rows.length, 'report'),
    rows,
    columns: [
      { header: 'Cycle', value: r => r.cycle },
      { header: 'FEC candidate IDs', value: r => r.candidateIds.join(' and ') },
      { header: 'Report covers through', value: r => r.coverage_end_on },
      ...REPORT_LINES.map(({ key, header }) => ({ header: `${header} (USD)`, value: (r: ListedCampaign) => r[key] })),
      ...stampColumns<ListedCampaign>(r => r.as_of, r => `FEC file ${r.source_file}, candidate ${r.candidateIds.join(' and ')}`)
    ]
  })
}

/** Files for the record page, for the agency's filings it shows. */
export function officialFiles(page: ExportPage, record: OfficialRecord, money: JurisdictionMoney | null): CsvFile[] {
  if (!money) return []
  return presentFiles([
    csvFile(page, {
      key: 'money-by-kind',
      label: 'Campaign money, by kind',
      detail: 'Each kind on its own row',
      rows: [...mainFigures(money.totals), ...otherFigures(money.totals)],
      columns: figureColumns(money.jurisdiction)
    }),
    pacContributorsFile(page, money),
    outsideSpendersFile(page, money),
    statesFile(page, money),
    employersFile(page, money),
    money.jurisdiction === 'us' ? reportsFile(page, record.summaries) : null
  ])
}
