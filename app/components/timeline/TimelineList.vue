<script setup lang="ts" generic="T extends TimelineEvent">
/*
 * A chronology to read, ported from the UAP Gerb Knowledge Base (WikiTimeline) and restyled for
 * pac-track's ink, paper and brass: chapters headed in the display face with a "Part II of III"
 * kicker in small capitals, entries on a ruled spine like a ledger, filled ink nodes, and a brass
 * ring on the step being read.
 *
 * Above the entries the pinned chronometer (TimelineChronometer) shows the date under the
 * reader's eye and its phase over a proportional ruler of the whole span. Beneath it the entries
 * run down a spine that fills in as the reader passes each node. Scrolling moves the ruler's
 * cursor; clicking or dragging the ruler moves the page. Filters (by category, and major steps
 * only) live in the URL. Everything renders from the events and phases passed in, so whatever
 * builds them decides what the timeline shows; a page adds its own detail in the `entry` slot.
 * The video features of the original (sync, follow, now playing) are left out: no page here has a video.
 */
import type { Chapter, TimelineEvent, TimelinePhase } from '~/utils/timeline'
import type { RulerMark } from './TimelineChronometer.vue'
import { formatDate } from '~/utils/format'

const props = withDefaults(defineProps<{
  events: T[]
  phases?: TimelinePhase[]
  /** Accessible name, e.g. "Path to law". */
  label: string
  help?: string
  /** Prefix for this timeline's URL keys, so two timelines on a page keep their own filters. */
  queryKey?: string
}>(), { phases: () => [], help: '', queryKey: 'tl' })

defineSlots<{
  entry?: (props: { event: T & { index: number } }) => unknown
}>()

type Indexed = T & { index: number }
const sorted = computed<Indexed[]>(() => sortEvents(props.events).map((e, index) => ({ ...e, index })))

/* -- filters, kept in the URL (replace, not push) -- */
const route = useRoute()
const router = useRouter()
const catKey = computed(() => `${props.queryKey}-cat`)
const majorKey = computed(() => `${props.queryKey}-major`)
const queryString = (key: string) => {
  const raw = route.query[key]
  const v = Array.isArray(raw) ? raw[0] : raw
  return typeof v === 'string' && v ? v : null
}
const categories = computed(() => [...new Set(props.events.map(e => e.category).filter(Boolean))] as string[])
const active = ref<string | null>(queryString(catKey.value))
const majorOnly = ref(queryString(majorKey.value) === '1')
const filtered = computed(() => active.value !== null || majorOnly.value)

const revealArmed = ref(true)
watch([active, majorOnly], () => {
  revealArmed.value = false
  const query = Object.fromEntries(Object.entries(route.query).filter(([k]) => k !== catKey.value && k !== majorKey.value))
  if (active.value) query[catKey.value] = active.value
  if (majorOnly.value) query[majorKey.value] = '1'
  router.replace({ query })
  nextTick(() => cursor.refresh())
})

function isVisible(e: TimelineEvent): boolean {
  if (active.value && e.category !== active.value) return false
  if (majorOnly.value && e.significance !== 'major') return false
  return true
}

/* -- chapters -- */
const chapters = computed<Chapter<Indexed>[]>(() => chapterize(sorted.value.filter(isVisible), props.phases))
const phaseCount = computed(() => props.phases.length)
const visible = computed<Indexed[]>(() => chapters.value.flatMap(c => c.events))

function chapterRange(c: Chapter<Indexed>): string {
  if (c.kind === 'month' || (!c.from && !c.to)) return ''
  if (!c.from) return `to ${formatDate(c.to!)}`
  if (!c.to || c.to === c.from) return formatDate(c.from)
  return `${formatDate(c.from)} – ${formatDate(c.to)}`
}
function chapterKicker(c: Chapter<Indexed>): string {
  if (c.kind === 'phase' && phaseCount.value) return `Part ${roman(c.ordinal)} of ${roman(phaseCount.value)}`
  if (c.kind === 'before') return 'Before the first part'
  if (c.kind === 'after') return 'After the last part'
  return ''
}
function chapterMeta(c: Chapter<Indexed>): string {
  const n = c.events.length
  const major = c.events.filter(e => e.significance === 'major').length
  return `${n} ${n === 1 ? 'step' : 'steps'}${major ? ` · ${major} major` : ''}`
}

/* -- the ruler's geometry -- */
const scale = computed(() => timeScale(sorted.value, props.phases))
const ticks = computed(() => axisTicks(scale.value))
const bands = computed(() => phaseBands(props.phases, scale.value))
const positions = computed<Array<number | null>>(() => sorted.value.map((e) => {
  const d = dayOf(e.date)
  return d === null ? null : scale.value.pct(d)
}))
const lanes = computed(() => assignLanes(positions.value, 2.2))
const marks = computed<RulerMark[]>(() => sorted.value.flatMap((e, i) => {
  const pct = positions.value[i]
  if (pct === null || pct === undefined) return []
  return [{ index: i, pct, lane: Math.min(3, lanes.value[i] ?? 0), significance: e.significance ?? 'notable', title: e.title, date: formatDate(e.date), hidden: !isVisible(e) }]
}))

/* -- the reading cursor -- */
const root = ref<HTMLElement | null>(null)
const chronoHeight = ref(0)
const top = ref(0)
function measureChrono(): void {
  chronoHeight.value = root.value?.querySelector<HTMLElement>('.pt-chrono')?.offsetHeight ?? 0
  top.value = headerInset()
}
const cursor = useScrollCursor(root, { itemSelector: '.pt-entry', readingLine: 0.36, stickyOffset: () => chronoHeight.value })

const readingEntry = computed<Indexed | null>(() => visible.value[cursor.index.value] ?? null)
const nextEntry = computed<Indexed | null>(() => visible.value[cursor.index.value + 1] ?? null)
const readingIndex = computed(() => readingEntry.value?.index ?? -1)

const cursorPct = computed(() => {
  const a = readingEntry.value ? positions.value[readingEntry.value.index] ?? null : null
  const b = nextEntry.value ? positions.value[nextEntry.value.index] ?? null : null
  if (a === null && b === null) return 0
  if (a === null) return b!
  if (b === null) return a
  return lerp(a, b, cursor.t.value)
})
const readout = computed(() => {
  const a = readingEntry.value ? dayOf(readingEntry.value.date) : null
  const b = nextEntry.value ? dayOf(nextEntry.value.date) : null
  const day = a === null ? b : b === null ? a : Math.round(lerp(a, b, cursor.t.value))
  return day === null ? '' : formatDate(isoOfDay(day))
})
const readingChapter = computed<Chapter<Indexed> | null>(() => {
  const idx = readingIndex.value
  if (idx < 0) return chapters.value[0] ?? null
  return chapters.value.find(c => c.events.some(e => e.index === idx)) ?? null
})

const reduced = ref(false)
const positionOf = (sortedIndex: number) => visible.value.findIndex(e => e.index === sortedIndex)
function jump(sortedIndex: number): void {
  const pos = positionOf(sortedIndex)
  if (pos >= 0) cursor.scrollToIndex(pos, reduced.value ? 'auto' : 'smooth')
}
function scrub(pct: number): void {
  const { index, t } = positionForPct(pct, visible.value.map(e => positions.value[e.index] ?? 0))
  if (index >= 0) cursor.scrollToPosition(index, t)
}

onMounted(() => {
  reduced.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  measureChrono()
  window.addEventListener('resize', measureChrono)
})
onBeforeUnmount(() => window.removeEventListener('resize', measureChrono))

/** True when this entry opens a new month within its chapter: it gets the spine's month label. */
function opensMonth(c: Chapter<Indexed>, i: number): boolean {
  return i === 0 || c.events[i]!.date.slice(0, 7) !== c.events[i - 1]!.date.slice(0, 7)
}
const spineLabel = (date: string) => formatDate(date).replace(/ \d+,/, '').replace(/ \d{4}$/, '')

/* -- v-reveal: rise and fade in the first time an entry scrolls into view (0.3s, off with Reduce Motion) -- */
let io: IntersectionObserver | null = null
const vReveal = {
  mounted(el: HTMLElement, binding: { value: { delay?: number } | false }) {
    if (binding.value === false || reduced.value || typeof IntersectionObserver === 'undefined') return
    if (el.getBoundingClientRect().top < window.innerHeight) return
    el.classList.add('pt-reveal')
    el.style.transitionDelay = `${binding.value?.delay ?? 0}ms`
    io ??= new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        entry.target.classList.add('is-in')
        io!.unobserve(entry.target)
      }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 })
    io.observe(el)
  },
  unmounted(el: HTMLElement) {
    io?.unobserve(el)
  }
}
onBeforeUnmount(() => io?.disconnect())
</script>

<template>
  <div
    v-if="events.length"
    ref="root"
    class="pt-timeline"
    :style="{ '--chrono-h': `${chronoHeight}px`, '--tl-top': `${top}px` }"
  >
    <TimelineChronometer
      :ticks="ticks"
      :bands="bands"
      :marks="marks"
      :cursor-pct="cursorPct"
      :readout="readout"
      :phase-label="readingChapter?.label ?? ''"
      :phase-range="readingChapter ? chapterRange(readingChapter) : ''"
      :phase-ordinal="readingChapter?.kind === 'phase' ? readingChapter.ordinal : 0"
      :phase-count="phaseCount"
      :reading-index="readingIndex"
      :shown="visible.length"
      :total="events.length"
      :filtered="filtered"
      :label="label"
      :help="help"
      @jump="jump"
      @scrub="scrub"
    >
      <template #filters>
        <div class="flex flex-wrap items-center gap-1.5">
          <UButton
            label="All"
            size="xs"
            :color="active === null ? 'primary' : 'neutral'"
            :variant="active === null ? 'solid' : 'outline'"
            :aria-pressed="active === null"
            @click="active = null"
          />
          <UButton
            v-for="c in categories"
            :key="c"
            :label="c"
            size="xs"
            :color="active === c ? 'primary' : 'neutral'"
            :variant="active === c ? 'solid' : 'outline'"
            :aria-pressed="active === c"
            @click="active = active === c ? null : c"
          />
          <span
            class="mx-1 h-4 w-px bg-(--pt-rule)"
            aria-hidden="true"
          />
          <UButton
            label="Major steps only"
            icon="i-lucide-star"
            size="xs"
            :color="majorOnly ? 'primary' : 'neutral'"
            :variant="majorOnly ? 'solid' : 'outline'"
            :aria-pressed="majorOnly"
            @click="majorOnly = !majorOnly"
          />
        </div>
      </template>
    </TimelineChronometer>

    <p
      v-if="!visible.length"
      class="mt-8 text-sm text-muted"
    >
      No steps match these filters.
    </p>

    <section
      v-for="chapter in chapters"
      :key="chapter.key"
      class="mt-9 first-of-type:mt-6"
      :aria-labelledby="`${queryKey}-ch-${chapter.key}`"
    >
      <header class="pt-chapter-head mb-4">
        <div
          v-if="chapterKicker(chapter) || chapterRange(chapter)"
          class="pt-smallcaps flex flex-wrap items-center gap-2 text-sm text-(--pt-ink-2)"
        >
          <span v-if="chapterKicker(chapter)">{{ chapterKicker(chapter) }}</span>
          <span
            v-if="chapterKicker(chapter) && chapterRange(chapter)"
            aria-hidden="true"
          >·</span>
          <span v-if="chapterRange(chapter)">{{ chapterRange(chapter) }}</span>
        </div>
        <h3
          :id="`${queryKey}-ch-${chapter.key}`"
          class="mt-1 font-display text-[clamp(26px,3.6vw,34px)] leading-[1.05] font-normal text-balance"
        >
          {{ chapter.label }}
        </h3>
        <p
          v-if="chapter.summary"
          class="mt-2 max-w-[60ch] text-toned"
        >
          {{ chapter.summary }}
        </p>
        <div class="mt-1.5 text-xs text-muted">
          {{ chapterMeta(chapter) }}
        </div>
      </header>

      <ol class="pt-rail">
        <li
          v-for="(event, i) in chapter.events"
          :key="`${event.date}-${event.title}-${event.index}`"
          v-reveal="revealArmed ? { delay: (i % 4) * 40 } : false"
          class="pt-entry"
          :class="{
            'is-major': event.significance === 'major',
            'is-minor': event.significance === 'minor',
            'is-passed': positionOf(event.index) < cursor.index.value,
            'is-active': positionOf(event.index) === cursor.index.value
          }"
          :style="{ '--t': positionOf(event.index) === cursor.index.value ? cursor.t.value : 0 }"
        >
          <span
            class="pt-spine-node"
            aria-hidden="true"
          />
          <span
            v-if="opensMonth(chapter, i)"
            class="pt-spine-month pt-smallcaps"
            aria-hidden="true"
          >{{ spineLabel(event.date) }}</span>
          <article class="pt-entry-card">
            <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
              <span
                v-if="event.category"
                class="pt-smallcaps rounded-full border border-default px-2 text-[13px] text-(--pt-ink-2)"
              >{{ event.category }}</span>
              <time
                :datetime="event.date"
                class="text-toned tabular-nums"
              >{{ formatDate(event.date) }}</time>
              <span
                v-if="event.significance === 'major'"
                class="inline-flex items-center gap-1 text-(--pt-ink-2)"
              ><span
                class="text-brass"
                aria-hidden="true"
              >★</span>Major step</span>
            </div>
            <h4 class="pt-entry-title mt-1">
              {{ event.title }}
            </h4>
            <p
              v-if="event.summary"
              class="mt-1 text-sm text-toned"
            >
              {{ event.summary }}
            </p>
            <slot
              name="entry"
              :event="event"
            />
          </article>
        </li>
      </ol>
    </section>
  </div>
</template>

<style scoped>
.pt-smallcaps { font-variant-caps: all-small-caps; letter-spacing: 0.05em; }
.pt-chapter-head { scroll-margin-top: calc(var(--tl-top, 0px) + var(--chrono-h, 0px) + 12px); }

/* The rail: entries on a ruled spine. The <ol> carries a class, so no list styles reach it. */
.pt-rail {
  --spine-x: 64px;
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 0;
  padding: 0 0 0 84px;
  list-style: none;
}
/* The track: a ledger's double hairline the full height of the chapter. */
.pt-rail::before {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  left: calc(var(--spine-x) - 1px);
  width: 4px;
  border-inline: 1px solid var(--pt-rule);
}
.pt-entry {
  position: relative;
  scroll-margin-top: calc(var(--tl-top, 0px) + var(--chrono-h, 0px) + 12px);
}
/* The inked segment for this entry: full once passed, partial while being read (--t). */
.pt-entry::before {
  content: '';
  position: absolute;
  top: -10px;
  bottom: 0;
  left: calc(var(--spine-x) - 84px);
  width: 2px;
  background: linear-gradient(var(--pt-ink) calc(var(--t, 0) * 100%), transparent calc(var(--t, 0) * 100%));
  opacity: 0;
  transition: opacity var(--pt-duration-fade);
}
.pt-entry.is-passed::before, .pt-entry.is-active::before { opacity: 1; }
.pt-entry.is-passed::before { background: var(--pt-ink); }
.pt-spine-node {
  position: absolute;
  top: 16px;
  left: calc(var(--spine-x) - 84px - 5px);
  width: 12px;
  height: 12px;
  border-radius: 999px;
  background: var(--pt-surface);
  border: 2px solid var(--pt-ink-3);
  transition: background-color var(--pt-duration-fade), border-color var(--pt-duration-fade), box-shadow var(--pt-duration-fade);
}
.pt-entry.is-major .pt-spine-node { border-color: var(--pt-ink); }
.pt-entry.is-passed .pt-spine-node { background: var(--pt-ink); border-color: var(--pt-ink); }
.pt-entry.is-active .pt-spine-node {
  background: var(--pt-ink);
  border-color: var(--pt-ink);
  box-shadow: 0 0 0 2px var(--pt-surface), 0 0 0 4px var(--pt-brass);
}
.pt-spine-month {
  position: absolute;
  top: 12px;
  left: -84px;
  width: 52px;
  text-align: right;
  font-family: var(--font-display);
  font-size: 17px;
  line-height: 1;
  color: var(--pt-ink-3);
  transition: color var(--pt-duration-fade);
}
.pt-entry.is-active .pt-spine-month, .pt-entry.is-passed .pt-spine-month { color: var(--pt-ink); }

.pt-entry-card {
  padding: 12px 16px 14px;
  border: 1px solid var(--pt-rule);
  border-left: 3px solid var(--pt-rule);
  border-radius: 10px;
  background: var(--pt-surface);
  transition: border-color var(--pt-duration-fade), background-color var(--pt-duration-fade);
}
.pt-entry-card:hover { background: var(--pt-surface-2); }
.pt-entry.is-major .pt-entry-card { border-left-color: var(--pt-ink); }
.pt-entry.is-active .pt-entry-card { border-color: var(--pt-ink-3); border-left-color: var(--pt-brass); }
.pt-entry-title { font-size: 16px; font-weight: 600; line-height: 1.4; }
.pt-entry.is-major .pt-entry-title { font-family: var(--font-display); font-size: 21px; font-weight: 400; line-height: 1.25; }
.pt-entry.is-minor .pt-entry-title { font-size: 15px; }

/* Reveal: rises 10px and fades in over the movement duration. */
.pt-reveal { opacity: 0; transform: translateY(10px); transition: opacity var(--pt-duration-motion) ease-out, transform var(--pt-duration-motion) ease-out; }
.pt-reveal.is-in { opacity: 1; transform: none; }

@media (max-width: 640px) {
  .pt-rail { --spine-x: 9px; padding-left: 28px; }
  .pt-entry::before { left: calc(var(--spine-x) - 28px); }
  .pt-spine-node { left: calc(var(--spine-x) - 28px - 5px); }
  .pt-spine-month { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .pt-reveal { opacity: 1; transform: none; transition: none; }
}
</style>
