import type { DonorFunding } from '#shared/types/donor'

/**
 * Who funded the committee, for the period on the page. A failed request leaves `funding` null and
 * the page as it is: the section then says the data is unavailable.
 */
export async function useDonorFunding(slug: () => string, cycle: () => number | null) {
  const period = computed(() => cycle() ?? 'career')
  const { data, status } = await useFetch<DonorFunding>(() => `/api/donors/${slug()}/funding`, {
    query: { cycle: period },
    key: computed(() => `donor-funding:${slug()}:${period.value}`),
    lazy: true,
    // No committee yet: the page is redirecting from an FEC ID.
    immediate: slug() !== ''
  })
  return {
    funding: computed(() => (status.value === 'success' ? data.value ?? null : null)),
    loading: computed(() => status.value === 'pending' || status.value === 'idle')
  }
}
