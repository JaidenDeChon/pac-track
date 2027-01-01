import type { OfficialRecordResult } from '#shared/types/official'
import { parseCycle } from '#shared/utils/period'

/**
 * Record page data for one official or candidate. Query: cycle (a cycle year or "career").
 * An FEC candidate ID or Bioguide ID in place of the slug answers { redirect: slug }.
 */
export default defineEventHandler(async (event) => {
  const slug = getRouterParam(event, 'slug') ?? ''
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/i.test(slug) || slug.length > 120) {
    throw createError({ statusCode: 404, statusMessage: 'Not found' })
  }
  const cycle = parseCycle(getQuery(event).cycle)
  const record = await rpc<OfficialRecordResult>(event, 'official_record', { p_slug: slug, p_cycle: cycle })
  if (!record) throw createError({ statusCode: 404, statusMessage: 'Not found' })
  if ('person' in record) {
    await nameCampaignCommittees(event, [{ slug: record.person.slug, summaries: record.summaries }])
  }

  // Data changes once a night, after the ingest.
  setResponseHeader(event, 'Cache-Control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400')
  return record
})
