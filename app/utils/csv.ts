/*
 * CSV files, built in the browser from data the page already has (docs/PLAN.md, Decisions). Every row
 * carries its data date and filing; kinds of money are separate columns or separate rows, never a sum.
 */
import { FEC_NOTICE, FEC_NOTICE_CITATION } from './fecNotice'

/** What a cell says when the value is missing. A missing amount is never written as 0. */
export const UNAVAILABLE = 'Unavailable'
/** A kind of money that is loaded and has no filings: its amount is 0 and there is no filing to name. */
export const NO_FILINGS = 'No filings on record'

export type CsvValue = string | number | null | undefined

export interface CsvColumn<Row> {
  header: string
  value: (row: Row) => CsvValue
}

/** One entry of a page's Download menu. */
export interface CsvFile {
  key: string
  label: string
  /** What the file holds, e.g. "412 committees". */
  detail: string
  fileName: string
  /** The file's text. Asynchronous when rows past the first page have to be fetched. */
  build: () => string | Promise<string>
}

const LINE_END = '\r\n'
/** Tells Excel the file is UTF-8, so accented names read correctly. */
export const BYTE_ORDER_MARK = '\uFEFF'

/** Spreadsheets run a cell that starts with one of these (or its full-width form) as a formula. */
const FORMULA_START = /^\s*[=+\-@＝＋－＠]/
const NEEDS_QUOTES = /[",]/

/** One cell. Text that a spreadsheet would run as a formula gets a leading apostrophe, which makes it plain text. */
export function csvCell(value: CsvValue): string {
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : UNAVAILABLE
  const text = (value ?? '').replace(/\s+/g, ' ').trim() || UNAVAILABLE
  const safe = FORMULA_START.test(text) ? `'${text}` : text
  return NEEDS_QUOTES.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
}

export function toCsv<Row>(columns: CsvColumn<Row>[], rows: Row[]): string {
  const lines = [columns.map(c => csvCell(c.header)), ...rows.map(row => columns.map(c => csvCell(c.value(row))))]
  return lines.map(cells => cells.join(',') + LINE_END).join('')
}

/** Data date and filing of the amounts in a row. `of` names them when a row holds amounts from more than one filing. */
export function stampColumns<Row>(asOf: (row: Row) => CsvValue, filing: (row: Row) => CsvValue, of?: string): CsvColumn<Row>[] {
  const header = (name: string) => (of ? `${of}: ${name.toLowerCase()}` : name)
  return [
    { header: header('Data date'), value: asOf },
    { header: header('Filing'), value: row => filing(row) || (asOf(row) ? NO_FILINGS : null) }
  ]
}

/** Last columns of a file: the page it came from and, for campaign money, the FEC notice on its use. */
export function sourceColumns<Row>(page: string, fecNotice: boolean): CsvColumn<Row>[] {
  const columns: CsvColumn<Row>[] = [{ header: 'Page', value: () => page }]
  if (fecNotice) columns.push({ header: 'Limits on use', value: () => `${FEC_NOTICE} (${FEC_NOTICE_CITATION}).` })
  return columns
}
