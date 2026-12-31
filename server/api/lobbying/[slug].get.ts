import { buildOrganization } from '#shared/utils/lobbying'
import { lobbyingFixture } from '../../fixtures/lobbying'

/** One organization's lobbying (/lobbying/[slug]). Query: quarter. DESIGN DRAFT: reads the fixture. */
export default defineEventHandler((event) => {
  const profile = buildOrganization(lobbyingFixture, (getRouterParam(event, 'slug') ?? '').toLowerCase(), getQuery(event).quarter)
  if (!profile) throw createError({ statusCode: 404, statusMessage: 'Not found' })
  setResponseHeader(event, 'Cache-Control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400')
  return profile
})
