<script setup lang="ts">
/*
 * US map shaded by amount, one kind of money at a time. Small eastern states and D.C.
 * also get a box on the right. Pointing at a state shows its amount under the map;
 * the "View as table" dialog beside the map lists every state.
 */
import { formatUsd } from '~/utils/format'
import { compactUsd, formatShare, mapBin, mapThresholds } from '~/utils/money'
import { stateName } from '~/utils/states'

interface StateShape { id: string, name: string, d: string }

const props = defineProps<{
  /** Amount by lowercase state code. */
  values: Record<string, number>
  /** Total the shares are of. */
  total: number
  home?: string | null
  /** How the outlined state is named, e.g. "home state" or "registered here". */
  homeLabel?: string
  label: string
}>()

const { data: shapes } = useFetch<StateShape[]>('/maps/us-states.json', { server: false, lazy: true, key: 'us-states-map' })

const BOXES = ['vt', 'nh', 'ma', 'ri', 'ct', 'nj', 'de', 'md', 'dc']
const thresholds = computed(() => mapThresholds(Object.values(props.values)))
const bin = (code: string) => mapBin(props.values[code] ?? 0, thresholds.value)
const hovered = ref<string | null>(null)
const homeShape = computed(() => shapes.value?.find(s => s.id === props.home))

const scale = computed(() => {
  const t = thresholds.value
  if (!t.length) return []
  return [
    { bin: 1, label: `Under ${compactUsd(t[0]!)}` },
    ...t.map((v, i) => ({ bin: i + 2, label: t[i + 1] ? `${compactUsd(v)} to ${compactUsd(t[i + 1]!)}` : `${compactUsd(v)} or more` }))
  ]
})

const info = computed(() => {
  const code = hovered.value
  if (!code) return null
  const v = props.values[code] ?? 0
  const home = code === props.home ? ` (${props.homeLabel ?? 'home state'})` : ''
  return v ? `${stateName(code)}${home}: ${formatUsd(v)}, ${formatShare(v, props.total)}` : `${stateName(code)}${home}: none reported`
})
</script>

<template>
  <div>
    <svg
      viewBox="0 0 1045 610"
      role="img"
      :aria-label="label"
      class="block h-auto w-full"
      @pointerleave="hovered = null"
    >
      <template v-if="shapes">
        <path
          v-for="s in shapes"
          :key="s.id"
          :d="s.d"
          class="state"
          :class="`b${bin(s.id)}`"
          @pointerenter="hovered = s.id"
        ><title>{{ s.name }}</title></path>
        <path
          v-if="homeShape"
          :d="homeShape.d"
          class="home"
        />
        <g
          v-for="(code, i) in BOXES"
          :key="code"
        >
          <text
            x="982"
            :y="131 + i * 36"
            text-anchor="end"
            class="fill-(--pt-ink-3) text-[20px]"
          >{{ code.toUpperCase() }}</text>
          <rect
            x="988"
            :y="110 + i * 36"
            width="50"
            height="28"
            rx="4"
            class="state"
            :class="`b${bin(code)}`"
            @pointerenter="hovered = code"
          ><title>{{ stateName(code) }}</title></rect>
        </g>
      </template>
      <rect
        v-else
        width="975"
        height="610"
        rx="10"
        class="fill-(--pt-surface-2)"
      />
    </svg>
    <p
      class="mt-2 min-h-5 text-sm text-toned"
      aria-live="polite"
    >
      {{ info ?? '' }}
    </p>
    <ul class="mt-2 flex flex-wrap gap-x-3.5 gap-y-1.5 text-xs text-toned">
      <li class="flex items-center gap-1.5">
        <i class="b0 h-3 w-5 rounded-[3px] border border-default" />None
      </li>
      <li
        v-for="s in scale"
        :key="s.bin"
        class="flex items-center gap-1.5"
      >
        <i
          class="h-3 w-5 rounded-[3px]"
          :class="`b${s.bin}`"
        />{{ s.label }}
      </li>
      <li
        v-if="home"
        class="flex items-center gap-1.5"
      >
        <i class="h-3 w-5 rounded-[3px] border-2 border-(--pt-ink)" />{{ stateName(home) }} ({{ homeLabel ?? 'home state' }})
      </li>
    </ul>
  </div>
</template>

<style scoped>
.state {
  stroke: var(--pt-surface);
  stroke-width: 0.8;
  transition: opacity var(--pt-duration-fade);
}
.state:hover { stroke: var(--pt-ink); stroke-width: 1.6; }
.home { fill: none; stroke: var(--pt-ink); stroke-width: 2.2; pointer-events: none; }
.b0 { fill: var(--pt-seq-0); background: var(--pt-seq-0); }
.b1 { fill: var(--pt-seq-1); background: var(--pt-seq-1); }
.b2 { fill: var(--pt-seq-2); background: var(--pt-seq-2); }
.b3 { fill: var(--pt-seq-3); background: var(--pt-seq-3); }
.b4 { fill: var(--pt-seq-4); background: var(--pt-seq-4); }
.b5 { fill: var(--pt-seq-5); background: var(--pt-seq-5); }
</style>
