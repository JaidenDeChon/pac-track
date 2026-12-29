<script setup lang="ts">
/*
 * Where each campaign's money came from, by the campaign's own report lines: one small donut per
 * candidate, side by side. Each report line keeps the same color in every donut so they read across.
 * Each donut is one campaign's own receipts; candidates are never added together.
 */
import type { RaceCandidate } from '#shared/types/race'
import type { DonutItem } from '../record/MoneyDonut.vue'
import type { Column } from '../record/DataTable.vue'
import { formatDate, formatUsd } from '~/utils/format'
import { compactUsd, formatShare } from '~/utils/money'
import { partyInfo } from '~/utils/record'
import { candidateReport } from '~/utils/race'

const props = defineProps<{
  candidates: Pick<RaceCandidate, 'slug' | 'full_name' | 'party' | 'totals' | 'summaries'>[]
  /** The period the reports cover: a race year, or "career" on the compare page. */
  year: number | 'career'
  /** Stretch the cards across the page when there are only a few. */
  stretch?: boolean
}>()

/** One color per report line, the same in every donut. */
const LINE_COLORS: Record<string, string> = {
  individual_contributions: 'var(--pt-chart-1)',
  committee_contributions: 'var(--pt-chart-2)',
  party_contributions: 'var(--pt-chart-3)',
  candidate_contributions: 'var(--pt-chart-4)',
  candidate_loans: 'var(--pt-chart-5)',
  other_loans: 'var(--pt-seq-4)',
  transfers_from_authorized: 'var(--pt-ink-2)',
  other: 'color-mix(in oklab, var(--pt-ink-3) 45%, transparent)'
}

const SHOW = 6
const showAll = ref(false)
const withReports = computed(() => props.candidates.map(c => ({ c, report: candidateReport(c) })).filter(x => x.report && x.report.receipts > 0))
const shown = computed(() => (showAll.value ? withReports.value : withReports.value.slice(0, SHOW)))

function items(report: NonNullable<ReturnType<typeof candidateReport>>): DonutItem[] {
  return report.parts.map(p => ({ key: p.key, label: p.label, amount: p.amount, color: LINE_COLORS[p.key] ?? 'var(--pt-ink-3)' }))
}

/** Legend shared by every donut: the lines any campaign reported. */
const legend = computed(() => {
  const keys = new Map<string, string>()
  for (const x of withReports.value) for (const p of x.report!.parts) if (p.amount > 0) keys.set(p.key, p.label)
  return [...keys.entries()].map(([key, label]) => ({ key, label, color: LINE_COLORS[key] ?? 'var(--pt-ink-3)' }))
})

interface Row { slug: string, name: string, receipts: number, parts: Record<string, number>, through: string | null }
const tableRows = computed<Row[]>(() => withReports.value.map(x => ({
  slug: x.c.slug,
  name: x.c.full_name,
  receipts: x.report!.receipts,
  parts: Object.fromEntries(x.report!.parts.map(p => [p.key, p.amount])),
  through: x.report!.coverageEnd
})))
const columns = computed<Column<Row>[]>(() => [
  { key: 'name', label: 'Candidate', nowrap: true },
  ...legend.value.map(l => ({
    key: l.key,
    label: l.label,
    numeric: true,
    text: (r: Row) => `${formatUsd(r.parts[l.key] ?? 0)} (${formatShare(r.parts[l.key] ?? 0, r.receipts)})`,
    sort: (r: Row) => r.parts[l.key] ?? 0
  })),
  { key: 'receipts', label: 'Total receipts', numeric: true, text: r => formatUsd(r.receipts) },
  { key: 'through', label: 'Through', wide: true, nowrap: true, text: r => (r.through ? formatDate(r.through) : '—') }
])
</script>

<template>
  <section
    v-if="withReports.length"
    class="mt-10"
    aria-labelledby="h-receipts"
  >
    <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
      <h2
        id="h-receipts"
        class="sec-title"
      >
        Where each campaign's money came from
        <StampInfo
          label="About where each campaign's money came from"
          note="Each campaign's own report totals to the FEC for the period shown, by report line. Each donut is one campaign; they are shown side by side, never combined."
          :stamps="withReports.map(x => ({ label: x.c.full_name, asOf: x.report!.asOf, source: `FEC file ${x.report!.sources.join(', ')}` }))"
        />
      </h2>
      <RecordTableDialog
        title="Where each campaign's money came from"
        :description="`Each campaign's own reported receipts for ${year}, by report line.`"
      >
        <RecordDataTable
          :columns="columns"
          :rows="tableRows"
          caption="Reported receipts by candidate and report line"
          initial-sort="receipts"
          :row-key="r => r.slug"
        />
      </RecordTableDialog>
    </div>

    <div
      class="grid gap-4 max-sm:-mx-4 max-sm:flex max-sm:snap-x max-sm:snap-mandatory max-sm:scroll-px-4 max-sm:overflow-x-auto max-sm:px-4 max-sm:pb-2 [&_.donut]:grid-cols-1 [&_svg]:max-w-44"
      :class="stretch ? 'grid-cols-[repeat(auto-fit,minmax(min(100%,300px),1fr))]' : 'grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))]'"
    >
      <div
        v-for="x in shown"
        :key="x.c.slug"
        class="card max-sm:w-[80%] max-sm:shrink-0 max-sm:snap-start"
        :class="partyInfo(x.c.party).cls"
      >
        <h3 class="card-title mb-2 min-w-0">
          <b
            class="inline-grid size-[18px] shrink-0 place-items-center rounded-full bg-(--party) text-[11px] text-(--pt-surface)"
            :title="partyInfo(x.c.party).name"
          >{{ partyInfo(x.c.party).letter }}</b>
          <span class="truncate">{{ x.c.full_name }}</span>
        </h3>
        <RecordMoneyDonut
          :items="items(x.report!)"
          :center-top="compactUsd(x.report!.receipts)"
          center-sub="reported receipts"
          :label="`Reported receipts of ${x.c.full_name} by report line`"
        />
      </div>
    </div>
    <UButton
      v-if="withReports.length > SHOW"
      variant="link"
      color="neutral"
      class="mt-3 px-0 underline"
      :label="showAll ? 'Show fewer' : `Show all ${withReports.length} campaigns`"
      @click="showAll = !showAll"
    />
  </section>
</template>
