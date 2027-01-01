/** State outlines, from public/maps/us-states.json (us-atlas, ISC License). */
export interface StateShape { id: string, name: string, d: string }

const SHAPES_URL = '/maps/us-states.json'
const SHAPES_KEY = 'us-states-map'

/**
 * Every state's outline, for a map of the country. Loads in the browser: the file is larger than most of the
 * pages with a map, and the browser keeps it from one page to the next. The preload starts it with the page.
 */
export function useStateShapes() {
  useHead({
    link: [{ key: SHAPES_KEY, rel: 'preload', as: 'fetch', href: SHAPES_URL, crossorigin: 'anonymous', fetchpriority: 'low' }]
  })
  const { data } = useFetch<StateShape[]>(SHAPES_URL, { server: false, lazy: true, key: SHAPES_KEY })
  return data
}

/** One state's outline. It is small, so the server draws it with the page. */
export function useStateShape(code: () => string) {
  const id = computed(() => code().toLowerCase())
  const { data } = useAsyncData(
    computed(() => `state-shape:${id.value}`),
    async () => {
      const shapes: StateShape[] = import.meta.server
        ? (await import('~~/public/maps/us-states.json')).default
        : await $fetch<StateShape[]>(SHAPES_URL)
      return shapes.find(s => s.id === id.value) ?? null
    },
    { lazy: true }
  )
  return data
}
