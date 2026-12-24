import type { AdminActivity, AdminList } from '#shared/types/admin'

/** Every decision made by an admin. Query: kind (the queue), sort (old), offset. */
export default defineEventHandler((event) => {
  const query = getQuery(event)
  return adminRpc<AdminList<AdminActivity>>(event, 'admin_activity', {
    p_queue: filterParam(query.kind),
    p_oldest: !newestFirst(query.sort, true),
    p_limit: ADMIN_PAGE_SIZE,
    p_offset: offsetParam(query.offset)
  })
})
