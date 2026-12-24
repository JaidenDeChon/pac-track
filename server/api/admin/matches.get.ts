import type { AdminDonorMatch, AdminList } from '#shared/types/admin'

/** Donor matches. Query: view (reported, merged, decided), state, q (name), sort (new), offset. */
export default defineEventHandler((event) => {
  const query = getQuery(event)
  const view = matchView(query.view)
  return adminRpc<AdminList<AdminDonorMatch>>(event, 'admin_donor_matches', {
    p_view: view,
    p_state: stateParam(query.state),
    p_query: nameParam(query.q),
    p_newest: newestFirst(query.sort, view === 'decided'),
    p_limit: ADMIN_PAGE_SIZE,
    p_offset: offsetParam(query.offset)
  })
})
