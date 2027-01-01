import { unzipSync } from 'fflate'

// FEC bulk downloads. www.fec.gov/files/bulk-downloads redirects here.
export const FEC_BULK = 'https://cg-519a459a-0ea3-42c2-b7bc-fa1143481f74.s3-us-gov-west-1.amazonaws.com/bulk-downloads'

/** An FEC cycle is two years long and named by its second, even year. */
export const CYCLE_YEARS = 2

/** The two-year cycle a date falls in, named by its even year. */
export function cycleOf(date = new Date()): number {
  return Math.ceil(date.getUTCFullYear() / CYCLE_YEARS) * CYCLE_YEARS
}

/** e.g. bulkUrl(2026, 'cm') -> .../2026/cm26.zip */
export function bulkUrl(cycle: number, file: string): string {
  return `${FEC_BULK}/${cycle}/${file}${String(cycle).slice(2)}.zip`
}

const utf8 = new TextDecoder('utf-8', { fatal: true })
// The Encoding Standard reads the label latin1 as windows-1252, which also maps
// the curly quotes and dashes that FEC filers type in 0x80-0x9F.
const latin1 = new TextDecoder('latin1')
const PIPE = 0x7C
const NEWLINE = 0x0A

/**
 * Bulk file bytes as text. The files declare no encoding: the non-ASCII names
 * in the 2020-2026 candidate files are UTF-8 (SOLAGES, CARRIÉ), and filers'
 * text can also arrive as Latin-1. Each field is read as UTF-8 when its bytes
 * are valid UTF-8 and as Latin-1 otherwise.
 *
 * Per field rather than per row, because one row joins fields typed into
 * different filings (a name, an employer, an address), so one Latin-1 field
 * must not turn a UTF-8 name in the same row into mojibake (CARRIÃ\u0089).
 * Latin-1 text is almost never valid UTF-8: it would need an accented capital
 * such as Ã followed by a control character or a symbol. Splitting at the ASCII
 * pipe and newline bytes never cuts a UTF-8 character.
 */
export function decodeFec(bytes: Uint8Array): string {
  try {
    // Valid as a whole means every field is valid: the common, fast case.
    return utf8.decode(bytes)
  } catch {
    const parts: string[] = []
    let start = 0
    let high = false
    for (let i = 0; i <= bytes.length; i++) {
      const byte = i < bytes.length ? bytes[i]! : NEWLINE
      if (byte === PIPE || byte === NEWLINE) {
        const field = bytes.subarray(start, i)
        parts.push(high ? decodeField(field) : latin1.decode(field))
        if (i < bytes.length) parts.push(byte === PIPE ? '|' : '\n')
        start = i + 1
        high = false
      } else if (byte >= 0x80) {
        high = true
      }
    }
    return parts.join('')
  }
}

function decodeField(field: Uint8Array): string {
  try {
    return utf8.decode(field)
  } catch {
    return latin1.decode(field)
  }
}

/** The text of the single file inside a bulk zip, decoded with decodeFec. */
export function unzipText(zip: Uint8Array): string {
  const files = Object.values(unzipSync(zip))
  if (files.length !== 1) throw new Error(`Expected one file in zip, found ${files.length}`)
  return decodeFec(files[0]!)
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
