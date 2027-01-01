import type { SearchGroups } from '#shared/types/search'
import { parseQuery } from '#shared/utils/search'

const EMPTY: SearchGroups = { people: [], donors: [], committees: [], bills: [] }

/**
 * Grouped search: people, donors and committees (public.search_all), and the bills that have a page
 * (searchBillPages; public.search_all also finds bills without one, which are left out).
 * Query: q (the text typed), limit (results per group, 1-25; default 5).
 * A ZIP code returns no groups; /api/place answers those.
 */
export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const parsed = parseQuery(typeof query.q === 'string' ? query.q : '')
  const limit = Math.min(Math.max(Number(query.limit) || 5, 1), 25)
  if (parsed.kind === 'empty' || parsed.kind === 'zip') return EMPTY

  const args = parsed.kind === 'address'
    ? { p_q: parsed.address, p_limit: limit }
    : { p_q: parsed.text, p_bill_type: parsed.billType, p_bill_number: parsed.billNumber, p_id: parsed.id, p_limit: limit }
  const groups = await rpc<SearchGroups>(event, 'search_all', args)

  // Data changes once a night, after the ingest.
  setResponseHeader(event, 'Cache-Control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400')
  return { ...(groups ?? EMPTY), bills: parsed.kind === 'text' ? searchBillPages(parsed, limit) : [] }
})
