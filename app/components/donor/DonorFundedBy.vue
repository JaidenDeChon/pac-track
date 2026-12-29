<script setup lang="ts">
/*
 * Funded by (DESIGN.md, Donor page): where the committee's own money came from. A figures strip gives
 * each kind of money as its own amount, never added together; under it, one list at a time, picked with
 * the dropdowns at the top right. Individuals are named only at $1,000 or more to the committee in a
 * cycle, with name, occupation and employer as filed, amounts, dates and filing, and nothing else;
 * everyone else is grouped by reported employer. The committee's reported total receipts stand beside
 * the lists, since they include money no list can show.
 */
import type { DonorCommittee, DonorFunding, FunderRow, FundingGiver, FundingMoney } from '#shared/types/donor'
import type { Column } from '../record/DataTable.vue'
import { formatDate, formatUsd } from '~/utils/format'
import { funderJob, funderName, FUNDING_BARS, fundingFigures, fundingGap, GIVERS, largestList, MONEY, shownLists } from '~/utils/funding'
import { compactUsd, formatShare } from '~/utils/money'
import { filingSource } from '~/utils/record'

const props = defineProps<{
  committee: DonorCommittee
  funding: DonorFunding | null
  loading: boolean
  cycle: number | null
}>()

const period = computed(() => (props.cycle === null ? 'career' : String(props.cycle)))
const jurisdiction = computed(() => props.committee.jurisdiction)
const gap = computed(() => fundingGap(props.funding, props.committee.committee_type, period.value))
const figures = computed(() => fundingFigures(props.funding?.lists ?? []))
const reported = computed(() => props.funding?.reported ?? null)

const lists = computed(() => shownLists(props.funding?.lists ?? []))
const giver = ref<FundingGiver>('individual')
const money = ref<FundingMoney>('direct')
const giverItems = computed(() => (Object.keys(GIVERS) as FundingGiver[])
  .filter(g => lists.value.some(l => l.giver === g))
  .map(g => ({ label: GIVERS[g].label, value: g })))
const moneyItems = computed(() => (Object.keys(MONEY) as FundingMoney[])
  .filter(m => lists.value.some(l => l.giver === giver.value && l.money === m))
  .map(m => ({ label: MONEY[m].label, value: m })))

// Opens on the list with the most money, then keeps the reader's choice while the period has it.
const chosen = ref(false)
function openLargest() {
  const first = largestList(lists.value)
  if (first) [giver.value, money.value] = [first.giver, first.money]
}
openLargest()
watch(lists, (now) => {
  if (!chosen.value || !now.some(l => l.giver === giver.value && l.money === money.value)) openLargest()
})

function pickGiver(next: FundingGiver) {
  chosen.value = true
  giver.value = next
  if (!moneyItems.value.some(m => m.value === money.value) && moneyItems.value[0]) money.value = moneyItems.value[0].value
}
function pickMoney(next: FundingMoney) {
  chosen.value = true
  money.value = next
}

const list = computed(() => lists.value.find(l => l.giver === giver.value && l.money === money.value) ?? null)
const text = computed(() => GIVERS[giver.value])
const isIndividual = computed(() => giver.value === 'individual')
const isCommittee = computed(() => giver.value === 'committee')

const number = (n: number) => n.toLocaleString('en-US')
const giftCount = (n: number) => {
  const noun = money.value === 'transfer' ? 'transfer' : 'contribution'
  return `${number(n)} ${n === 1 ? noun : `${noun}s`}`
}
const nameOf = (r: FunderRow) => funderName(r, giver.value)
const pageOf = (r: FunderRow) => (r.slug ? { path: `/donors/${r.slug}`, query: { cycle: period.value } } : undefined)
const rowKey = (r: FunderRow) => [r.name, r.fec_id, r.employer, r.occupation, r.amount, r.first_on].join(':')

const summary = computed(() => {
  const l = list.value
  if (!l) return ''
  const from = l.funders === null ? '' : ` from ${number(l.funders)} ${l.funders === 1 ? text.value.unit.replace(/s$/, '') : text.value.unit}`
  return `${from}, ${giftCount(l.gifts)}${l.last_on ? `, latest ${formatDate(l.last_on)}` : ''}`.replace(/^, /, ' in ')
})
const bars = computed(() => (list.value?.rows ?? []).slice(0, FUNDING_BARS).map(r => ({
  key: rowKey(r),
  label: nameOf(r),
  amount: r.amount,
  to: pageOf(r),
  note: [isIndividual.value ? funderJob(r) : '', giftCount(r.gifts)].filter(Boolean).join(' · ')
})))
const description = computed(() => {
  const l = list.value
  if (!l) return ''
  const of = l.funders === null || l.funders === l.rows.length ? '' : ` of ${number(l.funders)}`
  const career = props.cycle === null ? ' Career adds up the largest of each two-year period.' : ''
  return `${of ? 'Largest ' : ''}${number(l.rows.length)}${of} ${text.value.unit}, ${MONEY[money.value].noun}.${career}`
})
const columns = computed<Column<FunderRow>[]>(() => [
  { key: 'name', label: text.value.column, text: nameOf },
  ...(isIndividual.value ? [{ key: 'employer', label: 'Occupation and employer', wide: true, text: funderJob }] : []),
  ...(isCommittee.value ? [{ key: 'fec_id', label: 'FEC ID', wide: true, nowrap: true }] : []),
  { key: 'gifts', label: 'Count', numeric: true, wide: true, text: (r: FunderRow) => number(r.gifts) },
  { key: 'amount', label: 'Amount', numeric: true, text: (r: FunderRow) => formatUsd(r.amount) },
  { key: 'share', label: 'Share', numeric: true, sort: (r: FunderRow) => r.amount, text: (r: FunderRow) => formatShare(r.amount, list.value?.amount ?? 0) },
  { key: 'last_on', label: 'Latest', wide: true, nowrap: true, sort: (r: FunderRow) => r.last_on ?? '', text: (r: FunderRow) => (r.last_on ? formatDate(r.last_on) : '') },
  { key: 'filing_id', label: 'Filing', wide: true }
])
</script>

<!-- Classes from this file's scoped <style>, which the Tailwind class check cannot see. -->
<!-- eslint-disable better-tailwindcss/no-unknown-classes -->
<template>
  <section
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
          note="Money this committee received, from the FEC's itemized receipts. Each kind of money is a separate amount and none is added to another. Gifts of $200 or less from one person need not be itemized, and entries appear once the FEC has processed and coded a report."
          :stamps="[{ asOf: funding?.loaded_as_of, source: 'FEC files indiv, oth' }]"
        />
      </h2>
      <div
        v-if="!gap"
        class="flex flex-wrap items-center gap-1.5"
        role="group"
        aria-label="Choose a list"
      >
        <USelect
          :model-value="giver"
          :items="giverItems"
          aria-label="Who gave"
          icon="i-lucide-filter"
          class="w-44"
          @update:model-value="v => pickGiver(v as FundingGiver)"
        />
        <USelect
          v-if="moneyItems.length > 1"
          :model-value="money"
          :items="moneyItems"
          aria-label="Kind of money"
          class="w-40"
          @update:model-value="v => pickMoney(v as FundingMoney)"
        />
      </div>
    </div>

    <USkeleton
      v-if="loading && !funding"
      class="mt-4 h-40 w-full"
    />

    <div
      v-else-if="gap"
      class="card mt-4 text-sm text-toned"
    >
      {{ gap.text }}
      <NuxtLink
        v-if="gap.candidate"
        :to="{ path: `/officials/${gap.candidate.slug}`, query: { cycle: period } }"
        class="underline"
      >See {{ gap.candidate.full_name }}'s record</NuxtLink>
    </div>

    <template v-else>
      <dl class="figs mt-4 grid gap-px overflow-hidden rounded-md border border-default bg-(--pt-rule)">
        <div
          v-for="f in figures"
          :key="f.key"
          class="min-w-0 bg-default px-4 pt-3 pb-3.5"
        >
          <dt class="flex items-center gap-1 text-xs text-muted">
            {{ f.label }}
            <StampInfo
              :label="`About ${f.label}`"
              :title="f.amount === null ? f.label : `${f.label}: ${formatUsd(f.amount)}`"
              :note="f.amount === null ? `${f.note} None on file for ${period}.` : `${f.note} ${number(f.gifts)} ${f.gifts === 1 ? 'entry' : 'entries'}.`"
              :stamps="[{ asOf: f.asOf, source: filingSource(jurisdiction, f.filing) }]"
            />
          </dt>
          <dd
            v-if="f.amount !== null"
            class="mt-1 text-[22px] font-semibold tracking-[-0.01em] whitespace-nowrap"
          >
            {{ compactUsd(f.amount) }}
          </dd>
          <dd
            v-else
            class="mt-2 text-sm text-muted"
          >
            None on file
          </dd>
        </div>
      </dl>
      <p
        v-if="reported"
        class="mt-2 flex flex-wrap items-center gap-x-1.5 px-1 text-sm text-muted"
      >
        Total receipts reported
        <b class="font-semibold text-default">{{ formatUsd(reported.receipts) }}</b>
        <template v-if="reported.coverage_end_on">
          through {{ formatDate(reported.coverage_end_on) }}
        </template>
        <StampInfo
          label="About total receipts reported"
          note="The total in the committee's own reports. It is a separate figure and does not match the amounts above: it also counts gifts too small to itemize, loans, other receipts, earmarked contributions a conduit passes on, and entries the FEC has not published in its itemized files yet."
          :stamps="[{ asOf: reported.as_of, source: `FEC file ${reported.source_file}` }]"
        />
      </p>

      <div
        v-if="list"
        class="card mt-3"
      >
        <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
          <p class="text-sm text-toned">
            <b class="font-semibold text-default">{{ formatUsd(list.amount) }}</b>{{ summary }}
            <StampInfo
              :label="`About ${text.label.toLowerCase()}`"
              :note="text.note"
              :stamps="[{ asOf: list.as_of, source: filingSource(jurisdiction, list.filing_id) }]"
            />
          </p>
          <RecordTableDialog
            :title="`Funded by: ${text.label.toLowerCase()}`"
            :description="description"
          >
            <RecordDataTable
              :key="`${giver}:${money}`"
              :columns="columns"
              :rows="list.rows"
              :caption="`Funded by ${text.unit}`"
              initial-sort="amount"
              :row-key="rowKey"
            >
              <template #cell-name="{ row }">
                <NuxtLink
                  v-if="pageOf(row)"
                  :to="pageOf(row)"
                  class="underline"
                >{{ nameOf(row) }}</NuxtLink>
                <template v-else>
                  {{ nameOf(row) }}
                </template>
              </template>
              <template #cell-fec_id="{ row }">
                {{ row.fec_id ?? 'Not given' }}
                <small
                  v-if="row.linked_by_name"
                  class="block text-xs text-muted"
                >Matched by name</small>
              </template>
            </RecordDataTable>
          </RecordTableDialog>
        </div>
        <RecordBarRows
          :rows="bars"
          :whole="list.amount"
          :longest="bars[0]?.amount"
        />
      </div>
    </template>
  </section>
</template>

<style scoped>
.figs { grid-template-columns: repeat(auto-fit, minmax(min(100%, 160px), 1fr)); }
</style>
