import type { AdminList, AdminSuggestion } from '#shared/types/admin'

/** Suggestions and reports from readers. Query: view (decided), kind, sort (new), offset. */
export default defineEventHandler((event) => {
  const query = getQuery(event)
  const decided = query.view === 'decided'
  return adminRpc<AdminList<AdminSuggestion>>(event, 'admin_suggestions', {
    p_decided: decided,
    p_kind: filterParam(query.kind),
    p_newest: newestFirst(query.sort, decided),
    p_limit: ADMIN_PAGE_SIZE,
    p_offset: offsetParam(query.offset)
  })
})
