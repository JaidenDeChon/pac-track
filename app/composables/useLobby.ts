import type { LobbyFirmProfile, LobbyOrgProfile } from '#shared/types/lobbying'

/**
 * Loads an organization's page (/lobbying/[slug]) or a firm's (/lobbying/firms/[slug]) for the quarter
 * in the URL (`quarter`, e.g. 2026-q3), else the newest on file.
 */
export async function useLobbyProfile<T extends LobbyOrgProfile | LobbyFirmProfile>(kind: 'organization' | 'firm') {
  const route = useRoute()
  const slug = computed(() => String(route.params.slug))
  const base = kind === 'firm' ? '/api/lobbying/firms' : '/api/lobbying'
  const quarter = computed(() => (route.query.quarter === undefined ? undefined : String(route.query.quarter)))

  const { data, error } = await useFetch<T>(() => `${base}/${slug.value}`, {
    query: { quarter },
    key: computed(() => `lobby:${kind}:${slug.value}:${quarter.value ?? 'newest'}`)
  })
  if (error.value) {
    const missing = error.value.statusCode === 404
    throw createError({ statusCode: error.value.statusCode ?? 500, statusMessage: missing ? 'Not found' : 'Could not load this page', fatal: true })
  }

  /** Switches the quarter for the whole page and writes it to the URL. */
  const setQuarter = (key: string) => navigateTo({ query: { ...route.query, quarter: key } }, { replace: true })

  return { profile: computed(() => data.value as T | undefined), setQuarter }
}
