import { DEFAULT_THEME, EMBED_THEMES } from '../../../app/utils/embeds'

const MOVED = 301
const NOT_FOUND = 404
const UNAVAILABLE = 503

/**
 * A page's share card for a frame on another site: /embed plus the page's own path (server/utils/pageCard.ts).
 * Query: the page's cycle or quarter, and theme ("light" or "dark"; the reader's own when left out).
 */
export default defineEventHandler(async (event) => {
  const path = getRouterParam(event, 'path') ?? ''
  const query = getQuery(event)
  const theme = EMBED_THEMES.find(t => t === query.theme) ?? DEFAULT_THEME
  const siteUrl = new URL(useRuntimeConfig(event).public.siteUrl).origin
  setResponseHeaders(event, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': EMBED_POLICY })

  try {
    const asked = readCardQuery(query)
    if (!asked) throw createError({ statusCode: NOT_FOUND })
    const found = await readPageCard(event, path, asked)
    if ('redirect' in found) return await sendRedirect(event, `/embed/${found.redirect}&theme=${theme}`, MOVED)

    setResponseHeaders(event, { 'Cache-Control': NIGHTLY_CACHE_CONTROL, 'Netlify-Vary': `${CARD_VARIES_BY}|theme` })
    const search = new URLSearchParams(asked).toString()
    return embedPage(found.card, { theme, siteUrl, pageUrl: `${siteUrl}/${path}${search && `?${search}`}` })
  } catch (error) {
    const isMissing = (error as { statusCode?: number }).statusCode === NOT_FOUND
    if (!isMissing) console.error(`Embed failed: ${path}`, error)
    setResponseStatus(event, isMissing ? NOT_FOUND : UNAVAILABLE)
    setResponseHeader(event, 'Cache-Control', 'no-store')
    return embedMessage(isMissing ? 'This card is not on pac-track.' : 'This card could not be loaded.', { theme, siteUrl, pageUrl: siteUrl })
  }
})
