/** Most rows the list functions return for one request (officials_directory, donor_directory). */
export const MAX_ROWS_PER_REQUEST = 200

/** Reads a list's `limit` query value: how many rows to return, up to the most one request may ask for. */
export function parseLimit(value: unknown, pageSize: number): number {
  const limit = Number(Array.isArray(value) ? value[0] : value)
  return Number.isInteger(limit) && limit > 0 ? Math.min(limit, MAX_ROWS_PER_REQUEST) : pageSize
}
