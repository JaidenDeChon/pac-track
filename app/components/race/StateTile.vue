<script setup lang="ts">
/*
 * Square tile with the outline of the race's state, in place of the portrait on a record page.
 * Shapes come from public/maps/us-states.json (us-atlas, ISC License).
 */
import { stateName } from '~/utils/states'

interface StateShape { id: string, name: string, d: string }

const props = defineProps<{
  state: string
  /** Short label under the shape, e.g. "AZ-06". */
  label: string
}>()

const { data: shapes } = useFetch<StateShape[]>('/maps/us-states.json', { server: false, lazy: true, key: 'us-states-map' })
const shape = computed(() => shapes.value?.find(s => s.id === props.state.toLowerCase()) ?? null)

/** Bounding box of an absolute M/L path, padded, as an SVG viewBox. */
const viewBox = computed(() => {
  const d = shape.value?.d
  if (!d) return null
  const nums = d.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? []
  const xs = nums.filter((_, i) => i % 2 === 0)
  const ys = nums.filter((_, i) => i % 2 === 1)
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const size = Math.max(x1 - x0, y1 - y0)
  const pad = size * 0.08
  return `${x0 - pad - (size - (x1 - x0)) / 2} ${y0 - pad - (size - (y1 - y0)) / 2} ${size + pad * 2} ${size + pad * 2}`
})
</script>

<template>
  <div
    class="relative grid aspect-square w-full place-items-center overflow-hidden rounded-md border-b-4 border-(--pt-ink) bg-elevated"
    role="img"
    :aria-label="`Outline of ${stateName(state)}`"
  >
    <svg
      v-if="shape && viewBox"
      :viewBox="viewBox"
      class="size-[72%]"
      aria-hidden="true"
    >
      <path
        :d="shape.d"
        class="fill-(--pt-ink-3) opacity-50"
      />
    </svg>
    <span class="absolute bottom-2 left-2.5 font-display text-[clamp(16px,2.2vw,22px)] leading-none">{{ label }}</span>
  </div>
</template>
