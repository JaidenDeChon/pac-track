<script setup lang="ts">
/*
 * Lobbying by quarter: one chart for the organization's own expenses and one for firms' income from
 * it, side by side. The two overlap (own expenses can include payments to firms) and differ in size,
 * so each has its own scale and they are never stacked. A bar opens that quarter.
 */
import type { LobbyOrgProfile } from '#shared/types/lobbying'
import type { Column } from '../record/DataTable.vue'
import { axisSteps } from '~/utils/donor'
import { formatDate, formatUsd } from '~/utils/format'
import { NO_AMOUNT, quarterBars, type QuarterBar } from '~/utils/lobbying'
import { compactUsd } from '~/utils/money'

const props = defineProps<{ profile: LobbyOrgProfile }>()
const emit = defineEmits<{ quarter: [string] }>()

const CHARTS = [
  { kind: 'own' as const, label: 'Own expenses', color: 'var(--pt-chart-1)', note: 'Total lobbying expenses on the organization\'s own quarterly report, for its staff and other costs. It can include payments to firms.' },
  { kind: 'firms_paid' as const, label: 'Paid to firms', color: 'var(--pt-chart-3)', note: 'Income each lobbying firm reported from this organization, added across firms. A quarter leaves out firms that gave no amount.' }
]
const charts = computed(() => CHARTS.map((c) => {
  const bars = quarterBars(props.profile.quarters, c.kind)
  const steps = axisSteps(Math.max(0, ...bars.map(b => b.value ?? 0)))
  return { ...c, bars, steps, top: steps.at(-1) ?? 1 }
}).filter(c => c.bars.some(b => b.value !== null)))

const TABLE: Column<QuarterBar>[] = [
  { key: 'label', label: 'Quarter', sort: r => r.key, text: r => r.label },
  { key: 'value', label: 'Amount', numeric: true, sort: r => r.value ?? -1, text: r => r.value === null ? (r.reports ? NO_AMOUNT : '—') : formatUsd(r.value) },
  { key: 'reports', label: 'Reports', numeric: true },
  { key: 'as_of', label: 'Newest posted', wide: true, nowrap: true, text: r => r.as_of ? formatDate(r.as_of) : '' },
  { key: 'filing', label: 'Newest filing', wide: true }
]
</script>

<template>
  <section
    v-if="profile.quarters.length > 1 && charts.length"
    class="mt-10"
    aria-labelledby="h-quarters"
  >
    <h2
      id="h-quarters"
      class="sec-title"
    >
      By quarter
      <StampInfo
        label="About lobbying by quarter"
        note="Reports are filed each quarter. The two charts have different scales. An organization's own expenses can already include what it paid firms, so the two are never added."
        :stamps="[{ asOf: profile.as_of, source: 'LDA quarterly reports' }]"
      />
    </h2>
    <div class="mt-4 grid grid-cols-[repeat(auto-fit,minmax(min(100%,340px),1fr))] gap-4">
      <div
        v-for="c in charts"
        :key="c.kind"
        class="card"
      >
        <div class="flex flex-wrap items-start justify-between gap-2">
          <h3 class="card-title mb-1">
            {{ c.label }}
            <StampInfo
              :label="`About ${c.label}`"
              :note="c.note"
            />
          </h3>
          <RecordTableDialog
            :title="`${c.label} by quarter`"
            :description="c.note"
          >
            <RecordDataTable
              :columns="TABLE"
              :rows="c.bars"
              :caption="`${c.label} by quarter`"
              initial-sort="label"
              initial-dir="desc"
              :row-key="r => r.key"
            >
              <template #cell-filing="{ row }">
                <span class="font-mono text-xs break-all">{{ row.filing ?? '' }}</span>
              </template>
            </RecordDataTable>
          </RecordTableDialog>
        </div>
        <div class="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
          <div
            class="relative h-44 w-11 text-right text-[11px] text-muted"
            aria-hidden="true"
          >
            <span
              v-for="s in c.steps"
              :key="s"
              class="absolute right-0 translate-y-1/2"
              :style="{ bottom: `${(s / c.top) * 100}%` }"
            >{{ compactUsd(s) }}</span>
          </div>
          <div class="relative h-44 border-b border-(--pt-ink-3)">
            <span
              v-for="s in c.steps"
              :key="s"
              class="absolute inset-x-0 border-t border-default"
              :style="{ bottom: `${(s / c.top) * 100}%` }"
              aria-hidden="true"
            />
            <div
              class="absolute inset-0 grid items-end gap-1.5"
              :style="{ gridTemplateColumns: `repeat(${c.bars.length}, minmax(0, 1fr))` }"
            >
              <button
                v-for="b in c.bars"
                :key="b.key"
                type="button"
                class="group grid h-full cursor-pointer items-end"
                :aria-label="`${b.label}: ${b.value === null ? NO_AMOUNT : formatUsd(b.value)}. Show this quarter`"
                :aria-pressed="b.key === profile.period.key"
                :title="`${b.label}: ${b.value === null ? NO_AMOUNT : formatUsd(b.value)}`"
                @click="emit('quarter', b.key)"
              >
                <span
                  class="block rounded-t-[3px] transition-opacity group-hover:opacity-100"
                  :class="b.key === profile.period.key ? 'opacity-100' : 'opacity-50'"
                  :style="{ height: `${((b.value ?? 0) / c.top) * 100}%`, background: c.color }"
                />
              </button>
            </div>
          </div>
          <span />
          <div
            class="mt-1.5 grid gap-1.5 text-center text-[11px] text-muted"
            :style="{ gridTemplateColumns: `repeat(${c.bars.length}, minmax(0, 1fr))` }"
            aria-hidden="true"
          >
            <span
              v-for="(b, i) in c.bars"
              :key="b.key"
              :class="{ 'font-semibold text-default': b.key === profile.period.key }"
            >{{ b.label.slice(0, 2) }}<br>{{ i === 0 || b.label.startsWith('Q1') ? b.label.slice(3) : '' }}</span>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
