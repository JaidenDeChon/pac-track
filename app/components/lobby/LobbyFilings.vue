<script setup lang="ts">
/* Every filing behind the page, newest first, with its amount and a link to the report on lda.gov. */
import type { LobbyFilingRow } from '#shared/types/lobbying'
import type { Column } from '../record/DataTable.vue'
import { formatDate, formatUsd } from '~/utils/format'
import { filerName, lobbyFilingLabel } from '~/utils/lobbying'

const props = defineProps<{
  filings: LobbyFilingRow[]
  /** Whose name leads each row: the filer on an organization's page, the client on a firm's. */
  lead: 'filed_by' | 'client'
}>()

const SHOWN = 6
const replaced = ref(false)
const inEffect = computed(() => props.filings.filter(f => !f.superseded))
const rows = computed(() => replaced.value ? props.filings : inEffect.value)
const leadText = (f: LobbyFilingRow) => props.lead === 'client' ? filerName(f.client) : f.self ? 'Its own report' : filerName(f.filed_by)
const amount = (f: LobbyFilingRow) => f.income ?? f.expenses
const amountText = (f: LobbyFilingRow) => amount(f) === null ? '—' : `${formatUsd(amount(f)!)} ${f.income === null ? 'expenses' : 'income'}`

const columns = computed<Column<LobbyFilingRow>[]>(() => [
  { key: 'posted_on', label: 'Posted', nowrap: true, text: r => formatDate(r.posted_on) },
  { key: 'lead', label: props.lead === 'client' ? 'Client' : 'Filed by', sort: leadText, text: leadText },
  { key: 'type', label: 'Filing', sort: r => `${r.year}${r.quarter}${r.filing_type}`, text: r => `${lobbyFilingLabel(r.filing_type)}, ${r.year}${r.superseded ? ' (replaced)' : ''}` },
  { key: 'amount', label: 'Amount reported', numeric: true, sort: r => amount(r) ?? -1, text: amountText },
  { key: 'filing_uuid', label: 'Filing ID', wide: true }
])
</script>

<template>
  <section
    class="mt-10"
    aria-labelledby="h-filings"
  >
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2
        id="h-filings"
        class="sec-title"
      >
        Filings
        <StampInfo
          label="About filings"
          note="Registrations and quarterly reports, newest first. An amendment replaces the report it amends; the replaced one stays in the table when you ask for it and is in no figure on this page."
        />
      </h2>
      <RecordTableDialog
        title="Filings"
        :description="`${inEffect.length} filings in effect, ${filings.length - inEffect.length} replaced`"
        button-label="View all as a table"
      >
        <UCheckbox
          v-if="inEffect.length < filings.length"
          v-model="replaced"
          label="Include replaced filings"
          class="mb-3"
        />
        <RecordDataTable
          :columns="columns"
          :rows="rows"
          caption="Lobbying filings"
          initial-sort="posted_on"
          :row-key="r => r.filing_uuid"
        >
          <template #cell-filing_uuid="{ row }">
            <LobbyFilingLink :uuid="row.filing_uuid" />
          </template>
        </RecordDataTable>
      </RecordTableDialog>
    </div>
    <ul class="mt-4 overflow-hidden rounded-md border border-default bg-default text-sm">
      <li
        v-for="(f, n) in inEffect.slice(0, SHOWN)"
        :key="f.filing_uuid"
        class="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 px-4 py-2.5"
        :class="{ 'border-t border-default': n > 0 }"
      >
        <span class="min-w-0">
          {{ leadText(f) }}
          <small class="block text-xs text-muted">{{ lobbyFilingLabel(f.filing_type) }}, {{ f.year }} · posted {{ formatDate(f.posted_on) }}</small>
        </span>
        <span class="text-right">
          <span class="tabular-nums">{{ amountText(f) }}</span>
          <a
            :href="ldaFilingUrl(f.filing_uuid)"
            target="_blank"
            rel="noopener"
            class="block text-xs underline"
            :aria-label="`View filing ${f.filing_uuid} on lda.gov`"
          >View filing</a>
        </span>
      </li>
    </ul>
  </section>
</template>
