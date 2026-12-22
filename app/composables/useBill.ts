import type { BillPage, LobbyingVersion, RollCall } from '#shared/types/bill'

/** LD-203 window around the selected vote (DESIGN draft, bills.md): 90 days before it, or the whole calendar year. */
export type ContributionSpan = '90d' | 'year'

/**
 * Loads the bill in the route (/bills/[congress]/[bill]) and keeps the view state in the URL:
 * `vote` (the roll call shown), `span` (the contribution window) and `lobby` (the lobbying tab).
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

  /** The most recent roll call opens first (maintainer's call, Dec 22, 2026); `vote` in the URL picks another. */
  const rollCall = computed<RollCall | null>(() => {
    const list = bill.value?.roll_calls ?? []
    const asked = list.find(r => r.key === route.query.vote)
    if (asked) return asked
    return [...list].sort((x, y) => y.voted_on.localeCompare(x.voted_on) || y.roll_number - x.roll_number)[0] ?? null
  })

  const span = computed<ContributionSpan>(() => (route.query.span === 'year' ? 'year' : '90d'))
  const lobbyVersion = computed<LobbyingVersion>(() => (route.query.lobby === 'earlier' || route.query.lobby === 'after' ? route.query.lobby : 'current'))

  function setQuery(next: Record<string, string | undefined>) {
    return navigateTo({ query: { ...route.query, ...next } }, { replace: true })
  }

  return {
    bill,
    rollCall,
    span,
    lobbyVersion,
    setRollCall: (key: string) => setQuery({ vote: key }),
    setSpan: (s: ContributionSpan) => setQuery({ span: s === '90d' ? undefined : s }),
    setLobbyVersion: (v: LobbyingVersion) => setQuery({ lobby: v === 'current' ? undefined : v })
  }
}
