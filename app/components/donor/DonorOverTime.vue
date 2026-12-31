<script setup lang="ts">
/*
 * Giving over time (DESIGN.md, Donor page): bars of one kind of money at a time, monthly for a
 * cycle and quarterly for career. Gifts to candidates, spending supporting and spending opposing
 * are separate measures, never stacked or added. Pointing at a bar shows its amount.
 */
import type { DonorProfile } from '#shared/types/donor'
import type { Column } from '../record/DataTable.vue'
import { axisSteps, giftSeries, spendSeries, type SeriesBar } from '~/utils/donor'
import { compactUsd, signedUsd, sumUsd } from '~/utils/money'
import { filingSource } from '~/utils/record'

const props = defineProps<{
  profile: DonorProfile
}>()

type Measure = 'gifts' | 'supports' | 'opposes'
const t = computed(() => props.profile.totals)
const measures = computed(() => [
  { key: 'gifts' as const, label: 'To candidates', show: props.profile.gift_months.length > 0 },
  { key: 'supports' as const, label: 'Spent supporting', show: t.value.supports !== 0 },
  { key: 'opposes' as const, label: 'Spent opposing', show: t.value.opposes !== 0 }
].filter(m => m.show))
const measure = ref<Measure>('gifts')
watch(measures, (list) => {
  if (!list.some(m => m.key === measure.value) && list[0]) measure.value = list[0].key
}, { immediate: true })

const bars = computed<SeriesBar[]>(() => measure.value === 'gifts'
  ? giftSeries(props.profile.gift_months, props.profile.cycle)
  : spendSeries(props.profile.spend_months, measure.value, props.profile.cycle))
const max = computed(() => Math.max(0, ...bars.value.map(b => b.value)))
const steps = computed(() => axisSteps(max.value))
const top = computed(() => steps.value.at(-1) ?? 1)
const total = computed(() => sumUsd(bars.value.map(b => b.value)))

const W = 720
const H = 220
const PAD_L = 52
const PAD_B = 26
const plotW = W - PAD_L - 6
const plotH = H - PAD_B - 8
const slot = computed(() => plotW / Math.max(1, bars.value.length))
const y = (v: number) => 8 + plotH - (Math.max(0, v) / top.value) * plotH

const hovered = ref<string | null>(null)
const current = computed(() => bars.value.find(b => b.key === hovered.value) ?? null)
const label = computed(() => measures.value.find(m => m.key === measure.value)?.label ?? '')
const unit = computed(() => props.profile.cycle === null ? 'quarter' : 'month')

const stamps = computed(() => measure.value === 'gifts'
  ? [{ asOf: t.value.direct_as_of, source: filingSource(props.profile.committee.jurisdiction, t.value.direct_filing_id) }]
  : [{ asOf: t.value.outside_as_of, source: filingSource(props.profile.committee.jurisdiction, t.value.outside_filing_id) }])
const notes: Record<Measure, string> = {
  gifts: 'Direct contributions to candidates by the date on each receipt, net of refunds. A month with more refunds than gifts shows below zero in the table and as an empty bar.',
  supports: 'Independent expenditures supporting candidates, by the date each was first made public (else the date spent).',
  opposes: 'Independent expenditures opposing candidates, by the date each was first made public (else the date spent).'
}

const columns = computed<Column<SeriesBar>[]>(() => [
  { key: 'label', label: unit.value === 'month' ? 'Month' : 'Quarter', sort: r => r.key },
  { key: 'value', label: label.value, numeric: true, text: r => signedUsd(r.value) },
  { key: 'count', label: 'Entries', numeric: true, text: r => r.count.toLocaleString('en-US') },
  { key: 'filing', label: 'Latest filing', wide: true, text: r => r.filing ?? '' }
])
</script>

<!-- Classes from this file's scoped <style>, which the Tailwind class check cannot see. -->
<!-- eslint-disable better-tailwindcss/no-unknown-classes -->
<template>
  <section
    v-if="measures.length"
    class="mt-10"
    aria-labelledby="h-time"
  >
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2
        id="h-time"
        class="sec-title"
      >
        Giving over time
        <StampInfo
          label="About giving over time"
          :note="notes[measure]"
          :stamps="stamps"
        />
      </h2>
      <UFieldGroup
        v-if="measures.length > 1"
        size="sm"
        role="group"
        aria-label="Measure"
      >
        <UButton
          v-for="m in measures"
          :key="m.key"
          :label="m.label"
          :color="measure === m.key ? 'primary' : 'neutral'"
          :variant="measure === m.key ? 'solid' : 'outline'"
          :aria-pressed="measure === m.key"
          @click="measure = m.key"
        />
      </UFieldGroup>
    </div>
    <div class="card mt-4">
      <div class="mb-2 flex flex-wrap items-baseline justify-between gap-2 text-sm">
        <p
          class="min-h-5 text-toned"
          aria-live="polite"
        >
          <template v-if="current">
            <b class="font-semibold text-default">{{ current.label }}:</b> {{ signedUsd(current.value) }}, {{ current.count.toLocaleString('en-US') }} {{ current.count === 1 ? 'entry' : 'entries' }}
          </template>
          <template v-else>
            <b class="font-semibold text-default">{{ compactUsd(total) }}</b> {{ label.toLowerCase() }}, by {{ unit }}
          </template>
        </p>
        <RecordTableDialog
          :title="`Giving over time: ${label}`"
          :description="notes[measure]"
        >
          <RecordDataTable
            :columns="columns"
            :rows="bars"
            :caption="`${label} by ${unit}`"
            initial-sort="label"
            initial-dir="asc"
            :row-key="r => r.key"
            :footer="{ label: 'Total', value: signedUsd(total), count: bars.reduce((s, b) => s + b.count, 0).toLocaleString('en-US') }"
          />
        </RecordTableDialog>
      </div>
      <svg
        :viewBox="`0 0 ${W} ${H}`"
        role="img"
        :aria-label="`Bar chart of ${label.toLowerCase()} by ${unit}`"
        class="block h-auto w-full"
        @pointerleave="hovered = null"
      >
        <g
          v-for="s in steps"
          :key="s"
        >
          <line
            :x1="PAD_L"
            :x2="W - 6"
            :y1="y(s)"
            :y2="y(s)"
            class="stroke-(--pt-rule)"
          />
          <text
            :x="PAD_L - 8"
            :y="y(s) + 4"
            text-anchor="end"
            class="fill-(--pt-ink-3) text-[11px] tabular-nums"
          >{{ compactUsd(s) }}</text>
        </g>
        <line
          :x1="PAD_L"
          :x2="W - 6"
          :y1="y(0)"
          :y2="y(0)"
          class="stroke-(--pt-ink-3)"
        />
        <g
          v-for="(b, i) in bars"
          :key="b.key"
        >
          <rect
            :x="PAD_L + i * slot"
            y="8"
            :width="slot"
            :height="plotH"
            class="fill-transparent"
            @pointerenter="hovered = b.key"
          />
          <rect
            v-if="b.value > 0"
            :x="PAD_L + i * slot + slot * 0.14"
            :y="y(b.value)"
            :width="slot * 0.72"
            :height="Math.max(1, y(0) - y(b.value))"
            rx="2"
            class="bar pointer-events-none"
            :class="{ dim: hovered && hovered !== b.key }"
          />
          <text
            v-if="b.tick"
            :x="PAD_L + i * slot + slot / 2"
            :y="H - 8"
            text-anchor="middle"
            class="fill-(--pt-ink-3) text-[11px]"
          >{{ b.tick }}</text>
        </g>
      </svg>
    </div>
  </section>
</template>

<style scoped>
.bar { fill: var(--pt-chart-1); transition: opacity var(--pt-duration-fade); }
.bar.dim { opacity: 0.4; }
@media (prefers-reduced-motion: reduce) {
  .bar { transition: none; }
}
</style>
