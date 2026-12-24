import { buildDirectory, parseLobbyQuery } from '#shared/utils/lobbying'
import { lobbyingFixture } from '../../fixtures/lobbying'

/**
 * Lobbying lists (/lobbying): organizations, or lobbying firms with `view=firms`, for one quarter.
 * Query: view, quarter, issue, q, sort, dir.
 *
 * DESIGN DRAFT: answers from a fixture of real filings (server/fixtures/lobbying.ts). The live
 * version reads the lda_* tables (docs/design-drafts/lobbying.md).
 */
export default defineEventHandler((event) => {
  const query = getQuery(event)
  setResponseHeader(event, 'Cache-Control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400')
  return buildDirectory(lobbyingFixture, parseLobbyQuery(query), query.quarter)
})
