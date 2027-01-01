const usdFormatter = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
const countFormatter = new Intl.NumberFormat('en-US')
const dateFormatter = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })

/** Whole dollars, e.g. 412300 -> "$412,300". */
export function formatUsd(amount: number): string {
  return usdFormatter.format(Math.round(amount))
}

/** A count of records, e.g. 20817 -> "20,817". */
export function formatCount(n: number): string {
  return countFormatter.format(n)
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
