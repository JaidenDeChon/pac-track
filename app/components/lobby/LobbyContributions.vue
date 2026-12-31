<script setup lang="ts">
/*
 * Contributions on the organization's own LD-203 report, one type at a time and never added across
 * types, to lobbying amounts or to FEC figures. Lobbyists' personal reports are left out.
 */
import type { LobbyContributionItem, LobbyOrgProfile } from '#shared/types/lobbying'
import type { Column } from '../record/DataTable.vue'
import { formatDate, formatUsd } from '~/utils/format'
import { filerName, LD203_TYPES, lobbySource } from '~/utils/lobbying'

const props = defineProps<{ profile: LobbyOrgProfile }>()

const SHOWN = 6
const report = computed(() => props.profile.contributions)
const types = computed(() => Object.keys(LD203_TYPES).map((key) => {
  const items = (report.value?.items ?? []).filter(i => i.type === key)
  return { key, ...LD203_TYPES[key]!, items, total: items.reduce((s, i) => s + i.amount, 0) }
}).filter(t => t.items.length))
const picked = ref<string | null>(null)
const type = computed(() => types.value.find(t => t.key === picked.value) ?? types.value[0] ?? null)
const largest = computed(() => (type.value?.items ?? []).toSorted((a, b) => b.amount - a.amount || a.payee.localeCompare(b.payee)))

const columns: Column<LobbyContributionItem>[] = [
  { key: 'contributed_on', label: 'Date', nowrap: true, text: r => formatDate(r.contributed_on) },
  { key: 'payee', label: 'Paid to', text: r => filerName(r.payee) },
  { key: 'honoree', label: 'Honoree, as filed', wide: true },
  { key: 'amount', label: 'Amount', numeric: true, text: r => formatUsd(r.amount) }
]
</script>

<template>
  <section
    v-if="report && type"
    class="mt-10"
    aria-labelledby="h-ld203"
  >
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2
        id="h-ld203"
        class="sec-title"
      >
        Contributions it reported
        <StampInfo
          :label="`About ${type.label}`"
          :title="type.label"
          :note="type.note"
          :stamps="[{ asOf: report.as_of, source: lobbySource(report.filing_uuid) }]"
        />
      </h2>
      <UFieldGroup
        v-if="types.length > 1"
        size="sm"
        role="group"
        aria-label="Type of contribution"
      >
        <UButton
          v-for="t in types"
          :key="t.key"
          :label="t.label"
          :color="type.key === t.key ? 'primary' : 'neutral'"
          :variant="type.key === t.key ? 'solid' : 'outline'"
          :aria-pressed="type.key === t.key"
          @click="picked = t.key"
        />
      </UFieldGroup>
    </div>
    <div class="card mt-4">
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <p class="text-sm text-toned">
          <b class="font-semibold text-default">{{ formatUsd(type.total) }}</b> in {{ type.items.length }} {{ type.items.length === 1 ? 'payment' : 'payments' }}, {{ report.period_label }}
        </p>
        <RecordTableDialog
          :title="type.label"
          :description="type.note"
        >
          <RecordDataTable
            :columns="columns"
            :rows="type.items"
            :caption="type.label"
            initial-sort="amount"
            :row-key="r => `${r.payee}|${r.contributed_on}|${r.amount}`"
            :footer="{ payee: 'Total', amount: formatUsd(type.total) }"
          />
        </RecordTableDialog>
      </div>
      <ul class="mt-3 grid text-sm">
        <li
          v-for="(i, n) in largest.slice(0, SHOWN)"
          :key="`${i.payee}|${i.contributed_on}|${i.amount}`"
          class="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3 py-2"
          :class="{ 'border-t border-default': n > 0 }"
        >
          <span class="min-w-0">
            {{ filerName(i.payee) }}
            <small class="block text-xs text-muted">{{ i.honoree.toLowerCase() === i.payee.toLowerCase() ? '' : `For ${i.honoree} · ` }}{{ formatDate(i.contributed_on) }}</small>
          </span>
          <b class="font-semibold">{{ formatUsd(i.amount) }}</b>
        </li>
      </ul>
      <p
        v-if="largest.length > SHOWN"
        class="mt-2 text-xs text-muted"
      >
        Largest {{ SHOWN }} of {{ largest.length }}
      </p>
    </div>
  </section>
</template>
