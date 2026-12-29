import type { BillListItem } from '#shared/types/bill'
import { billFixture } from '../../fixtures/bill-us-119-s-1582'

/**
 * Bills index: every bill that has a page (/api/bills/[...path]).
 *
 * DESIGN DRAFT: the one fixture bill, until bill pages read the database.
 */
export default defineEventHandler((event): BillListItem[] => {
  setResponseHeader(event, 'Cache-Control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400')
  return [billFixture].map(({ jurisdiction, congress, bill_type, slug, label, short_title, title, status }) =>
    ({ jurisdiction, congress, bill_type, slug, label, short_title, title, status }))
})
