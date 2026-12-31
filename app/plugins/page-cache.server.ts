import { getResponseStatus, setResponseHeaders } from 'h3'

/** Lets the CDN keep the HTML of public-record pages (utils/pageCache.ts). */
export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.hook('app:rendered', () => {
    const event = useRequestEvent(nuxtApp)
    if (!event || !isSharedPage(useRoute().path)) return

    // A page can load with one section failed, and still answer 200. That page is not kept.
    const failed = Object.values(nuxtApp.payload._errors).some(Boolean)
    if (failed || nuxtApp.payload.error || getResponseStatus(event) !== 200) return
    setResponseHeaders(event, SHARED_PAGE_HEADERS)
  })
})
