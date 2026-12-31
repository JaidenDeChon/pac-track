import type { DonorFunding } from '#shared/types/donor'
import { parseCycle } from '#shared/utils/period'

/**
 * Who funded one committee. Query: cycle (a cycle year or "career").
 * Its own request, so the donor page still opens when this one fails.
 */
export default defineEventHandler(async (event) => {
  const slug = donorSlug(event)
  const cycle = parseCycle(getQuery(event).cycle)
  const funding = await rpc<DonorFunding | null>(event, 'donor_funding', { p_slug: slug, p_cycle: cycle })
  if (!funding) throw createError({ statusCode: 404, statusMessage: 'Not found' })

  // Data changes once a night, after the ingest.
  setResponseHeader(event, 'Cache-Control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400')
  return funding
})
