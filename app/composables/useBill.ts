import type { BillPage, RollCall } from '#shared/types/bill'

/** LD-203 window around the selected vote (DESIGN draft, bills.md): 90 days before it, or the whole calendar year. */
export type ContributionSpan = '90d' | 'year'

/**
 * Loads the bill in the route (/bills/[congress]/[bill]) and keeps the view state in the URL:
 * `vote` (the roll call shown) and `span` (the contribution window).
 */
export async function useBill() {
  const route = useRoute()
  const path = computed(() => (route.params.path as string[]).join('/'))

  const { data, error } = await useFetch<BillPage>(() => `/api/bills/${path.value}`, {
    key: computed(() => `bill:${path.value}`)
  })
  if (error.value) {
    throw createError({ statusCode: error.value.statusCode ?? 500, statusMessage: error.value.statusCode === 404 ? 'Not found' : 'Could not load this bill', fatal: true })
  }

  const bill = computed(() => data.value ?? null)

  /**
   * The passage vote in the chamber where the bill started opens first (the Senate for an S. bill),
   * else the latest roll call; `vote` in the URL picks another.
   */
  const rollCall = computed<RollCall | null>(() => {
    const b = bill.value
    const list = b?.roll_calls ?? []
    const asked = list.find(r => r.key === route.query.vote)
    if (asked || !b) return asked ?? null
    const origin = b.bill_type.startsWith('s') ? 'upper' : 'lower'
    const byDate = [...list].sort((x, y) => y.voted_on.localeCompare(x.voted_on))
    return byDate.find(r => r.passage && r.chamber === origin) ?? byDate[0] ?? null
  })

  const span = computed<ContributionSpan>(() => (route.query.span === 'year' ? 'year' : '90d'))

  function setQuery(next: Record<string, string | undefined>) {
    return navigateTo({ query: { ...route.query, ...next } }, { replace: true })
  }

  return {
    bill,
    rollCall,
    span,
    setRollCall: (key: string) => setQuery({ vote: key }),
    setSpan: (s: ContributionSpan) => setQuery({ span: s === '90d' ? undefined : s })
  }
}
