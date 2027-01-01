import { getResponseStatus, setResponseHeaders } from 'h3'

/** Lets the CDN keep the HTML of public-record pages (utils/pageCache.ts). */
export default defineNuxtPlugin((nuxtApp) => {
  const route = useRoute()
  nuxtApp.hook('app:rendered', () => {
    const event = useRequestEvent(nuxtApp)
    if (!event) return
    const headers = pageCacheHeaders({
      path: route.path,
      status: getResponseStatus(event),
      errors: [nuxtApp.payload.error, ...Object.values(nuxtApp.payload._errors)]
    })
    if (headers) setResponseHeaders(event, headers)
  })
})
