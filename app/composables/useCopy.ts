/** How long a button reads "Copied". */
const COPIED_MS = 2000

/** Copies text. `copied` is true for a moment after, for the button and a status line. */
export function useCopy() {
  const toast = useToast()
  const copied = ref(false)
  let reset: ReturnType<typeof setTimeout> | undefined

  /** `otherwise` tells the reader what to do when the browser blocks the clipboard. */
  async function copy(text: string, otherwise: string) {
    try {
      await navigator.clipboard.writeText(text)
      copied.value = true
      clearTimeout(reset)
      reset = setTimeout(() => (copied.value = false), COPIED_MS)
    } catch {
      toast.add({ title: 'It could not be copied', description: otherwise, color: 'error', icon: 'i-lucide-circle-alert' })
    }
  }

  onScopeDispose(() => clearTimeout(reset))

  return { copied, copy }
}
