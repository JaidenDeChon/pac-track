import type { DirectoryResult } from '#shared/types/directory'
import { directoryRpcArgs, parseDirectoryQuery } from '#shared/utils/directory'
import { parseCycle } from '#shared/utils/period'

/**
 * Officials & Candidates directory, one page of rows.
 * Query: the page's own (state, party, chamber, status, ballot, sort, dir), cycle (a cycle year or "career")
 * and offset (rows already loaded).
 */
export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const offset = Number(Array.isArray(query.offset) ? query.offset[0] : query.offset)
  const result = await rpc<DirectoryResult>(event, 'officials_directory', directoryRpcArgs(
    parseDirectoryQuery(query),
    parseCycle(query.cycle),
    Number.isInteger(offset) && offset > 0 && offset <= 100_000 ? offset : 0
  ))

  // Data changes once a night, after the ingest.
  setResponseHeader(event, 'Cache-Control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400')
  return result ?? { total: 0, rows: [] }
})
