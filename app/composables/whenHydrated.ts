/**
 * Runs `task` once the browser has finished matching the page to the server's HTML, or at once when the reader
 * came from another page of the site. For reading what only the browser has, such as saved choices: read any
 * earlier, they would make the first pass differ from the server's page.
 */
export function whenHydrated(task: () => void) {
  const nuxtApp = useNuxtApp()
  if (nuxtApp.isHydrating) nuxtApp.hooks.hookOnce('app:suspense:resolve', task)
  else task()
}
