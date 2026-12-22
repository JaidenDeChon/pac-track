<script setup lang="ts">
/*
 * Funded by (DESIGN.md, Donor page): where the committee's own money came from. Individuals are named
 * only when they gave the committee $1,000 or more in the cycle, with name, occupation and employer as
 * filed, amounts and dates, and nothing else (no address); everyone else is grouped by reported
 * employer. Organizations are non-individual contributors; committees are transfers in. One group
 * at a time, each its own amount.
 * Draft: reads FUNDED_BY_FIXTURE until the ingest writes these rollups (docs/design-drafts/donors.md).
 */
import type { Column } from '../record/DataTable.vue'
import { FUNDED_BY_FIXTURE, type FundedByGroup, type FundedByRow } from '~/fixtures/donor-funded-by'
import { formatDate, formatUsd } from '~/utils/format'
import { employerLabel, formatShare } from '~/utils/money'
import { titleCaseName } from '~/utils/record'

const props = defineProps<{
  slug: string
  cycle: number | null
}>()

const data = computed(() => FUNDED_BY_FIXTURE[props.slug] ?? null)
type Tab = 'individuals' | 'employers' | 'organizations' | 'committees'
const TABS: { key: Tab, label: string, unit: string, note: string }[] = [
  { key: 'individuals', label: 'Individuals', unit: 'donors', note: 'Individuals who gave this committee $1,000 or more in the cycle, by name, with the occupation and employer on their latest contribution. Gifts from everyone else are under Employers.' },
  { key: 'employers', label: 'Employers', unit: 'employers', note: 'Itemized contributions from individuals who gave this committee less than $1,000 in the cycle, grouped by the employer each reported, which shows where donors work, not gifts from the companies. These donors are not named.' },
  { key: 'organizations', label: 'Organizations', unit: 'organizations', note: 'Contributions from corporations, unions and other organizations that are not FEC committees, by name.' },
  { key: 'committees', label: 'Committees', unit: 'committees', note: 'Transfers in from other FEC committees, including joint fundraising committees.' }
]
const tabs = computed(() => TABS.filter(t => (data.value?.[t.key].total ?? 0) > 0))
const tab = ref<Tab>('individuals')
watch(tabs, (list) => {
  if (!list.some(t => t.key === tab.value) && list[0]) tab.value = list[0].key
}, { immediate: true })
const group = computed<FundedByGroup | null>(() => data.value?.[tab.value] ?? null)
const meta = computed(() => TABS.find(t => t.key === tab.value)!)
const nameOf = (r: FundedByRow) => tab.value === 'employers' ? titleCaseName(employerLabel(r.name)) : titleCaseName(r.name)
const job = (r: FundedByRow) => [r.occupation, r.employer].filter(Boolean).map(s => titleCaseName(s!)).join(', ')
const contributions = (n: number) => `${n.toLocaleString('en-US')} ${n === 1 ? 'contribution' : 'contributions'}`
const bars = computed(() => (group.value?.rows ?? []).map(r => ({
  key: `${r.name}:${r.fec_id ?? ''}:${r.employer ?? ''}`,
  label: nameOf(r),
  amount: r.amount,
  note: tab.value === 'individuals' ? [job(r), contributions(r.count)].filter(Boolean).join(' · ') : contributions(r.count)
})))
const columns = computed<Column<FundedByRow>[]>(() => [
  { key: 'name', label: ({ individuals: 'Donor', employers: 'Employer', organizations: 'Organization', committees: 'Committee' } as const)[tab.value], text: nameOf },
  ...(tab.value === 'individuals' ? [{ key: 'employer', label: 'Occupation and employer', wide: true, text: job }] : []),
  { key: 'count', label: 'Contributions', numeric: true, text: r => r.count.toLocaleString('en-US') },
  { key: 'amount', label: 'Amount', numeric: true, text: r => formatUsd(r.amount) },
  { key: 'share', label: 'Share', numeric: true, sort: r => r.amount, text: r => formatShare(r.amount, group.value?.total ?? 0) },
  ...(tab.value === 'individuals' ? [{ key: 'last_on', label: 'Last contribution', wide: true, nowrap: true, sort: (r: FundedByRow) => r.last_on ?? '', text: (r: FundedByRow) => r.last_on ? formatDate(r.last_on) : '' }] : []),
  { key: 'filing_id', label: 'Latest filing', wide: true }
])
const rowKey = (r: FundedByRow) => `${r.name}:${r.fec_id ?? ''}:${r.employer ?? ''}`
</script>

<template>
  <section
    v-if="data && tabs.length && cycle === 2026"
    class="mt-10"
    aria-labelledby="h-funded"
  >
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2
        id="h-funded"
        class="sec-title"
      >
        Funded by
        <StampInfo
          label="About funded by"
          :note="meta.note"
          :stamps="[{ asOf: data.as_of, source: group?.filing_id ? `FEC filing ${group.filing_id}` : 'FEC bulk files indiv26, oth26' }]"
        />
      </h2>
      <UFieldGroup
        v-if="tabs.length > 1"
        size="sm"
        role="group"
        aria-label="Funded by"
      >
        <UButton
          v-for="t in tabs"
          :key="t.key"
          :label="t.label"
          :color="tab === t.key ? 'primary' : 'neutral'"
          :variant="tab === t.key ? 'solid' : 'outline'"
          :aria-pressed="tab === t.key"
          @click="tab = t.key"
        />
      </UFieldGroup>
    </div>
    <div
      v-if="group"
      class="card mt-4"
    >
      <div class="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <p class="text-sm text-toned">
          <b class="font-semibold text-default">{{ formatUsd(group.total) }}</b>
          from {{ group.groups.toLocaleString('en-US') }} {{ meta.unit }}, {{ group.count.toLocaleString('en-US') }} contributions
        </p>
        <RecordTableDialog
          :title="`Funded by: ${meta.label.toLowerCase()}`"
          :description="`Largest ${group.rows.length} of ${group.groups.toLocaleString('en-US')} ${meta.unit}`"
        >
          <RecordDataTable
            :columns="columns"
            :rows="group.rows"
            :caption="`Funded by ${meta.unit}`"
            initial-sort="amount"
            :row-key="rowKey"
          />
        </RecordTableDialog>
      </div>
      <RecordBarRows
        :rows="bars"
        :whole="group.total"
      />
    </div>
  </section>
</template>
