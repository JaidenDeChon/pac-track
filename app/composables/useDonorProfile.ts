import type { DonorProfile, DonorProfileResult } from '#shared/types/donor'
import { CURRENT_CYCLE, parseCycle } from '#shared/utils/period'

/**
 * Loads the donor page data for the committee in the route (/donors/[slug]).
 * The period comes from the `cycle` query, else the reader's saved default (2026 or career).
 * An FEC committee ID in the URL redirects to the committee's slug.
 */
export async function useDonorProfile() {
  const nuxtApp = useNuxtApp()
  const route = useRoute()
  const { settings } = useSettings()

  const slug = computed(() => String(route.params.slug))
  const cycle = computed<number | null>(() => {
    if (route.query.cycle !== undefined) return parseCycle(route.query.cycle)
    return settings.value.period === 'career' ? null : CURRENT_CYCLE
  })

  const { data, error, status } = await useFetch<DonorProfileResult>(() => `/api/donors/${slug.value}`, {
    query: { cycle: computed(() => cycle.value ?? 'career') },
    key: computed(() => `donor:${slug.value}:${cycle.value ?? 'career'}`)
  })

  if (error.value) {
    throw createError({ statusCode: error.value.statusCode ?? 500, statusMessage: error.value.statusCode === 404 ? 'Not found' : 'Could not load this donor', fatal: true })
  }
  if (data.value && 'redirect' in data.value) {
    await nuxtApp.runWithContext(() => navigateTo({ path: `/donors/${data.value && 'redirect' in data.value ? data.value.redirect : ''}`, query: route.query }, { redirectCode: 301, replace: true }))
  }

  const profile = computed<DonorProfile | null>(() => (data.value && !('redirect' in data.value) ? data.value : null))

  /** Switches the period for the whole page and writes it to the URL. */
  function setCycle(next: number | null) {
    return navigateTo({ query: { ...route.query, cycle: next === null ? 'career' : String(next) } }, { replace: true })
  }

  return { profile, cycle, status, setCycle }
}
