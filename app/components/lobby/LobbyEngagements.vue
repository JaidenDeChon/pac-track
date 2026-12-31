<script setup lang="ts">
/*
 * The other side of a filer's reports for one quarter: the firms an organization hired, or a firm's
 * clients. Each row is one report's income, with a bar and its share of the section's total. New and
 * ended engagements are marked; a firm hired through another firm is listed apart and not in the total.
 */
import type { LobbyAmount, LobbyEngagement } from '#shared/types/lobbying'
import type { Column } from '../record/DataTable.vue'
import { formatUsd } from '~/utils/format'
import { amountStamp, filerName, issueAreaLabel, issueAreaName, lobbyAmountText, NO_AMOUNT_NOTE } from '~/utils/lobbying'
import { compactUsd, formatShare } from '~/utils/money'

const props = defineProps<{
  id: string
  title: string
  /** "firm" or "client" */
  unit: string
  note: string
  rows: LobbyEngagement[]
  total: LobbyAmount | null
  through?: LobbyEngagement[]
}>()

const SHOWN = 12
const NAMED_ISSUES = 3
const all = ref(false)
const shown = computed(() => all.value ? props.rows : props.rows.slice(0, SHOWN))
const whole = computed(() => props.total?.amount ?? 0)
const largest = computed(() => Math.max(1, ...props.rows.map(r => r.income.amount ?? 0)))
const noun = (n: number) => `${n.toLocaleString('en-US')} ${props.unit}${n === 1 ? '' : 's'}`

const CHANGES = { new: 'New this quarter', ended: 'Ended' }
const issueText = (r: LobbyEngagement) => {
  if (r.no_activity) return 'No lobbying activity reported'
  const named = r.issue_codes.slice(0, NAMED_ISSUES).map(issueAreaLabel).join(', ')
  const rest = r.issue_codes.length - NAMED_ISSUES
  return rest > 0 ? `${named} and ${rest} more` : named
}

const columns = computed<Column<LobbyEngagement>[]>(() => [
  { key: 'name', label: props.unit === 'firm' ? 'Firm' : 'Client', text: r => filerName(r.name) },
  { key: 'income', label: 'Income', numeric: true, sort: r => r.income.amount ?? -1, text: r => lobbyAmountText(r.income.amount) },
  { key: 'share', label: 'Share', numeric: true, sort: r => r.income.amount ?? -1, text: r => r.income.amount === null ? '' : formatShare(r.income.amount, whole.value) },
  { key: 'change', label: 'Change', sort: r => r.change ?? '', text: r => r.change ? CHANGES[r.change] : '' },
  { key: 'issues', label: 'Issue areas', wide: true, sort: r => r.issue_codes.length, text: r => r.no_activity ? 'No activity reported' : r.issue_codes.map(issueAreaName).join('; ') },
  { key: 'filing', label: 'Filing', wide: true, sort: r => r.income.as_of }
])
</script>

<template>
  <section
    v-if="rows.length"
    class="mt-10"
    :aria-labelledby="id"
  >
    <h2
      :id="id"
      class="sec-title"
    >
      {{ title }}
      <StampInfo
        :label="`About ${title}`"
        :note="`${note} ${NO_AMOUNT_NOTE}`"
        :stamps="total ? [amountStamp(total)] : []"
      />
    </h2>
    <div class="card mt-4">
      <div class="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <p class="text-sm text-toned">
          <b class="font-semibold text-default">{{ lobbyAmountText(total?.amount ?? null) }}</b> {{ unit === 'firm' ? 'to' : 'from' }} {{ noun(rows.length) }}
        </p>
        <RecordTableDialog :title="title">
          <RecordDataTable
            :columns="columns"
            :rows="rows"
            :caption="title"
            initial-sort="income"
            :row-key="r => r.key"
            :footer="{ name: 'Total', income: lobbyAmountText(total?.amount ?? null) }"
          >
            <template #cell-filing="{ row }">
              <LobbyFilingLink :uuid="row.income.filing_uuid" />
            </template>
          </RecordDataTable>
        </RecordTableDialog>
      </div>
      <ol class="grid gap-2.5">
        <li
          v-for="r in shown"
          :key="r.key"
          class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-sm sm:grid-cols-[minmax(0,20em)_minmax(0,1fr)_8.5em]"
        >
          <span class="min-w-0">
            <span class="flex flex-wrap items-center gap-x-1.5">
              <NuxtLink
                v-if="r.path"
                :to="r.path"
                class="underline"
              >{{ filerName(r.name) }}</NuxtLink>
              <span v-else>{{ filerName(r.name) }}</span>
              <span
                v-if="r.change"
                class="rounded-full border border-default px-1.5 text-[11px] font-medium text-toned"
              >{{ CHANGES[r.change] }}</span>
            </span>
            <small class="block text-xs text-muted">{{ issueText(r) }}</small>
          </span>
          <span class="col-span-2 row-start-2 h-2.5 rounded-[3px] bg-elevated sm:col-span-1 sm:row-start-auto">
            <span
              class="block h-full rounded-[3px] bg-(--pt-chart-3)"
              :style="{ width: `${((r.income.amount ?? 0) / largest) * 100}%` }"
            />
          </span>
          <span class="text-right whitespace-nowrap">
            <template v-if="r.income.amount !== null">
              <b
                class="font-semibold"
                :title="amountStampText(r.income)"
              >{{ compactUsd(r.income.amount) }}</b>
              <small class="ml-1.5 text-xs text-muted">{{ formatShare(r.income.amount, whole) }}</small>
            </template>
            <small
              v-else
              class="text-xs text-muted"
              :title="amountStampText(r.income)"
            >{{ lobbyAmountText(null) }}</small>
          </span>
        </li>
      </ol>
      <UButton
        v-if="rows.length > SHOWN"
        class="mt-4"
        color="neutral"
        variant="outline"
        size="sm"
        :label="all ? 'Show fewer' : `Show all ${rows.length}`"
        :aria-expanded="all"
        @click="all = !all"
      />
      <div
        v-if="through?.length"
        class="mt-5 border-t border-default pt-3 text-sm"
      >
        <h3 class="flex items-center gap-1 font-semibold">
          Through another firm
          <StampInfo
            label="About firms hired through another firm"
            note="These firms name another firm as acting for the organization. What they were paid can already be part of that firm's income, so it is not in the total above."
          />
        </h3>
        <ul class="mt-1.5 grid gap-1.5">
          <li
            v-for="r in through"
            :key="r.key"
            class="flex flex-wrap items-baseline justify-between gap-x-3"
          >
            <span>{{ filerName(r.name) }} <small class="text-xs text-muted">filed for “{{ filerName(r.filed_as ?? '') }}”</small></span>
            <b
              class="font-semibold"
              :title="amountStampText(r.income)"
            >{{ r.income.amount === null ? lobbyAmountText(null) : formatUsd(r.income.amount) }}</b>
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>
