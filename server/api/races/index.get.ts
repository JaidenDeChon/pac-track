import type { RaceListItem } from '#shared/types/race'
import { CURRENT_CYCLE } from '#shared/utils/period'

/** Races index: every race in a year (query `year`, default the current cycle), optionally one `state`. */
export default defineEventHandler(async (event) => {
  const q = getQuery(event)
  const year = q.year === undefined ? CURRENT_CYCLE : Number(q.year)
  const state = typeof q.state === 'string' && q.state ? q.state.toLowerCase() : null
  if (!Number.isInteger(year) || year < 1976 || year > 2100 || (state !== null && !/^[a-z]{2}$/.test(state))) {
    throw createError({ statusCode: 400, statusMessage: 'Bad query' })
  }
  const list = await rpc<RaceListItem[]>(event, 'race_list', { p_year: year, p_state: state })
  setResponseHeader(event, 'Cache-Control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400')
  return list
})
