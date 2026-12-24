<script setup lang="ts">
/*
 * Where the money went: US map shaded by amount, by the state of each candidate's seat,
 * one measure at a time (gifts, spending supporting, spending opposing). The committee's
 * registered state is outlined.
 */
import type { DonorProfile, DonorRecipient } from '#shared/types/donor'
import type { Column } from '../record/DataTable.vue'
import { formatUsd } from '~/utils/format'
import { byState } from '~/utils/donor'
import { formatShare, sumUsd } from '~/utils/money'
import { filingSource } from '~/utils/record'
import { stateName } from '~/utils/states'

const props = defineProps<{
  profile: DonorProfile
}>()

type Measure = 'direct' | 'supports' | 'opposes'
const t = computed(() => props.profile.totals)
const measures = computed(() => [
  { key: 'direct' as const, label: 'To candidates', show: t.value.direct !== 0 },
  { key: 'supports' as const, label: 'Spent supporting', show: t.value.supports !== 0 },
  { key: 'opposes' as const, label: 'Spent opposing', show: t.value.opposes !== 0 }
].filter(m => m.show))
const measure = ref<Measure>('direct')
watch(measures, (list) => {
  if (!list.some(m => m.key === measure.value) && list[0]) measure.value = list[0].key
}, { immediate: true })

const pick = (r: DonorRecipient) => r[measure.value]
const values = computed(() => byState(props.profile.recipients, pick))
const total = computed(() => sumUsd(Object.values(values.value)))
const label = computed(() => `${measures.value.find(m => m.key === measure.value)?.label ?? ''}, by the candidate's state`)
const home = computed(() => props.profile.committee.state)
const stamps = computed(() => measure.value === 'direct'
  ? [{ asOf: t.value.direct_as_of, source: filingSource(props.profile.committee.jurisdiction, t.value.direct_filing_id) }]
  : [{ asOf: t.value.outside_as_of, source: filingSource(props.profile.committee.jurisdiction, t.value.outside_filing_id) }])

type Row = { code: string, name: string, amount: number, people: number }
const rows = computed<Row[]>(() => Object.entries(values.value).map(([code, amount]) => ({
  code,
  name: `${stateName(code)}${code === home.value ? ' (registered here)' : ''}`,
  amount,
  people: props.profile.recipients.filter(r => r.state === code && pick(r) > 0).length
})))
const columns = computed<Column<Row>[]>(() => [
  { key: 'name', label: 'State' },
  { key: 'people', label: 'Candidates', numeric: true, text: r => r.people.toLocaleString('en-US') },
  { key: 'amount', label: 'Amount', numeric: true, text: r => formatUsd(r.amount) },
  { key: 'share', label: 'Share', numeric: true, sort: r => r.amount, text: r => formatShare(r.amount, total.value) }
])
</script>

<template>
  <section
    v-if="measures.length"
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
          note="By the state of the seat each candidate sought or held. The outlined state is where the committee is registered, usually its headquarters or treasurer's address."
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
        home-label="registered here"
        :label="`Map of the United States shaded by amount: ${label}`"
      />
      <div class="mt-3">
        <RecordTableDialog :title="label">
          <RecordDataTable
            :columns="columns"
            :rows="rows"
            :caption="label"
            initial-sort="amount"
            :row-key="r => r.code"
            :footer="{ name: `Total, ${rows.length} states`, amount: formatUsd(total), share: '100.0%' }"
          />
        </RecordTableDialog>
      </div>
    </div>
  </section>
</template>
