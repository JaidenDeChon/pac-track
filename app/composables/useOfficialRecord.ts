import type { OfficialRecord, OfficialRecordResult } from '#shared/types/official'
import { CURRENT_CYCLE, parseCycle } from '#shared/utils/period'

/**
 * Loads the record page data for the official in the route (/officials/[slug]).
 * The period comes from the `cycle` query, else the reader's saved default (2026 or career).
 * An FEC candidate ID or Bioguide ID in the URL redirects to the person's slug.
 */
export async function useOfficialRecord() {
  const nuxtApp = useNuxtApp()
  const route = useRoute()
  const { settings } = useSettings()

  const slug = computed(() => String(route.params.slug))
  const cycle = computed<number | null>(() => {
    if (route.query.cycle !== undefined) return parseCycle(route.query.cycle)
    return settings.value.period === 'career' ? null : CURRENT_CYCLE
  })

  const { data, error, status } = await useFetch<OfficialRecordResult>(() => `/api/officials/${slug.value}`, {
    query: { cycle: computed(() => cycle.value ?? 'career') },
    key: computed(() => `official:${slug.value}:${cycle.value ?? 'career'}`)
  })

  if (error.value) {
    throw createError({ statusCode: error.value.statusCode ?? 500, statusMessage: error.value.statusCode === 404 ? 'Not found' : 'Could not load this record', fatal: true })
  }
  if (data.value && 'redirect' in data.value) {
    const rest = route.path.split('/').slice(3).join('/')
    const path = `/officials/${data.value.redirect}${rest ? `/${rest}` : ''}`
    await nuxtApp.runWithContext(() => navigateTo({ path, query: route.query }, { redirectCode: 301, replace: true }))
  }

  const record = computed<OfficialRecord | null>(() => (data.value && !('redirect' in data.value) ? data.value : null))

  /** Switches the period for the whole page and writes it to the URL. */
  function setCycle(next: number | null) {
    return navigateTo({ query: { ...route.query, cycle: next === null ? 'career' : String(next) } }, { replace: true })
  }

  return { record, cycle, status, setCycle }
}
