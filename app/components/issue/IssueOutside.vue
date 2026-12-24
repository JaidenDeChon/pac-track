<script setup lang="ts">
/*
 * Outside spending by the committees of groups with positions: spent by the group, not given to
 * a campaign, so it is its own section and never added to direct contributions. Supporting and
 * opposing are shown one at a time.
 */
import type { IssueOutsideRow, IssuePage } from '#shared/types/issue'
import type { Column } from '~/components/record/DataTable.vue'
import { formatUsd } from '~/utils/format'
import { compactUsd, sumUsd } from '~/utils/money'
import { candidateName, committeeName, raceOf } from '~/utils/issue'

const props = defineProps<{ page: IssuePage }>()

type Kind = IssueOutsideRow['kind']
const kind = ref<Kind>('opposing')
const totals = computed(() => ({
  supporting: sumUsd(props.page.data.committees.map(c => c.supporting)),
  opposing: sumUsd(props.page.data.committees.map(c => c.opposing))
}))
const rows = computed(() => props.page.data.outside.filter(r => r.kind === kind.value).sort((a, b) => b.amount - a.amount))
const max = computed(() => rows.value[0]?.amount ?? 1)
const stamp = computed(() => [{ asOf: props.page.moneyAsOf, source: props.page.moneyFile }])
const columns: Column<IssueOutsideRow>[] = [
  { key: 'name', label: 'Candidate', text: r => candidateName(r.name) },
  { key: 'race', label: 'Race', text: r => raceOf(r), wide: true },
  { key: 'committeeId', label: 'Spent by', text: r => committeeName(props.page, r.committeeId) },
  { key: 'amount', label: 'Amount', numeric: true, text: r => formatUsd(r.amount) }
]
</script>

<template>
  <section
    class="mt-10"
    aria-labelledby="h-outside"
  >
    <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
      <h2
        id="h-outside"
        class="sec-title"
      >
        Outside spending by these groups, {{ page.cycle }}
        <StampInfo
          label="About outside spending"
          note="Independent expenditures for or against candidates by the committees of groups with positions. Spent by the group, not received by any campaign, so it is never added to direct contributions."
          :stamps="stamp"
        />
      </h2>
      <UFieldGroup
        size="sm"
        role="group"
        aria-label="Supporting or opposing"
      >
        <UButton
          v-for="k in (['supporting', 'opposing'] as const)"
          :key="k"
          :label="`${k === 'supporting' ? 'Supporting' : 'Opposing'} · ${compactUsd(totals[k])}`"
          :color="kind === k ? 'primary' : 'neutral'"
          :variant="kind === k ? 'solid' : 'outline'"
          :aria-pressed="kind === k"
          @click="kind = k"
        />
      </UFieldGroup>
    </div>
    <div class="card">
      <ol
        v-if="rows.length"
        class="grid gap-2"
      >
        <li
          v-for="r in rows.slice(0, 8)"
          :key="`${r.committeeId}-${r.candidateId}`"
          class="grid items-center gap-x-3 text-sm grid-cols-[minmax(0,1fr)_auto] gap-y-1 sm:grid-cols-[minmax(0,18em)_minmax(0,1fr)_5em]"
        >
          <span class="min-w-0">
            <span class="flex items-center gap-1.5">
              <span class="truncate font-medium">{{ candidateName(r.name) }}</span>
              <PartyChip :party="r.party" />
            </span>
            <small class="block truncate text-xs text-muted">{{ raceOf(r) }} · {{ committeeName(page, r.committeeId) }}</small>
          </span>
          <span class="col-span-full row-start-2 h-2.5 rounded-[3px] bg-elevated sm:col-span-1 sm:row-start-auto">
            <span
              class="block h-full rounded-[3px] bg-(--pt-chart-2)"
              :style="{ width: `${(r.amount / max) * 100}%` }"
            />
          </span>
          <b class="text-right font-semibold whitespace-nowrap">{{ compactUsd(r.amount) }}</b>
        </li>
      </ol>
      <p
        v-else
        class="text-sm text-muted"
      >
        None reported.
      </p>
      <div class="mt-3">
        <RecordTableDialog
          :title="`Outside spending ${kind === 'supporting' ? 'supporting' : 'opposing'} candidates`"
          description="Independent expenditures by the committees of groups with positions in this issue."
        >
          <RecordDataTable
            :columns="columns"
            :rows="rows"
            caption="Outside spending by candidate"
            initial-sort="amount"
            :row-key="r => `${r.committeeId}-${r.candidateId}`"
          />
        </RecordTableDialog>
      </div>
    </div>
  </section>
</template>
