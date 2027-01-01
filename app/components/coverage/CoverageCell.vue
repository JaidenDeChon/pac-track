<script setup lang="ts">
/* One count in the coverage grid. A count of a known whole also gets a bar; an empty whole gets a dash. */
import type { CoverageCount } from '~/utils/coverageStates'
import { formatCount } from '~/utils/format'

const props = defineProps<{ count: CoverageCount }>()

const WHOLE_PERCENT = 100
const width = computed(() => props.count.of ? `${props.count.n / props.count.of * WHOLE_PERCENT}%` : '0%')
</script>

<template>
  <span
    v-if="count.of === 0"
    class="text-muted"
  ><span aria-hidden="true">—</span><span class="sr-only">None to load</span></span>
  <span
    v-else
    class="block"
  >
    {{ formatCount(count.n) }}<span
      v-if="count.of !== undefined"
      class="text-muted"
    > of {{ formatCount(count.of) }}</span>
    <span
      v-if="count.of !== undefined"
      class="mt-1.5 block h-1 overflow-hidden rounded-full bg-(--pt-seq-0)"
      aria-hidden="true"
    >
      <span
        class="block h-full rounded-full bg-(--pt-seq-3)"
        :style="{ width }"
      />
    </span>
  </span>
</template>
