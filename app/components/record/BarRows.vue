<script setup lang="ts">
/* Rows of label, bar and amount, with the share of the given whole. One kind of money per list. */
import type { RouteLocationRaw } from 'vue-router'
import { compactUsd, formatShare } from '~/utils/money'

const props = defineProps<{
  rows: { key: string, label: string, amount: number, note?: string, to?: RouteLocationRaw }[]
  whole: number
  /** Amount of a full-length bar. Defaults to the whole; the largest row keeps many small rows readable. */
  longest?: number
}>()

const full = computed(() => props.longest ?? props.whole)
</script>

<template>
  <ol class="grid gap-2">
    <li
      v-for="r in rows"
      :key="r.key"
      class="bar-row grid items-center gap-x-3 gap-y-1 text-sm"
    >
      <span class="min-w-0">
        <NuxtLink
          v-if="r.to"
          :to="r.to"
          class="block truncate underline"
        >{{ r.label }}</NuxtLink>
        <span
          v-else
          class="block truncate"
        >{{ r.label }}</span>
        <small
          v-if="r.note"
          class="block text-xs text-muted"
        >{{ r.note }}</small>
      </span>
      <span class="h-2.5 rounded-[3px] bg-elevated">
        <span
          class="block h-full rounded-[3px] bg-(--pt-chart-1)"
          :style="{ width: `${full > 0 ? Math.max(0, (r.amount / full) * 100) : 0}%` }"
        />
      </span>
      <span class="text-right whitespace-nowrap">
        <b class="font-semibold">{{ compactUsd(r.amount) }}</b>
        <small class="ml-1.5 text-xs text-muted">{{ formatShare(r.amount, whole) }}</small>
      </span>
    </li>
  </ol>
</template>

<style scoped>
.bar-row { grid-template-columns: minmax(0, 14em) minmax(0, 1fr) 8.5em; }
@media (max-width: 560px) {
  .bar-row { grid-template-columns: minmax(0, 1fr) auto; }
  .bar-row > :nth-child(2) { grid-column: 1 / -1; grid-row: 2; }
}
</style>
