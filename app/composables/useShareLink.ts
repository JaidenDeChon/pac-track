/** How long the button reads "Link copied". */
const COPIED_MS = 2000

/**
 * Shares the page's address: the device's share sheet where there is one, else the clipboard.
 * `copied` is true for a moment after a copy, for the button and a status line.
 */
export function useShareLink(title: Readonly<Ref<string>>) {
  const copied = ref(false)

  async function share() {
    const url = window.location.href
    try {
      if (navigator.share) return await navigator.share({ title: title.value, url })
      await navigator.clipboard.writeText(url)
      copied.value = true
      setTimeout(() => (copied.value = false), COPIED_MS)
    } catch {
      // Dismissed share sheet or blocked clipboard: nothing to do.
    }
  }

  return { copied, share }
}
