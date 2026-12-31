const ISO_DAY_LENGTH = 'YYYY-MM-DD'.length

/** Today as YYYY-MM-DD (UTC), the form the database's dates use. */
export function isoToday(now = new Date()): string {
  return now.toISOString().slice(0, ISO_DAY_LENGTH)
}
