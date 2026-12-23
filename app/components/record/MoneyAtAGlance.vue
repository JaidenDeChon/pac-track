<script setup lang="ts">
/*
 * Money at a glance: one donut per kind of money, never one donut across kinds.
 *  - the campaign's own reported receipts, by line (FEC candidate summary)
 *  - individual money: named donors ($1,000 or more) and the rest, direct and via conduits shown one at a time
 *  - outside spending by spender, supporting and opposing shown one at a time
 */
import type { JurisdictionMoney, OfficialRecord } from '#shared/types/official'
import type { DonutItem } from './MoneyDonut.vue'
import type { Column } from './DataTable.vue'
import { formatDate, formatUsd } from '~/utils/format'
import { campaignReport, compactUsd, formatShare, sumUsd } from '~/utils/money'
import { filingSource, titleCaseName } from '~/utils/record'

const props = defineProps<{
  record: OfficialRecord
  money: JurisdictionMoney
}>()

const CAT = ['var(--pt-chart-1)', 'var(--pt-chart-2)', 'var(--pt-chart-3)', 'var(--pt-chart-4)', 'var(--pt-chart-5)', 'var(--pt-seq-4)', 'var(--pt-ink-3)', 'var(--pt-seq-2)']

// Campaign report ----------------------------------------------------------
const report = computed(() => (props.money.jurisdiction === 'us' ? campaignReport(props.record.summaries) : null))
const reportItems = computed<DonutItem[]>(() => {
  let n = 0
  return (report.value?.parts ?? []).map(p => ({ key: p.key, label: p.label, amount: p.amount, color: p.amount ? CAT[n++ % CAT.length]! : 'transparent' }))
})
const reportStamps = computed(() => report.value ? [{ asOf: report.value.asOf, source: `FEC file ${report.value.sources.join(', ')}` }] : [])
type ReportRow = { key: string, label: string, amount: number }
const reportColumns: Column<ReportRow>[] = [
  { key: 'label', label: 'Line' },
  { key: 'amount', label: 'Amount', numeric: true, text: r => formatUsd(r.amount) },
  { key: 'share', label: 'Share of receipts', numeric: true, sort: r => r.amount, text: r => formatShare(r.amount, report.value?.receipts ?? 0) }
]

// Individuals ---------------------------------------------------------------
const indKind = ref<'direct' | 'earmarked'>('direct')
const indItems = computed<DonutItem[]>(() => {
  const named = indKind.value === 'direct' ? props.money.individual_stats.direct : props.money.individual_stats.earmarked
  const rest = indKind.value === 'direct' ? props.money.employer_stats.direct : props.money.employer_stats.earmarked
  const donors = indKind.value === 'direct' ? props.money.individual_stats.direct_donors : props.money.individual_stats.earmarked_donors
  return [
    { key: 'named', label: 'Donors who gave $1,000 or more', short: '$1,000 or more', amount: named, color: 'var(--pt-seq-4)', note: `${donors.toLocaleString('en-US')} donors, named` },
    { key: 'rest', label: 'Donors who gave less, by employer', short: 'Under $1,000', amount: rest, color: 'var(--pt-seq-1)', note: 'Not named; grouped by employer' }
  ]
})
const indTotal = computed(() => indKind.value === 'direct' ? props.money.totals.direct_individual : props.money.totals.earmarked)
const indStamps = computed(() => indKind.value === 'direct'
  ? [{ asOf: props.money.totals.direct_as_of, source: filingSource(props.money.jurisdiction, props.money.totals.direct_filing_id) }]
  : [{ asOf: props.money.totals.earmarked_as_of, source: filingSource(props.money.jurisdiction, props.money.totals.earmarked_filing_id) }])
const hasConduits = computed(() => props.money.totals.earmarked !== 0)
type IndRow = { key: string, label: string, amount: number }
const indColumns = computed<Column<IndRow>[]>(() => [
  { key: 'label', label: 'Group' },
  { key: 'amount', label: indKind.value === 'direct' ? 'Direct' : 'Via conduits', numeric: true, text: r => formatUsd(r.amount) },
  { key: 'share', label: 'Share', numeric: true, sort: r => r.amount, text: r => formatShare(r.amount, sumUsd(indItems.value.map(i => i.amount))) }
])

// Outside spending ----------------------------------------------------------
const stance = ref<'supports' | 'opposes'>(props.money.totals.outside_support >= props.money.totals.outside_oppose ? 'supports' : 'opposes')
const outsideTotal = computed(() => stance.value === 'supports' ? props.money.totals.outside_support : props.money.totals.outside_oppose)
const outsideItems = computed<DonutItem[]>(() => {
  const list = props.money.spenders.filter(s => s[stance.value] > 0).sort((a, b) => b[stance.value] - a[stance.value])
  const top = list.slice(0, 6)
  const others = sumUsd([outsideTotal.value, ...top.map(s => -s[stance.value])])
  const count = stance.value === 'supports' ? props.money.spender_stats.supporting : props.money.spender_stats.opposing
  const items: DonutItem[] = top.map((s, i) => ({ key: s.slug, label: titleCaseName(s.name), amount: s[stance.value], color: CAT[i]! }))
  if (others >= 1) items.push({ key: 'others', label: `${count - top.length} other spenders`, short: 'Other spenders', amount: others, color: 'var(--pt-ink-3)' })
  return items
})
const hasOutside = computed(() => props.money.totals.outside_support !== 0 || props.money.totals.outside_oppose !== 0)
type SpenderRow = JurisdictionMoney['spenders'][number]
const spenderColumns: Column<SpenderRow>[] = [
  { key: 'name', label: 'Spender', text: r => titleCaseName(r.name) },
  { key: 'supports', label: 'Supporting', numeric: true, text: r => r.supports ? formatUsd(r.supports) : '' },
  { key: 'opposes', label: 'Opposing', numeric: true, text: r => r.opposes ? formatUsd(r.opposes) : '' },
  { key: 'filing_id', label: 'Latest filing', wide: true, text: r => `${r.filing_id} · ${formatDate(r.as_of)}` }
]
</script>

<template>
  <section
    class="mt-10"
    aria-labelledby="h-glance"
  >
    <h2
      id="h-glance"
      class="sec-title"
    >
      Money at a glance
    </h2>
    <div class="glance mt-4 grid gap-4">
      <div
        v-if="report"
        class="card"
      >
        <div class="flex flex-wrap items-start justify-between gap-2">
          <h3 class="card-title mb-1">
            The campaign's reported receipts
            <StampInfo
              label="About the campaign's reported receipts"
              note="Totals from the campaign's own reports to the FEC, by report line. These are the campaign's figures, shown beside the itemized figures above and never added to them."
              :stamps="reportStamps"
            />
          </h3>
          <RecordTableDialog
            title="The campaign's reported receipts"
            :description="report.coverageEnd ? `Through ${formatDate(report.coverageEnd)}, FEC candidate ${report.candidateIds.join(', ')}` : undefined"
          >
            <RecordDataTable
              :columns="reportColumns"
              :rows="report.parts"
              caption="Receipts by report line"
              initial-sort="amount"
              :row-key="r => r.key"
              :footer="{ label: 'Total receipts', amount: formatUsd(report.receipts), share: '100.0%' }"
            />
          </RecordTableDialog>
        </div>
        <dl class="mb-4 flex flex-wrap gap-x-5 gap-y-1 text-sm">
          <div>
            <dt class="inline text-muted">
              Raised
            </dt><dd class="inline font-semibold">
              {{ compactUsd(report.receipts) }}
            </dd>
          </div>
          <div>
            <dt class="inline text-muted">
              Spent
            </dt><dd class="inline font-semibold">
              {{ compactUsd(report.disbursements) }}
            </dd>
          </div>
          <div>
            <dt class="inline text-muted">
              Cash on hand
            </dt><dd class="inline font-semibold">
              {{ compactUsd(report.cashEnd) }}
            </dd>
          </div>
          <div v-if="report.debts">
            <dt class="inline text-muted">
              Debts
            </dt><dd class="inline font-semibold">
              {{ compactUsd(report.debts) }}
            </dd>
          </div>
        </dl>
        <RecordMoneyDonut
          :items="reportItems"
          :center-top="compactUsd(report.receipts)"
          center-sub="reported receipts"
          label="Donut chart of the campaign's reported receipts by line"
        />
      </div>

      <div class="card">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <h3 class="card-title mb-1">
            Individuals: named donors and the rest
            <StampInfo
              label="About named donors"
              note="Itemized individual money split by donor: those who gave this candidate $1,000 or more in a cycle are named; everyone else is counted by employer only."
              :stamps="indStamps"
            />
          </h3>
          <RecordTableDialog title="Individuals: named donors and the rest">
            <RecordDataTable
              :columns="indColumns"
              :rows="indItems"
              caption="Individual money by donor group"
              initial-sort="amount"
              :row-key="r => r.key"
              :footer="{ label: 'Total', amount: formatUsd(sumUsd(indItems.map(i => i.amount))), share: '100.0%' }"
            />
          </RecordTableDialog>
        </div>
        <UFieldGroup
          v-if="hasConduits"
          size="sm"
          class="mb-4"
          role="group"
          aria-label="Kind of individual money"
        >
          <UButton
            label="Direct"
            :color="indKind === 'direct' ? 'primary' : 'neutral'"
            :variant="indKind === 'direct' ? 'solid' : 'outline'"
            :aria-pressed="indKind === 'direct'"
            @click="indKind = 'direct'"
          />
          <UButton
            label="Via conduits"
            :color="indKind === 'earmarked' ? 'primary' : 'neutral'"
            :variant="indKind === 'earmarked' ? 'solid' : 'outline'"
            :aria-pressed="indKind === 'earmarked'"
            @click="indKind = 'earmarked'"
          />
        </UFieldGroup>
        <RecordMoneyDonut
          :items="indItems"
          :center-top="compactUsd(indTotal)"
          :center-sub="indKind === 'direct' ? 'from individuals' : 'via conduits'"
          label="Donut chart of individual money by donor group"
        />
      </div>

      <div
        v-if="hasOutside"
        class="card"
      >
        <div class="flex flex-wrap items-start justify-between gap-2">
          <h3 class="card-title mb-1">
            Outside spending, by spender
            <StampInfo
              label="About outside spending"
              note="Independent expenditures by groups not coordinating with the campaign. Spending for and against the candidate are separate amounts."
              :stamps="[{ asOf: money.totals.outside_as_of, source: filingSource(money.jurisdiction, money.totals.outside_filing_id) }]"
            />
          </h3>
          <RecordTableDialog
            title="Outside spending, by spender"
            :description="`${money.spender_stats.supporting} spenders supporting, ${money.spender_stats.opposing} opposing. Largest ${money.spenders.length} shown.`"
          >
            <RecordDataTable
              :columns="spenderColumns"
              :rows="money.spenders"
              caption="Outside spending by spender"
              :initial-sort="stance"
              :row-key="r => r.slug"
              :footer="{ name: 'All spenders', supports: formatUsd(money.totals.outside_support), opposes: formatUsd(money.totals.outside_oppose) }"
            />
          </RecordTableDialog>
        </div>
        <UFieldGroup
          size="sm"
          class="mb-4"
          role="group"
          aria-label="Stance"
        >
          <UButton
            label="Supporting"
            :color="stance === 'supports' ? 'primary' : 'neutral'"
            :variant="stance === 'supports' ? 'solid' : 'outline'"
            :aria-pressed="stance === 'supports'"
            :disabled="!money.totals.outside_support"
            @click="stance = 'supports'"
          />
          <UButton
            label="Opposing"
            :color="stance === 'opposes' ? 'primary' : 'neutral'"
            :variant="stance === 'opposes' ? 'solid' : 'outline'"
            :aria-pressed="stance === 'opposes'"
            :disabled="!money.totals.outside_oppose"
            @click="stance = 'opposes'"
          />
        </UFieldGroup>
        <RecordMoneyDonut
          :items="outsideItems"
          :center-top="compactUsd(outsideTotal)"
          :center-sub="stance === 'supports' ? 'spent supporting' : 'spent opposing'"
          label="Donut chart of outside spending by spender"
        />
      </div>
    </div>
  </section>
</template>

<style scoped>
.glance { grid-template-columns: repeat(auto-fit, minmax(min(100%, 380px), 1fr)); }
</style>
