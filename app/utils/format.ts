const usdFormatter = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
const dateFormatter = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })

/** Whole dollars, e.g. 412300 -> "$412,300". */
export function formatUsd(amount: number): string {
  return usdFormatter.format(Math.round(amount))
}

/** A count with thousands separators, e.g. 1234 -> "1,234". */
export function formatCount(n: number): string {
  return n.toLocaleString('en-US')
}

/** ISO date (YYYY-MM-DD) -> "Oct 15, 2026". */
export function formatDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`)
  if (Number.isNaN(d.getTime())) throw new Error(`Invalid date: ${iso}`)
  return dateFormatter.format(d)
}

/**
 * Data stamp shown with every number: its data date and source filing.
 * e.g. "As of Oct 15, 2026 · FEC filing 1849570"
 */
export function formatStamp(asOf: string, source: string): string {
  return `As of ${formatDate(asOf)} · ${source}`
}

/** "1 committee", "412 committees" */
export const countOf = (n: number, one: string, many = `${one}s`): string => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`

/** Where a number comes from, for its ⓘ (StampInfo). */
export interface Stamp {
  /** What the stamp covers, when the popover holds more than one. */
  label?: string
  asOf: string | null | undefined
  /** e.g. "FEC filing 1849570" or "FEC file weball26". */
  source: string | null | undefined
}
