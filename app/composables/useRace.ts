import type { RaceRecord } from '#shared/types/race'

/**
 * Loads the race page data for the race in the route (/races/[state]/[office]/[year]).
 */
export async function useRace() {
  const route = useRoute()
  const state = computed(() => String(route.params.state).toLowerCase())
  const office = computed(() => String(route.params.office).toLowerCase())
  const year = computed(() => Number(route.params.year))

  const { data, error, status } = await useFetch<RaceRecord>(() => `/api/races/${state.value}/${office.value}/${year.value}`, {
    key: computed(() => `race:${state.value}:${office.value}:${year.value}`)
  })

  if (error.value) {
    throw createError({ statusCode: error.value.statusCode ?? 500, statusMessage: error.value.statusCode === 404 ? 'Not found' : 'Could not load this race', fatal: true })
  }

  return { race: computed(() => data.value ?? null), status }
}
