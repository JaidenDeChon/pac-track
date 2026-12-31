/**
 * False on the server and in the first pass in the browser, which must draw the same page the server did;
 * true from then on. For what only the browser knows: saved choices, or the query of a prerendered page.
 * A reader who comes from another page of the site has it at once.
 */
export function usePageReady(): Readonly<Ref<boolean>> {
  const ready = ref(import.meta.client && !useNuxtApp().isHydrating)
  onMounted(() => {
    ready.value = true
  })
  return readonly(ready)
}
