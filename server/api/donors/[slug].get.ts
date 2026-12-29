import type { DonorProfileResult } from '#shared/types/donor'
import { parseCycle } from '#shared/utils/period'

/**
 * Donor page data for one committee. Query: cycle (a cycle year or "career").
 * An FEC committee ID in place of the slug answers { redirect: slug }.
 */
export default defineEventHandler(async (event) => {
  const slug = donorSlug(event)
  const cycle = parseCycle(getQuery(event).cycle)
  const profile = await rpc<DonorProfileResult>(event, 'donor_profile', { p_slug: slug, p_cycle: cycle })
  if (!profile) throw createError({ statusCode: 404, statusMessage: 'Not found' })

  // Data changes once a night, after the ingest.
  setResponseHeader(event, 'Cache-Control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400')
  return profile
})
