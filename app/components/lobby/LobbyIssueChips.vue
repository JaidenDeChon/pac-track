<script setup lang="ts">
/* The first few issue areas of a row as chips, and how many more there are. */
import { issueAreaLabel, issueAreaName } from '~/utils/lobbying'

const props = defineProps<{
  named: string[]
  others: string[]
  /** The stored list is cut short. */
  more?: boolean
}>()
const rest = computed(() => props.others.map(issueAreaLabel).join(', '))
</script>

<template>
  <div class="flex flex-wrap justify-end gap-1">
    <span
      v-for="c in named"
      :key="c"
      class="rounded-full bg-elevated px-2 py-0.5 text-[11px] font-medium"
      :title="issueAreaName(c)"
    >{{ issueAreaLabel(c) }}</span>
    <span
      v-if="others.length"
      class="px-1 py-0.5 text-[11px] text-muted"
      :title="rest"
    >+{{ others.length }}{{ more ? ' or more' : '' }}</span>
    <span
      v-if="!named.length"
      class="text-muted"
    ><span aria-hidden="true">—</span><span class="sr-only">None listed</span></span>
  </div>
</template>
