/*
 * Share card pictures. A page's card is at /api/cards plus the page's own path (server/utils/pageCard.ts).
 * /api/cards/site is the card for every other page.
 */

const SITE_CARD = 'site'

export default defineEventHandler(async (event) => {
  const path = getRouterParam(event, 'path') ?? ''
  const { host } = new URL(useRuntimeConfig(event).public.siteUrl)
  const asked = readCardQuery(getQuery(event))
  if (!asked) throw createError({ statusCode: 404, statusMessage: 'Not found' })

  const found = path === SITE_CARD ? { card: null } : await readPageCard(event, path, asked)
  if ('redirect' in found) return await sendRedirect(event, `/api/cards/${found.redirect}`, 301)

  const image = await shareCardImage(found.card, host)
  setResponseHeaders(event, {
    'Content-Type': 'image/png',
    'Cache-Control': NIGHTLY_CACHE_CONTROL,
    'Netlify-Vary': CARD_VARIES_BY
  })
  return image
})
