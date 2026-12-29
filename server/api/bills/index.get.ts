import type { BillListItem } from '#shared/types/bill'
import { toBillListItem } from '#shared/utils/bills'
import { billFixture } from '../../fixtures/bill-us-119-s-1582'

/**
 * Bills index: every bill that has a page (/api/bills/[...path]).
 *
 * DESIGN DRAFT: the one fixture bill, until bill pages read the database.
 */
export default defineEventHandler((event): BillListItem[] => {
  setResponseHeader(event, 'Cache-Control', NIGHTLY_CACHE_CONTROL)
  return [billFixture].map(toBillListItem)
})
