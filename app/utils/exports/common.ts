import type { MoneyFigure } from '../figures'
import { sourceColumns, stampColumns, toCsv, type CsvColumn, type CsvFile, type CsvValue } from '../csv'
import { downloadName } from '../download'
import { filingSource } from '../record'

/** Where a page's files come from: its address and how its files are named. */
export interface ExportPage {
  /** The page's own address, period included. */
  url: string
  /** Goes in every file name, e.g. "ruben-gallego". */
  slug: string
  period: string
}

/** `query` holds the choices the file follows: the period or quarter, and a list's filters. */
export function exportPage(siteUrl: string, path: string, query: Record<string, string>, name: string): ExportPage {
  const url = new URL(path, siteUrl)
  url.search = new URLSearchParams(query).toString()
  return { url: url.href, slug: name, period: query.cycle ?? query.quarter ?? '' }
}

/** A period as the URL and file names write it: a cycle year, or "career". */
export const periodName = (cycle: number | null): string => (cycle === null ? 'career' : String(cycle))

/** "1 committee", "412 committees" */
export const countOf = (n: number, one: string, many = `${one}s`): string => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`

interface CsvFileSpec<Row> {
  key: string
  label: string
  detail: string
  rows: Row[]
  columns: CsvColumn<Row>[]
  /** Left out for lobbying reports and votes, which are not FEC data. */
  fecNotice?: boolean
}

/** A Download menu entry for rows that are on the page, or null when there are none. */
export function csvFile<Row>(page: ExportPage, { key, label, detail, rows, columns, fecNotice = true }: CsvFileSpec<Row>): CsvFile | null {
  if (!rows.length) return null
  return {
    key,
    label,
    detail,
    fileName: downloadName('csv', page.slug, key, page.period),
    build: () => toCsv([...columns, ...sourceColumns<Row>(page.url, fecNotice)], rows)
  }
}

export const presentFiles = (files: (CsvFile | null)[]): CsvFile[] => files.filter(f => f !== null)

/** Two-letter state code as readers write it. */
export const stateCode = (state: string | null | undefined): CsvValue => state?.toUpperCase()

/** Columns for figures of different kinds: one kind per row, so no column mixes two into a sum. */
export function figureColumns(jurisdiction: string): CsvColumn<MoneyFigure>[] {
  return [
    { header: 'Kind of money', value: f => f.label },
    { header: 'Amount (USD, each row a separate kind)', value: f => (f.asOf ? f.amount : null) },
    { header: 'Entries', value: f => (f.asOf ? f.count : null) },
    ...stampColumns<MoneyFigure>(f => f.asOf, f => filingSource(jurisdiction, f.filing)),
    { header: 'What it is', value: f => f.note }
  ]
}
