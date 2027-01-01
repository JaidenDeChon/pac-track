<script setup lang="ts">
/*
 * Candidate rows with a bar and an amount, used by the issue page's money and outside spending
 * sections. One kind of money per list; bars are scaled to the largest row.
 */
import { compactUsd } from '~/utils/money'

export interface IssueBarRow {
  key: string
  name: string
  party: string | null
  sub: string
  amount: number
}

const props = defineProps<{
  rows: IssueBarRow[]
  /** CSS colour of the bars, a chart token such as var(--pt-chart-1). */
  color: string
  /** Wide label column, for rows whose second line names a committee too. */
  wide?: boolean
}>()

const longest = computed(() => Math.max(0, ...props.rows.map(r => r.amount)))
const width = (amount: number) => `${longest.value > 0 ? Math.max(0, (amount / longest.value) * 100) : 0}%`
</script>

<template>
  <ol class="grid gap-2">
    <li
      v-for="r in rows"
      :key="r.key"
      class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-sm"
      :class="wide ? 'sm:grid-cols-[minmax(0,18em)_minmax(0,1fr)_5em]' : 'sm:grid-cols-[minmax(0,15em)_minmax(0,1fr)_5em]'"
    >
      <span class="min-w-0">
        <span class="flex items-center gap-1.5">
          <span class="truncate font-medium">{{ r.name }}</span>
          <PartyChip :party="r.party" />
        </span>
        <small
          class="block text-xs text-muted"
          :class="{ truncate: wide }"
        >{{ r.sub }}</small>
      </span>
      <span class="col-span-full row-start-2 h-2.5 rounded-[3px] bg-elevated sm:col-span-1 sm:row-start-auto">
        <span
          class="block h-full rounded-[3px]"
          :style="{ width: width(r.amount), backgroundColor: color }"
        />
      </span>
      <b class="text-right font-semibold whitespace-nowrap">{{ compactUsd(r.amount) }}</b>
    </li>
  </ol>
</template>
