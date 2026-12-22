import type { BillPage } from '#shared/types/bill'
import { billFixture } from '../../fixtures/bill-us-119-s-1582'

/**
 * Bill page data: /api/bills/119/s-1582 (federal) or /api/bills/az/2022/hb-2417 (state).
 *
 * DESIGN DRAFT: answers from a fixture of real public records for one bill (GENIUS Act, S. 1582)
 * until Congress and LDA data are loaded; every other bill is a 404. The live version reads
 * bills, roll_calls, votes, bill_summaries and the lda_* tables (docs/design-drafts/bills.md).
 */
export default defineEventHandler((event): BillPage => {
  const path = (getRouterParam(event, 'path') ?? '').toLowerCase()
  if (path !== `${billFixture.congress}/${billFixture.slug}`) {
    throw createError({ statusCode: 404, statusMessage: 'Not found' })
  }
  setResponseHeader(event, 'Cache-Control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400')
  return billFixture
})
