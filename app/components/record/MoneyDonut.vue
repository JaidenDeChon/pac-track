<script setup lang="ts">
/*
 * Donut of one kind of money split into parts, with a legend. Pointing at or focusing a slice
 * or legend row shows its share in the middle. Every chart has a "View as table" next to it.
 */
import { formatUsd } from '~/utils/format'
import { compactUsd, donutPaths, formatShare } from '~/utils/money'

export interface DonutItem {
  key: string
  label: string
  amount: number
  color: string
  /** Second line in the legend, e.g. "12 committees". */
  note?: string
  /** Legend heading this row starts, shown once. */
  group?: string
  /** Short name for the middle of the donut. */
  short?: string
}

const props = defineProps<{
  items: DonutItem[]
  centerTop: string
  centerSub: string
  label: string
  large?: boolean
}>()

const active = ref<string | null>(null)
const total = computed(() => props.items.reduce((s, i) => s + (i.amount > 0 ? i.amount : 0), 0))
const paths = computed(() => donutPaths(props.items.map(i => i.amount)))
const current = computed(() => props.items.find(i => i.key === active.value && i.amount > 0))
const rows = computed(() => props.items.map((item, i) => ({
  item,
  path: paths.value[i] ?? null,
  heading: item.group && item.group !== props.items[i - 1]?.group ? item.group : null
})).filter(r => r.item.amount !== 0))
/** Parts with nothing reported share one legend line. */
const zeros = computed(() => props.items.filter(i => i.amount === 0).map(i => i.label))
</script>

<template>
  <div
    class="donut grid items-center gap-5"
    :class="large ? 'donut-lg' : ''"
    @pointerleave="active = null"
  >
    <svg
      viewBox="-100 -100 200 200"
      role="group"
      :aria-label="label"
      class="mx-auto w-full max-w-60 overflow-visible"
    >
      <template
        v-for="r in rows"
        :key="r.item.key"
      >
        <path
          v-if="r.path"
          :d="r.path"
          :style="{ fill: r.item.color }"
          class="slice"
          :class="{ dim: active && active !== r.item.key }"
          tabindex="0"
          :aria-label="`${r.item.label}: ${formatUsd(r.item.amount)}, ${formatShare(r.item.amount, total)}`"
          @pointerenter="active = r.item.key"
          @focus="active = r.item.key"
          @blur="active = null"
        />
      </template>
      <text
        text-anchor="middle"
        y="4"
        class="fill-current font-heading text-[22px]"
      >{{ current ? formatShare(current.amount, total) : centerTop }}</text>
      <text
        text-anchor="middle"
        y="22"
        class="fill-(--pt-ink-3) text-[10px]"
      >{{ current ? (current.short ?? current.label).slice(0, 28) : centerSub }}</text>
    </svg>
    <ul class="grid gap-0.5 text-sm">
      <template
        v-for="r in rows"
        :key="r.item.key"
      >
        <li
          v-if="r.heading"
          class="px-1.5 pt-2 text-xs font-semibold tracking-[0.05em] text-muted uppercase"
          aria-hidden="true"
        >
          {{ r.heading }}
        </li>
        <li
          class="legend-row grid grid-cols-[12px_minmax(0,1fr)_auto] items-baseline gap-2 rounded-sm px-1.5 py-1"
          :class="{ on: active === r.item.key }"
          @pointerenter="active = r.item.key"
        >
          <i
            class="size-3 translate-y-px rounded-[3px]"
            :style="{ background: r.item.color }"
          />
          <span class="min-w-0">
            <slot
              name="label"
              :item="r.item"
            >{{ r.item.label }}</slot>
            <small
              v-if="r.item.note"
              class="block text-xs text-muted"
            >{{ r.item.note }}</small>
          </span>
          <span class="text-right whitespace-nowrap">
            <b class="font-semibold">{{ r.item.amount > 0 ? formatShare(r.item.amount, total) : '—' }}</b>
            <small class="ml-1.5 text-xs text-muted">{{ compactUsd(r.item.amount) }}</small>
          </span>
        </li>
      </template>
      <li
        v-if="zeros.length"
        class="grid grid-cols-[12px_minmax(0,1fr)] items-baseline gap-2 px-1.5 py-1 text-muted"
      >
        <i class="size-3 translate-y-px rounded-[3px] border border-dashed border-(--pt-ink-3)" />
        <span>Nothing reported: {{ zeros.join(', ') }}</span>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.donut { grid-template-columns: minmax(140px, 200px) minmax(0, 1fr); }
.donut-lg { grid-template-columns: minmax(170px, 260px) minmax(0, 1fr); align-items: start; }
.donut-lg svg { position: sticky; top: 96px; }
@container (max-width: 460px) {
  .donut, .donut-lg { grid-template-columns: minmax(0, 1fr); }
  .donut svg { max-width: 200px; }
  .donut-lg svg { position: static; }
}
.slice {
  stroke: var(--pt-surface);
  stroke-width: 2.5;
  stroke-linejoin: round;
  cursor: pointer;
  transition: opacity var(--pt-duration-fade);
}
.slice.dim { opacity: 0.35; }
.slice:focus-visible { outline: none; stroke: var(--pt-ink); }
.legend-row { transition: background-color var(--pt-duration-fade); }
.legend-row:hover, .legend-row.on { background: var(--pt-surface-2); }
</style>
