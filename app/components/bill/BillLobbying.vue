<script setup lang="ts">
/*
 * Lobbying (design draft): LDA filings whose activity text names the bill, by quarter, with the
 * quarter the bill became law marked; who lobbied (clients, with the firm that filed); and every
 * filing in a table with its ID and the filer's own words. A filing's income or expenses cover
 * every issue in that filing, so they are shown per filing and never added up for the bill.
 */
import type { BillPage, LobbyingFiling } from '#shared/types/bill'
import type { Column } from '../record/DataTable.vue'
import { formatDate, formatUsd } from '~/utils/format'
import { LDA_ISSUES, ldaTypeLabel, quarterLabel } from '~/utils/bill'
import { titleCaseName } from '~/utils/record'

const props = defineProps<{ bill: BillPage }>()

const quarters = computed(() => props.bill.lobbying.by_quarter)
const max = computed(() => Math.max(1, ...quarters.value.map(q => q.filings)))
const lawOn = computed(() => props.bill.actions.find(a => /law/i.test(a.label))?.on ?? null)
const lawQuarter = computed(() => {
  if (!lawOn.value) return null
  const [y, m] = lawOn.value.split('-').map(Number)
  return `${y}-${Math.ceil(m! / 3)}`
})

/** Filings in effect: an amendment replaces the filing it amends. */
const inEffect = computed(() => props.bill.lobbying.list.filter(f => !f.superseded))

const clients = computed(() => {
  const m = new Map<string, { client: string, registrants: Set<string>, filings: number, last: string }>()
  for (const f of inEffect.value) {
    const c = m.get(f.client) ?? { client: f.client, registrants: new Set(), filings: 0, last: f.posted_on }
    c.registrants.add(f.registrant)
    c.filings++
    if (f.posted_on > c.last) c.last = f.posted_on
    m.set(f.client, c)
  }
  return [...m.values()].sort((a, b) => b.filings - a.filings || a.client.localeCompare(b.client))
})

const issueRows = computed(() => {
  const m = new Map<string, number>()
  for (const f of inEffect.value) for (const code of f.issue_codes) m.set(code, (m.get(code) ?? 0) + 1)
  return [...m].map(([code, count]) => ({ code, label: LDA_ISSUES[code] ?? code, count })).sort((a, b) => b.count - a.count)
})

const amount = (f: LobbyingFiling) => f.income ?? f.expenses
const columns: Column<LobbyingFiling>[] = [
  { key: 'posted_on', label: 'Posted', nowrap: true, text: r => formatDate(r.posted_on) },
  { key: 'client', label: 'Client', text: r => titleCaseName(r.client) },
  { key: 'registrant', label: 'Filed by', wide: true, text: r => r.registrant === r.client ? 'Self' : titleCaseName(r.registrant) },
  { key: 'filing_type', label: 'Filing', sort: r => `${r.filing_year}${r.quarter}${r.filing_type}`, text: r => `${ldaTypeLabel(r.filing_type)}, ${r.filing_year}` },
  { key: 'amount', label: 'Reported, all issues', numeric: true, sort: r => amount(r) ?? -1, text: r => amount(r) === null ? '—' : `${formatUsd(amount(r)!)} ${r.income !== null ? 'income' : 'expenses'}` },
  { key: 'description', label: 'Words naming the bill', wide: true, text: r => r.description ?? '—' },
  { key: 'filing_uuid', label: 'Filing ID', wide: true }
]
const showSuperseded = ref(false)
const tableRows = computed(() => showSuperseded.value ? props.bill.lobbying.list : inEffect.value)
</script>

<template>
  <section
    class="mt-10"
    aria-labelledby="h-lobbying"
  >
    <h2
      id="h-lobbying"
      class="sec-title"
    >
      Lobbying
    </h2>
    <div class="mt-4 grid grid-cols-[repeat(auto-fit,minmax(min(100%,330px),1fr))] gap-4">
      <div class="card">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <h3 class="card-title mb-1">
            Filings naming it, by quarter
            <StampInfo
              label="About filings by quarter"
              :note="bill.lobbying.method"
              :stamps="[{ asOf: bill.lobbying.as_of, source: bill.lobbying.source }]"
            />
          </h3>
          <RecordTableDialog title="Lobbying filings naming the bill, by quarter">
            <RecordDataTable
              :columns="[
                { key: 'q', label: 'Quarter', sort: r => r.year * 10 + r.quarter, text: r => quarterLabel(r.year, r.quarter) },
                { key: 'filings', label: 'Filings', numeric: true, text: r => r.filings.toLocaleString('en-US') }
              ]"
              :rows="quarters"
              caption="Filings naming the bill by quarter"
              initial-sort="q"
              initial-dir="asc"
              :row-key="r => `${r.year}-${r.quarter}`"
              :footer="{ q: 'All quarters', filings: bill.lobbying.filings.toLocaleString('en-US') }"
            />
          </RecordTableDialog>
        </div>
        <div
          class="mt-4 grid h-44 items-end gap-1.5"
          :style="{ gridTemplateColumns: `repeat(${quarters.length}, minmax(0, 1fr))` }"
          role="img"
          :aria-label="`Bar chart: ${quarters.map(q => `${quarterLabel(q.year, q.quarter)}, ${q.filings} filings`).join('; ')}`"
        >
          <div
            v-for="q in quarters"
            :key="`${q.year}-${q.quarter}`"
            class="relative grid h-full items-end"
          >
            <span
              v-if="lawQuarter === `${q.year}-${q.quarter}`"
              class="absolute inset-x-0 top-0 bottom-0 border-l-2 border-dashed border-(--pt-ink-3)"
              aria-hidden="true"
            />
            <span class="mb-1 text-center text-[11px] font-semibold tabular-nums">{{ q.filings }}</span>
            <span
              class="block rounded-t-[3px] bg-(--pt-chart-3)"
              :style="{ height: `${(q.filings / max) * 78}%` }"
            />
          </div>
        </div>
        <div
          class="mt-1.5 grid gap-1.5 text-center text-[11px] text-muted"
          :style="{ gridTemplateColumns: `repeat(${quarters.length}, minmax(0, 1fr))` }"
          aria-hidden="true"
        >
          <span
            v-for="(q, i) in quarters"
            :key="`${q.year}-${q.quarter}`"
          >Q{{ q.quarter }}<br>{{ i === 0 || q.quarter === 1 ? q.year : '' }}</span>
        </div>
        <p
          v-if="lawOn"
          class="mt-3 flex items-center gap-2 text-xs text-muted"
        >
          <span
            class="inline-block h-3 border-l-2 border-dashed border-(--pt-ink-3)"
            aria-hidden="true"
          />Became law {{ formatDate(lawOn) }}
        </p>
      </div>

      <div class="card">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <h3 class="card-title mb-1">
            Who lobbied on it
            <StampInfo
              label="About who lobbied"
              note="Clients named on filings that name this bill, with the registrant that filed. A lobbying firm reports its income from the client; an organization lobbying for itself reports its own expenses. Both cover every issue in the filing, not this bill alone."
              :stamps="[{ asOf: bill.lobbying.as_of, source: bill.lobbying.source }]"
            />
          </h3>
          <RecordTableDialog
            title="Lobbying filings naming the bill"
            :description="`${inEffect.length} filings in effect. Reported amounts cover every issue in a filing.`"
          >
            <UCheckbox
              v-model="showSuperseded"
              label="Include filings replaced by an amendment"
              class="mb-3"
            />
            <RecordDataTable
              :columns="columns"
              :rows="tableRows"
              caption="Lobbying filings naming the bill"
              initial-sort="posted_on"
              :row-key="r => r.filing_uuid"
            >
              <template #cell-filing_uuid="{ row }">
                <span class="font-mono text-xs break-all">{{ row.filing_uuid }}</span>
              </template>
              <template #cell-description="{ row }">
                <q
                  v-if="row.description"
                  class="text-toned"
                >{{ row.description }}</q>
                <span
                  v-else
                  class="text-muted"
                >—</span>
              </template>
            </RecordDataTable>
          </RecordTableDialog>
        </div>
        <ol class="mt-3 grid gap-1">
          <li
            v-for="c in clients.slice(0, 7)"
            :key="c.client"
            class="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5 py-1 text-sm"
          >
            <RecordCommitteeAvatar
              :name="c.client"
              size="sm"
            />
            <span class="min-w-0">
              <span class="block truncate">{{ titleCaseName(c.client) }}</span>
              <small class="block truncate text-xs text-muted">{{ [...c.registrants].map(r => r === c.client ? 'Self' : titleCaseName(r)).join(', ') }}</small>
            </span>
            <span class="text-right text-xs whitespace-nowrap text-muted">{{ c.filings }} {{ c.filings === 1 ? 'filing' : 'filings' }}</span>
          </li>
        </ol>
        <p class="mt-2 text-sm text-muted">
          {{ clients.length }} clients in {{ inEffect.length }} filings shown.
        </p>
      </div>

      <div class="card">
        <h3 class="card-title mb-3">
          Issue areas on those filings
          <StampInfo
            label="About issue areas"
            note="The LDA general issue area of each lobbying activity that names the bill. A filing can list the bill under more than one area, so the counts overlap and are not added up."
          />
        </h3>
        <ul class="grid gap-2 text-sm">
          <li
            v-for="r in issueRows"
            :key="r.code"
            class="grid grid-cols-[3em_minmax(0,1fr)_auto] items-center gap-2"
          >
            <span class="font-mono text-xs text-muted">{{ r.code }}</span>
            <span class="truncate">{{ r.label }}</span>
            <span class="tabular-nums">{{ r.count }}</span>
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>
