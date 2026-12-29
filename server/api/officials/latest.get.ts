import type { LatestResult } from '#shared/types/latest'
import { parseSeatList } from '#shared/utils/seats'

/**
 * The officials in office for a set of House districts, each with their newest votes and money.
 * Query: seats, e.g. "119-az-01,119-az-03" (shared/utils/seats.ts).
 */
export default defineEventHandler(async (event): Promise<LatestResult> => {
  const seats = parseSeatList(getQuery(event).seats)
  if (!seats) throw createError({ statusCode: 400, statusMessage: 'List seats as congress-state-district, e.g. 119-az-07' })

  const result = await latestForSeats(event, seats)
  const complete = result.officials.every(o => o.votes.rows && o.contributions.rows && o.outside.rows)
  // Data changes once a night, after the ingest. An answer with a part missing is not kept.
  setResponseHeader(event, 'Cache-Control', complete ? 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400' : 'no-store')
  return result
})
