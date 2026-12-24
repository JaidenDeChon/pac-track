import type { AdminList, AdminPosition } from '#shared/types/admin'

/** Positions, bill summaries and stated reasons. Query: view (decided), kind, issue, sort (new), offset. */
export default defineEventHandler((event) => {
  const query = getQuery(event)
  const decided = query.view === 'decided'
  return adminRpc<AdminList<AdminPosition>>(event, 'admin_positions', {
    p_decided: decided,
    p_kind: filterParam(query.kind),
    p_issue: filterParam(query.issue),
    p_newest: newestFirst(query.sort, decided),
    p_limit: ADMIN_PAGE_SIZE,
    p_offset: offsetParam(query.offset)
  })
})
