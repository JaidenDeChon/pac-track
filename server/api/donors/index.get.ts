import type { DonorDirectoryResult } from '#shared/types/donor'
import { DONOR_PAGE_SIZE, parseDonorQuery } from '#shared/utils/donors'
import { parseLimit } from '#shared/utils/paging'
import { parseCycle } from '#shared/utils/period'

/**
 * Donors directory (/donors): committees that gave to candidates or spent on them.
 * Query: cycle, kind, state, q, sort, dir, offset, limit (for the CSV download). Individual donors are not listed.
 */
export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const q = parseDonorQuery(query)
  const offset = Math.max(0, Math.min(100_000, Number(query.offset) || 0))
  const result = await rpc<DonorDirectoryResult>(event, 'donor_directory', {
    p_cycle: parseCycle(query.cycle),
    p_kind: q.kind,
    p_state: q.state,
    p_query: q.q || null,
    p_sort: q.sort,
    p_dir: q.desc ? 'desc' : 'asc',
    p_limit: parseLimit(query.limit, DONOR_PAGE_SIZE),
    p_offset: offset
  })
  setResponseHeader(event, 'Cache-Control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400')
  return result
})
