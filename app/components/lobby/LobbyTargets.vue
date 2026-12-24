<script setup lang="ts">
/*
 * Bills named and offices contacted, side by side. Both count reports, not contacts or money: a
 * report lists each office once, whatever the number of meetings, and does not say which position a
 * filer took on a bill.
 */
import type { LobbyBill, LobbyOffice, LobbyOrgProfile } from '#shared/types/lobbying'
import type { Column } from '../record/DataTable.vue'
import { formatDate, formatStamp } from '~/utils/format'
import { billLink, filerName, issueAreaLabel, lobbySource, officeName, quarterShort } from '~/utils/lobbying'

const props = defineProps<{ profile: LobbyOrgProfile }>()

const BILLS_SHOWN = 12
const OFFICES_SHOWN = 8
const bill = (b: LobbyBill) => billLink(b.key, props.profile.period.year)
const maxOffice = computed(() => Math.max(1, ...props.profile.offices.map(o => o.reports)))
const reports = (n: number) => `${n} ${n === 1 ? 'report' : 'reports'}`

const billColumns = computed<Column<LobbyBill>[]>(() => [
  { key: 'key', label: 'Bill', nowrap: true, sort: r => r.key.replace(/\d+/, n => n.padStart(5, '0')), text: r => bill(r).label },
  { key: 'reports', label: 'Reports', numeric: true },
  { key: 'issue_codes', label: 'Issue areas', wide: true, text: r => r.issue_codes.map(issueAreaLabel).join(', ') },
  { key: 'filed_by', label: 'Named by', wide: true, text: r => r.filed_by.map(filerName).join(', ') },
  { key: 'posted_on', label: 'Newest posted', wide: true, nowrap: true, text: r => formatDate(r.posted_on) }
])
const officeColumns: Column<LobbyOffice>[] = [
  { key: 'name', label: 'Office', text: r => officeName(r.name) },
  { key: 'reports', label: 'Reports', numeric: true }
]
</script>

<template>
  <section
    v-if="profile.bills.length || profile.offices.length"
    class="mt-10"
    aria-label="Bills named and offices contacted"
  >
    <div class="grid grid-cols-[repeat(auto-fit,minmax(min(100%,340px),1fr))] items-start gap-4">
      <div
        v-if="profile.bills.length"
        class="card"
      >
        <div class="flex flex-wrap items-start justify-between gap-2">
          <h2 class="card-title mb-0">
            Bills named
            <StampInfo
              label="About bills named"
              note="Bill numbers in the filers' own words. A report does not say whether the filer supported or opposed a bill."
              :stamps="[{ asOf: profile.as_of, source: `LDA quarterly reports, ${quarterShort(profile.period)}` }]"
            />
          </h2>
          <RecordTableDialog
            title="Bills named"
            :description="`${profile.bills.length} bills named on ${quarterShort(profile.period)} reports`"
          >
            <RecordDataTable
              :columns="billColumns"
              :rows="profile.bills"
              caption="Bills named on lobbying reports"
              initial-sort="reports"
              :row-key="r => r.key"
            >
              <template #cell-key="{ row }">
                <a
                  :href="bill(row).url"
                  target="_blank"
                  rel="noopener"
                  class="underline"
                >{{ bill(row).label }}</a>
              </template>
            </RecordDataTable>
          </RecordTableDialog>
        </div>
        <ul class="mt-3 flex flex-wrap gap-1.5 text-sm">
          <li
            v-for="b in profile.bills.slice(0, BILLS_SHOWN)"
            :key="b.key"
          >
            <a
              :href="bill(b).url"
              target="_blank"
              rel="noopener"
              class="inline-flex items-center gap-1.5 rounded-full border border-default py-0.5 pr-2 pl-2.5 font-semibold no-underline transition-colors hover:bg-elevated"
              :title="formatStamp(b.posted_on, lobbySource(b.filing_uuid))"
            >{{ bill(b).label }}<span class="text-xs font-normal text-muted">{{ reports(b.reports) }}</span></a>
          </li>
        </ul>
        <p
          v-if="profile.bills.length > BILLS_SHOWN"
          class="mt-3 text-xs text-muted"
        >
          {{ BILLS_SHOWN }} of {{ profile.bills.length }} bills, most reports first
        </p>
      </div>
      <div
        v-if="profile.offices.length"
        class="card"
      >
        <div class="flex flex-wrap items-start justify-between gap-2">
          <h2 class="card-title mb-0">
            Offices contacted
            <StampInfo
              label="About offices contacted"
              note="Houses of Congress and federal agencies listed on the reports, with the number of reports that list each. A report does not name the officials or say how often they were contacted."
              :stamps="[{ asOf: profile.as_of, source: `LDA quarterly reports, ${quarterShort(profile.period)}` }]"
            />
          </h2>
          <RecordTableDialog title="Offices contacted">
            <RecordDataTable
              :columns="officeColumns"
              :rows="profile.offices"
              caption="Offices contacted"
              initial-sort="reports"
              :row-key="r => r.name"
            />
          </RecordTableDialog>
        </div>
        <ol class="mt-3 grid gap-2 text-sm">
          <li
            v-for="o in profile.offices.slice(0, OFFICES_SHOWN)"
            :key="o.name"
            class="grid grid-cols-[minmax(0,1fr)_4.5em_4.5em] items-center gap-3"
          >
            <span>{{ officeName(o.name) }}</span>
            <span class="h-2 rounded-[3px] bg-elevated">
              <span
                class="block h-full rounded-[3px] bg-(--pt-chart-4)"
                :style="{ width: `${(o.reports / maxOffice) * 100}%` }"
              />
            </span>
            <span class="text-right text-xs whitespace-nowrap text-muted">{{ reports(o.reports) }}</span>
          </li>
        </ol>
        <p
          v-if="profile.offices.length > OFFICES_SHOWN"
          class="mt-3 text-xs text-muted"
        >
          {{ OFFICES_SHOWN }} of {{ profile.offices.length }} offices
        </p>
      </div>
    </div>
  </section>
</template>
