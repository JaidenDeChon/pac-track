<script setup lang="ts">
/* Where a source stands: an icon with its word, so color is never the only signal. */
import { STATUS_INFO, type SourceStatus } from '~/utils/coverage'

const props = defineProps<{ status: SourceStatus }>()
const info = computed(() => STATUS_INFO[props.status])
</script>

<template>
  <span class="inline-flex items-center gap-1.5 whitespace-nowrap">
    <UIcon
      :name="info.icon"
      class="size-4 shrink-0"
      :class="info.tone"
      aria-hidden="true"
    />{{ info.label }}
  </span>
</template>
