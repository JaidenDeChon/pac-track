/** Paths under this one need a signed-in admin; the session route itself signs in and out. */
const ADMIN_API = '/api/admin'
const SESSION_ROUTE = `${ADMIN_API}/session`

/**
 * Gate for the whole admin API: a route added under server/api/admin is closed without doing anything.
 * Answers are never cached and never indexed.
 */
export default defineEventHandler(async (event) => {
  const path = getRequestURL(event).pathname.replace(/\/+$/, '')
  if (path !== ADMIN_API && !path.startsWith(`${ADMIN_API}/`)) return
  setResponseHeaders(event, {
    'Cache-Control': 'private, no-store',
    'Netlify-CDN-Cache-Control': 'private, no-store',
    'X-Robots-Tag': 'noindex, nofollow'
  })
  requireSameOrigin(event)
  if (path !== SESSION_ROUTE) await requireAdmin(event)
})
