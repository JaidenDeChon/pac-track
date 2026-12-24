<script setup lang="ts">
/*
 * Money by state: one measure at a time (PACs by where they are registered, individuals' direct
 * gifts by the donor's state, individuals' gifts via conduits), never added together.
 */
import type { JurisdictionMoney } from '#shared/types/official'
import type { Column } from './DataTable.vue'
import { formatUsd } from '~/utils/format'
import { directPacs, formatShare, sumUsd, totalsBy } from '~/utils/money'
import { filingSource } from '~/utils/record'
import { stateName } from '~/utils/states'

const props = defineProps<{
  money: JurisdictionMoney
  home: string | null
}>()

type Measure = 'pac' | 'direct' | 'earmarked'
const measure = ref<Measure>('pac')

const values = computed<Record<string, number>>(() => {
  if (measure.value === 'pac') return totalsBy(directPacs(props.money.pacs).filter(p => p.direct > 0), p => p.state ?? '', p => p.direct)
  const k = measure.value
  return Object.fromEntries(props.money.states.filter(s => s[k] !== 0).map(s => [s.state, s[k]]))
})
const total = computed(() => sumUsd(Object.values(values.value).filter(v => v > 0)))

const measures = computed(() => [
  { key: 'pac' as const, label: 'PACs, by registered state', show: true },
  { key: 'direct' as const, label: 'Individuals, by donor\'s state', show: props.money.states.some(s => s.direct !== 0) },
  { key: 'earmarked' as const, label: 'Via conduits, by donor\'s state', show: props.money.states.some(s => s.earmarked !== 0) }
].filter(m => m.show))

const notes: Record<Measure, string> = {
  pac: 'A committee\'s registered state is usually its headquarters or treasurer\'s address, not where its members live.',
  direct: 'Itemized individual contributions, by the state on each receipt. Donors who gave $200 or less in a cycle are usually not itemized.',
  earmarked: 'Individual contributions passed through a conduit, by the state on each receipt.'
}
const label = computed(() => measures.value.find(m => m.key === measure.value)?.label ?? '')
const stamps = computed(() => {
  const t = props.money.totals
  return measure.value === 'earmarked'
    ? [{ asOf: t.earmarked_as_of, source: filingSource(props.money.jurisdiction, t.earmarked_filing_id) }]
    : [{ asOf: t.direct_as_of, source: filingSource(props.money.jurisdiction, t.direct_filing_id) }]
})

type Row = { code: string, name: string, amount: number }
const rows = computed<Row[]>(() => Object.entries(values.value).map(([code, amount]) => ({
  code,
  name: `${stateName(code)}${code === props.home ? ' (home state)' : ''}`,
  amount
})))
const columns = computed<Column<Row>[]>(() => [
  { key: 'name', label: 'State or place' },
  { key: 'amount', label: 'Amount', numeric: true, text: r => formatUsd(r.amount) },
  { key: 'share', label: 'Share', numeric: true, sort: r => r.amount, text: r => formatShare(r.amount, total.value) }
])
</script>

<template>
  <section
    class="mt-10"
    aria-labelledby="h-map"
  >
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2
        id="h-map"
        class="sec-title"
      >
        Money by state
        <StampInfo
          label="About money by state"
          :note="notes[measure]"
          :stamps="stamps"
        />
      </h2>
      <UFieldGroup
        v-if="measures.length > 1"
        size="sm"
        role="group"
        aria-label="Map measure"
        class="flex-wrap"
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
      <RecordUsMoneyMap
        :values="values"
        :total="total"
        :home="home"
        :label="`Map of the United States shaded by amount: ${label}`"
      />
      <div class="mt-3">
        <RecordTableDialog
          :title="label"
          :description="notes[measure]"
        >
          <RecordDataTable
            :columns="columns"
            :rows="rows"
            :caption="label"
            initial-sort="amount"
            :row-key="r => r.code || 'none'"
            :footer="{ name: `Total, ${rows.length} places`, amount: formatUsd(total), share: '100.0%' }"
          />
        </RecordTableDialog>
      </div>
    </div>
  </section>
</template>
