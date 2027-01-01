<script setup lang="ts">
/*
 * Figures strip: each kind of money as its own amount, never added together (DESIGN.md).
 * The first row is the five from the design; the second row lists the other figures that are not zero.
 */
import type { MoneyTotals } from '#shared/types/official'
import { mainFigures, otherFigures, type MoneyFigure } from '~/utils/figures'
import { formatUsd } from '~/utils/format'
import { compactUsd } from '~/utils/money'
import { filingSource } from '~/utils/record'

const props = defineProps<{
  totals: MoneyTotals
  jurisdiction: string
}>()

const main = computed(() => mainFigures(props.totals))
const more = computed(() => otherFigures(props.totals).filter(f => f.amount !== 0))

const stamp = (f: MoneyFigure) => [{ asOf: f.asOf, source: filingSource(props.jurisdiction, f.filing) }]
</script>

<template>
  <div>
    <dl class="figs grid gap-px overflow-hidden rounded-md border border-default bg-(--pt-rule)">
      <div
        v-for="f in main"
        :key="f.key"
        class="min-w-0 bg-default px-4 pt-3 pb-3.5"
      >
        <dt class="flex items-center gap-1 text-xs text-muted">
          {{ f.label }}
          <StampInfo
            :label="`About ${f.label}`"
            :title="f.asOf ? `${f.label}: ${formatUsd(f.amount)}` : f.label"
            :note="f.asOf ? `${f.note} ${f.count.toLocaleString('en-US')} ${f.count === 1 ? 'entry' : 'entries'}.` : `${f.note} Not loaded for this period.`"
            :stamps="stamp(f)"
          />
        </dt>
        <dd class="mt-1 text-[22px] font-semibold tracking-[-0.01em] whitespace-nowrap">
          {{ f.asOf ? compactUsd(f.amount) : '—' }}
        </dd>
      </div>
    </dl>
    <dl
      v-if="more.length"
      class="mt-2 flex flex-wrap gap-x-6 gap-y-1 px-1 text-sm"
    >
      <div
        v-for="f in more"
        :key="f.key"
        class="flex items-center gap-1.5"
      >
        <dt class="text-muted">
          {{ f.label }}
        </dt>
        <dd class="font-semibold">
          {{ formatUsd(f.amount) }}
        </dd>
        <StampInfo
          :label="`About ${f.label}`"
          :note="f.note"
          :stamps="stamp(f)"
        />
      </div>
    </dl>
  </div>
</template>

<style scoped>
.figs { grid-template-columns: repeat(auto-fit, minmax(min(100%, 160px), 1fr)); }
</style>
