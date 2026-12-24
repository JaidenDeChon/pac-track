import type { AdminLinkDoubt, AdminList } from '#shared/types/admin'

/** Records under review. Query: view (decided), kind (the reason), sort (new), offset. */
export default defineEventHandler((event) => {
  const query = getQuery(event)
  const decided = query.view === 'decided'
  return adminRpc<AdminList<AdminLinkDoubt>>(event, 'admin_link_doubts', {
    p_decided: decided,
    p_reason: filterParam(query.kind),
    p_by_name: !newestFirst(query.sort, decided),
    p_limit: ADMIN_PAGE_SIZE,
    p_offset: offsetParam(query.offset)
  })
})
