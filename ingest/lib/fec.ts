import { unzipSync } from 'fflate'

// FEC bulk downloads. www.fec.gov/files/bulk-downloads redirects here.
export const FEC_BULK = 'https://cg-519a459a-0ea3-42c2-b7bc-fa1143481f74.s3-us-gov-west-1.amazonaws.com/bulk-downloads'

/** The two-year cycle a date falls in, named by its even year. */
export function cycleOf(date = new Date()): number {
  const year = date.getUTCFullYear()
  return year % 2 === 0 ? year : year + 1
}

/** e.g. bulkUrl(2026, 'cm') -> .../2026/cm26.zip */
export function bulkUrl(cycle: number, file: string): string {
  return `${FEC_BULK}/${cycle}/${file}${String(cycle).slice(2)}.zip`
}

/** The text of the single file inside a bulk zip. FEC files are Latin-1. */
export function unzipText(zip: Uint8Array): string {
  const files = Object.values(unzipSync(zip))
  if (files.length !== 1) throw new Error(`Expected one file in zip, found ${files.length}`)
  return new TextDecoder('latin1').decode(files[0])
}

/** Pipe-delimited rows keyed by the FEC header names. Empty fields become null. */
export function parsePipe<K extends string>(text: string, columns: readonly K[]): Record<K, string | null>[] {
  const rows: Record<K, string | null>[] = []
  for (const line of text.split(/\r?\n/)) {
    if (!line) continue
    const fields = line.split('|')
    const row = {} as Record<K, string | null>
    columns.forEach((name, i) => {
      const value = fields[i]?.trim()
      row[name] = value ? value : null
    })
    rows.push(row)
  }
  return rows
}

// https://www.fec.gov/campaign-finance-data/committee-master-file-description/
export const CM_COLUMNS = [
  'CMTE_ID', 'CMTE_NM', 'TRES_NM', 'CMTE_ST1', 'CMTE_ST2', 'CMTE_CITY', 'CMTE_ST', 'CMTE_ZIP',
  'CMTE_DSGN', 'CMTE_TP', 'CMTE_PTY_AFFILIATION', 'CMTE_FILING_FREQ', 'ORG_TP', 'CONNECTED_ORG_NM', 'CAND_ID'
] as const

// https://www.fec.gov/campaign-finance-data/candidate-committee-linkage-file-description/
export const CCL_COLUMNS = [
  'CAND_ID', 'CAND_ELECTION_YR', 'FEC_ELECTION_YR', 'CMTE_ID', 'CMTE_TP', 'CMTE_DSGN', 'LINKAGE_ID'
] as const

/** A single uppercase letter code, or null. */
export const letter = (v: string | null) => (v && /^[A-Z]$/.test(v) ? v : null)
/** A three-letter FEC party code, or null. */
export const party = (v: string | null) => (v && /^[A-Z]{3}$/.test(v) ? v : null)
/** A lowercase two-letter state code, or null. */
export const state = (v: string | null) => (v && /^[A-Z]{2}$/i.test(v) ? v.toLowerCase() : null)
