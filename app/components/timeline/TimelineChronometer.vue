<script setup lang="ts">
/*
 * The timeline's pinned instrument, ported from the UAP Gerb Knowledge Base (TimelineChronometer)
 * and restyled for pac-track: ink, paper and brass, the display face for the date, small capitals
 * for labels, a ledger double rule, and a brass star for the reading cursor and for major steps.
 *
 * Row one is the readout: the date under the reader's eye, the phase it belongs to, and the
 * filter and help buttons. Row two is the ruler: a proportional axis of the whole span with phase
 * bands, one tick per entry (height by significance, nearby dates stacked into lanes), and a
 * reading cursor that glides as the reader scrolls. Clicking the ruler jumps to the nearest
 * entry; dragging the cursor scrubs the page; the arrow, Page, Home and End keys step through.
 */
import type { AxisTick, PhaseBand } from '~/utils/timeline'

export interface RulerMark {
  /** Index into the parent's sorted event list. */
  index: number
  pct: number
  lane: number
  significance: string
  title: string
  date: string
  /** Filtered out by the current filters. */
  hidden: boolean
}

const props = withDefaults(defineProps<{
  ticks: AxisTick[]
  bands: PhaseBand[]
  marks: RulerMark[]
  /** Reading cursor position along the ruler, 0–100. */
  cursorPct: number
  /** Date under the reading line, already formatted. */
  readout: string
  phaseLabel: string
  phaseRange: string
  /** 1-based phase ordinal and count for the kicker; 0 hides it. */
  phaseOrdinal: number
  phaseCount: number
  /** Sorted index of the entry at the reading line, or -1. */
  readingIndex: number
  shown: number
  total: number
  filtered: boolean
  label: string
  help?: string
}>(), { help: '' })

const emit = defineEmits<{
  jump: [index: number]
  scrub: [pct: number]
}>()

/* -- pinned: a sentinel above the bar leaves the viewport when the bar pins -- */
const sentinel = ref<HTMLElement | null>(null)
const pinned = ref(false)
let observer: IntersectionObserver | null = null
onMounted(() => {
  const mark = sentinel.value
  if (!mark || typeof IntersectionObserver === 'undefined') return
  const block = mark.parentElement
  let sentinelAbove = false
  let blockOnScreen = true
  observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.target === mark) sentinelAbove = !entry.isIntersecting && entry.boundingClientRect.top < (entry.rootBounds?.top ?? 0)
      else blockOnScreen = entry.isIntersecting
    }
    pinned.value = sentinelAbove && blockOnScreen
  }, { rootMargin: `-${headerInset()}px 0px 0px 0px`, threshold: 0 })
  observer.observe(mark)
  if (block) observer.observe(block)
})
onBeforeUnmount(() => observer?.disconnect())

/* -- ruler -- */
const ruler = ref<HTMLElement | null>(null)
const visibleMarks = computed(() => props.marks.filter(m => !m.hidden))

function nearestMark(pct: number): RulerMark | null {
  let best: RulerMark | null = null
  let bestDist = Infinity
  for (const m of visibleMarks.value) {
    const d = Math.abs(m.pct - pct)
    if (d < bestDist) {
      bestDist = d
      best = m
    }
  }
  return best
}

function pctAt(clientX: number): number | null {
  if (!ruler.value) return null
  const rect = ruler.value.getBoundingClientRect()
  if (rect.width <= 0) return null
  return Math.min(100, Math.max(0, ((clientX - rect.left) / rect.width) * 100))
}

/* A click, not pointerdown: a vertical swipe that starts on the bar must scroll the page. */
function onRulerClick(event: MouseEvent): void {
  if (suppressClick) return
  const pct = pctAt(event.clientX)
  if (pct === null) return
  const m = nearestMark(pct)
  if (m) emit('jump', m.index)
}

/* -- scrubbing: drag the reading cursor and the page follows -- */
const scrubbing = ref(false)
let suppressClick = false
let scrubFrame = 0
let scrubPct: number | null = null

function scrubTo(clientX: number): void {
  scrubPct = pctAt(clientX)
  if (!scrubFrame) {
    scrubFrame = requestAnimationFrame(() => {
      scrubFrame = 0
      if (scrubPct !== null) emit('scrub', scrubPct)
    })
  }
}
function onCursorDown(event: PointerEvent): void {
  if (event.button !== 0) return
  event.preventDefault()
  event.stopPropagation()
  scrubbing.value = true
  try {
    (event.currentTarget as Element).setPointerCapture(event.pointerId)
  } catch {
    // Capture only keeps a fast drag attached; carry on without it.
  }
  scrubTo(event.clientX)
}
function onCursorMove(event: PointerEvent): void {
  if (scrubbing.value) scrubTo(event.clientX)
}
function onCursorUp(event: PointerEvent): void {
  if (!scrubbing.value) return
  scrubbing.value = false
  suppressClick = true
  setTimeout(() => (suppressClick = false), 0)
  try {
    (event.currentTarget as Element).releasePointerCapture(event.pointerId)
  } catch {
    // Already released.
  }
}
onBeforeUnmount(() => {
  if (scrubFrame) cancelAnimationFrame(scrubFrame)
})

function step(delta: number): void {
  const list = visibleMarks.value
  if (!list.length) return
  const at = list.findIndex(m => m.index === props.readingIndex)
  const next = Math.min(list.length - 1, Math.max(0, (at < 0 ? 0 : at) + delta))
  emit('jump', list[next]!.index)
}

function onRulerKey(event: KeyboardEvent): void {
  const keys: Record<string, () => void> = {
    ArrowLeft: () => step(-1),
    ArrowDown: () => step(-1),
    ArrowRight: () => step(1),
    ArrowUp: () => step(1),
    PageDown: () => step(-5),
    PageUp: () => step(5),
    Home: () => visibleMarks.value.length && emit('jump', visibleMarks.value[0]!.index),
    End: () => visibleMarks.value.length && emit('jump', visibleMarks.value.at(-1)!.index)
  }
  const fn = keys[event.key]
  if (!fn) return
  event.preventDefault()
  fn()
}

const readingMark = computed(() => props.marks.find(m => m.index === props.readingIndex) ?? null)
const sliderText = computed(() => {
  const m = readingMark.value
  if (!m) return 'No entry selected'
  const position = visibleMarks.value.findIndex(v => v.index === m.index) + 1
  return `${m.date}: ${m.title} (entry ${position} of ${visibleMarks.value.length}${props.phaseLabel ? `, ${props.phaseLabel}` : ''})`
})
const sliderNow = computed(() => Math.max(0, visibleMarks.value.findIndex(v => v.index === props.readingIndex)))

const bandLabelFits = (band: PhaseBand) => band.pctTo - band.pctFrom >= 12
const kicker = computed(() => (props.phaseOrdinal > 0 && props.phaseCount > 0 ? `Part ${roman(props.phaseOrdinal)} of ${roman(props.phaseCount)}` : ''))
</script>

<template>
  <div
    ref="sentinel"
    class="h-px -mt-px"
    aria-hidden="true"
  />
  <div
    class="pt-chrono"
    :class="{ 'is-pinned': pinned }"
    role="region"
    :aria-label="`${label} controls`"
    :style="{ '--cursor': `${cursorPct}%` }"
  >
    <div class="flex min-h-10 items-center gap-3.5 max-sm:min-h-8.5 max-sm:gap-2.5">
      <div
        class="flex-none font-display text-[28px] leading-none tabular-nums max-sm:text-[20px]"
        aria-hidden="true"
      >
        {{ readout || '—' }}
      </div>
      <div class="pt-chrono-phase flex min-w-0 items-baseline gap-1.5 text-sm">
        <span class="truncate font-semibold">{{ phaseLabel }}</span>
        <span
          v-if="phaseRange"
          class="whitespace-nowrap text-muted max-sm:hidden"
        >{{ phaseRange }}</span>
        <span
          v-if="kicker"
          class="whitespace-nowrap text-muted max-sm:hidden"
        >{{ kicker }}</span>
      </div>
      <div class="ml-auto flex flex-none items-center gap-1">
        <UPopover :content="{ side: 'bottom', align: 'end' }">
          <UButton
            icon="i-lucide-sliders-horizontal"
            :color="filtered ? 'primary' : 'neutral'"
            :variant="filtered ? 'soft' : 'ghost'"
            size="sm"
            :aria-label="`Choose which steps to show (${shown} of ${total} shown)`"
          >
            <span class="tabular-nums">{{ shown }}<span class="px-0.5 text-muted">/</span>{{ total }}</span>
          </UButton>
          <template #content>
            <div class="max-w-[min(92vw,420px)] p-3">
              <slot name="filters" />
            </div>
          </template>
        </UPopover>
        <UPopover
          v-if="help"
          :content="{ side: 'bottom', align: 'end' }"
        >
          <UButton
            icon="i-lucide-info"
            color="neutral"
            variant="ghost"
            size="sm"
            square
            :aria-label="`How to use this ${label.toLowerCase()}`"
          />
          <template #content>
            <p class="w-80 max-w-[92vw] p-3 text-sm text-toned">
              {{ help }}
            </p>
          </template>
        </UPopover>
      </div>
    </div>

    <div
      ref="ruler"
      class="pt-ruler"
      role="slider"
      tabindex="0"
      :aria-label="`Jump to a step on the ${label.toLowerCase()}`"
      aria-orientation="horizontal"
      :aria-valuemin="0"
      :aria-valuemax="Math.max(0, visibleMarks.length - 1)"
      :aria-valuenow="sliderNow"
      :aria-valuetext="sliderText"
      @click="onRulerClick"
      @keydown="onRulerKey"
    >
      <div
        v-for="(band, i) in bands"
        :key="band.id"
        class="pt-ruler-band"
        :class="{ 'is-alt': i % 2 === 1, 'is-current': band.label === phaseLabel }"
        :style="{ left: `${band.pctFrom}%`, width: `${band.pctTo - band.pctFrom}%` }"
        aria-hidden="true"
      >
        <span
          v-if="bandLabelFits(band)"
          class="pt-ruler-band-label"
        >{{ band.label }}</span>
      </div>
      <div
        v-for="tick in ticks"
        :key="tick.day"
        class="pt-ruler-tick"
        :class="{ 'is-major': tick.major }"
        :style="{ left: `${tick.pct}%` }"
        aria-hidden="true"
      >
        <span
          v-if="tick.major"
          class="pt-ruler-tick-label"
        >{{ tick.label }}</span>
      </div>
      <div
        class="pt-ruler-fill"
        aria-hidden="true"
      />
      <span
        v-for="m in marks"
        :key="m.index"
        class="pt-ruler-mark"
        :class="[`is-${m.significance || 'notable'}`, { 'is-hidden': m.hidden, 'is-passed': m.index <= readingIndex, 'is-reading': m.index === readingIndex }]"
        :style="{ 'left': `${m.pct}%`, '--lane': m.lane }"
        :title="m.hidden ? undefined : `${m.date} · ${m.title}`"
        aria-hidden="true"
        @click.stop="!m.hidden && emit('jump', m.index)"
      />
      <div
        class="pt-ruler-cursor"
        :class="{ 'is-scrubbing': scrubbing }"
        title="You are reading here. Drag to move through the steps."
        aria-hidden="true"
        @pointerdown="onCursorDown"
        @pointermove="onCursorMove"
        @pointerup="onCursorUp"
        @pointercancel="onCursorUp"
        @click.stop
      />
    </div>
  </div>
</template>

<style scoped>
/* Pinned under the site header, on the paper surface, closed by a ledger double rule once pinned. */
.pt-chrono {
  position: sticky;
  top: var(--tl-top, 0px);
  z-index: 10;
  margin-inline: -12px;
  padding: 8px 12px 4px;
  background: var(--pt-surface);
  border-bottom: 3px double transparent;
  transition: border-color var(--pt-duration-fade);
}
.pt-chrono.is-pinned { border-bottom-color: var(--pt-rule); }
.pt-chrono-phase { font-variant-caps: all-small-caps; letter-spacing: 0.04em; }

.pt-ruler {
  --baseline: 16px;
  position: relative;
  height: 52px;
  margin-top: 6px;
  cursor: pointer;
  touch-action: pan-y;
  user-select: none;
}
.pt-ruler:focus-visible { outline: 3px solid var(--pt-brass); outline-offset: 2px; border-radius: 4px; }

.pt-ruler-band {
  position: absolute;
  top: 0;
  bottom: var(--baseline);
  overflow: hidden;
  background: var(--pt-surface-2);
  border-left: 1px solid var(--pt-rule);
  border-top: 2px solid transparent;
  transition: border-color var(--pt-duration-fade);
}
.pt-ruler-band.is-alt { background: color-mix(in oklab, var(--pt-surface-2) 55%, var(--pt-surface)); }
.pt-ruler-band.is-current { border-top-color: var(--pt-brass); }
.pt-ruler-band-label {
  position: absolute;
  top: 3px;
  left: 6px;
  max-width: calc(100% - 10px);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11px;
  font-weight: 600;
  font-variant-caps: all-small-caps;
  letter-spacing: 0.06em;
  color: var(--pt-ink-2);
}

.pt-ruler-tick {
  position: absolute;
  bottom: var(--baseline);
  width: 1px;
  height: 4px;
  background: var(--pt-rule);
  transform: translateX(-0.5px);
}
.pt-ruler-tick.is-major { height: 8px; background: var(--pt-ink-3); }
.pt-ruler-tick-label {
  position: absolute;
  top: 10px;
  left: 0;
  transform: translateX(-50%);
  white-space: nowrap;
  font-size: 11px;
  font-variant-caps: all-small-caps;
  letter-spacing: 0.05em;
  color: var(--pt-ink-3);
}
.pt-ruler-tick:first-of-type .pt-ruler-tick-label { transform: none; }

/* The rule that draws itself: an ink baseline filled up to the reading cursor. */
.pt-ruler::after {
  content: '';
  position: absolute;
  inset-inline: 0;
  bottom: calc(var(--baseline) - 1px);
  height: 1px;
  background: var(--pt-rule);
}
.pt-ruler-fill {
  position: absolute;
  left: 0;
  bottom: calc(var(--baseline) - 1px);
  height: 2px;
  width: var(--cursor);
  background: var(--pt-ink);
}

/* Entry ticks in ink, height by significance; a major step carries a small brass star. */
.pt-ruler-mark {
  --h: 10px;
  position: absolute;
  bottom: var(--baseline);
  z-index: 1;
  display: block;
  width: 18px;
  height: calc(var(--h) + var(--lane) * 7px + 10px);
  transform: translateX(-50%);
  cursor: pointer;
}
.pt-ruler-mark.is-hidden { pointer-events: none; }
.pt-ruler-mark::before {
  content: '';
  position: absolute;
  left: 50%;
  bottom: calc(var(--lane) * 7px);
  width: 2px;
  height: var(--h);
  transform: translateX(-50%);
  background: var(--pt-ink);
  opacity: 0.45;
  transition: opacity var(--pt-duration-fade);
}
.pt-ruler-mark.is-major { --h: 16px; }
.pt-ruler-mark.is-major::before { width: 3px; }
.pt-ruler-mark.is-major::after {
  content: '★';
  position: absolute;
  left: 50%;
  bottom: calc(var(--lane) * 7px + var(--h) - 2px);
  transform: translateX(-50%);
  font-size: 10px;
  line-height: 1;
  color: var(--pt-brass);
  opacity: 0.6;
  transition: opacity var(--pt-duration-fade);
}
.pt-ruler-mark.is-minor { --h: 7px; }
.pt-ruler-mark.is-passed::before, .pt-ruler-mark.is-passed::after, .pt-ruler-mark:hover::before { opacity: 1; }
.pt-ruler-mark.is-hidden::before, .pt-ruler-mark.is-hidden::after { opacity: 0.15; }
.pt-ruler-mark.is-reading::before { opacity: 1; box-shadow: 0 0 0 2px var(--pt-surface), 0 0 0 3px var(--pt-brass); }

/* Reading cursor: a brass hairline with a brass star at the baseline, draggable. */
.pt-ruler-cursor {
  position: absolute;
  top: 0;
  bottom: var(--baseline);
  left: var(--cursor);
  z-index: 4;
  width: 0;
  border-left: 2px solid var(--pt-brass);
  cursor: grab;
  touch-action: none;
}
.pt-ruler-cursor::before {
  content: '';
  position: absolute;
  top: -4px;
  bottom: -10px;
  left: -11px;
  width: 20px;
}
.pt-ruler-cursor::after {
  content: '★';
  position: absolute;
  left: -7px;
  bottom: -9px;
  font-size: 12px;
  line-height: 1;
  color: var(--pt-brass);
}
.pt-ruler-cursor.is-scrubbing { cursor: grabbing; }

@media (max-width: 640px) {
  .pt-ruler { height: 44px; }
  .pt-ruler-band-label { display: none; }
}
</style>
