import type { Ref } from 'vue'
import { cursorFor } from '~/utils/timeline'

export interface ScrollCursorOptions {
  /** CSS selector for the entries inside `listRoot`, in reading order. */
  itemSelector: string
  /** Where the reading line sits, as a fraction of the visible area below the header. */
  readingLine?: number
  /** Extra space (px) to leave above an entry when scrolling to it: the pinned chronometer's height. */
  stickyOffset?: () => number
}

/** How much of the top of the window sits under the sticky site header. */
export function headerInset(): number {
  if (typeof document === 'undefined') return 0
  const head = document.querySelector<HTMLElement>('.site-head')
  return head ? Math.max(0, head.getBoundingClientRect().bottom) : 0
}

/**
 * The one scroll pass behind the timeline's reading cursor (ported from the UAP Gerb Knowledge
 * Base). Entry offsets are measured in one batched read (on mount, on resize of the list, and
 * on demand with `refresh()`), never inside the scroll handler. The window's passive `scroll`
 * event schedules one frame that works out which entry sits at the reading line and how far the
 * line has travelled toward the next one. Nothing here touches the DOM per frame.
 */
export function useScrollCursor(listRoot: Ref<HTMLElement | null>, opts: ScrollCursorOptions) {
  const readingLine = opts.readingLine ?? 0.35

  const index = ref(-1)
  const t = ref(0)

  let offsets: number[] = []
  let frame = 0
  let measureFrame = 0
  let resizeObserver: ResizeObserver | null = null

  /** An element's top in document space, from the offsetParent chain (layout position, not the transformed box). */
  function layoutTop(el: HTMLElement): number {
    let y = 0
    let node: HTMLElement | null = el
    while (node) {
      y += node.offsetTop
      node = node.offsetParent as HTMLElement | null
    }
    return y
  }

  function lineOffset(): number {
    const inset = headerInset() + (opts.stickyOffset?.() ?? 0)
    return inset + (window.innerHeight - inset) * readingLine
  }

  function measure(): void {
    measureFrame = 0
    if (!listRoot.value) return
    offsets = Array.from(listRoot.value.querySelectorAll<HTMLElement>(opts.itemSelector), layoutTop)
    compute()
  }

  function compute(): void {
    frame = 0
    const cursor = cursorFor(window.scrollY + lineOffset(), offsets)
    if (cursor.index !== index.value) index.value = cursor.index
    if (cursor.t !== t.value) t.value = cursor.t
  }

  function onScroll(): void {
    if (!frame) frame = requestAnimationFrame(compute)
  }

  /** Re-measure entry offsets (after a filter change, say). Coalesced to one frame. */
  function refresh(): void {
    if (!measureFrame) measureFrame = requestAnimationFrame(measure)
  }

  function scrollToIndex(i: number, behavior: ScrollBehavior = 'smooth'): void {
    const top = offsets[i]
    if (top === undefined) return
    const target = Math.max(0, top - headerInset() - (opts.stickyOffset?.() ?? 0) - 12)
    window.scrollTo({ top: target, behavior })
  }

  /** Put the reading line at entry `i`, fraction `t` of the way to the next. Instant, for scrubbing. */
  function scrollToPosition(i: number, frac: number): void {
    const here = offsets[i]
    if (here === undefined) return
    const next = offsets[i + 1] ?? here
    const y = here + (next - here) * Math.min(1, Math.max(0, frac))
    window.scrollTo({ top: Math.max(0, y - lineOffset()), behavior: 'auto' })
  }

  onMounted(() => {
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', refresh)
    if (typeof ResizeObserver !== 'undefined' && listRoot.value) {
      resizeObserver = new ResizeObserver(refresh)
      resizeObserver.observe(listRoot.value)
    }
    refresh()
  })

  onBeforeUnmount(() => {
    window.removeEventListener('scroll', onScroll)
    window.removeEventListener('resize', refresh)
    resizeObserver?.disconnect()
    if (frame) cancelAnimationFrame(frame)
    if (measureFrame) cancelAnimationFrame(measureFrame)
  })

  return { index, t, refresh, scrollToIndex, scrollToPosition }
}
