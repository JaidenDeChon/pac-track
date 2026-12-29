<script setup lang="ts">
/*
 * Lobbying lists (design draft; notes in docs/design-drafts/lobbying.md): organizations that lobbied
 * in a quarter, or the firms they hired. Title with the Organizations and Firms switch, the name
 * filter on the left, the issue filter and sort dropdowns at the top right of the content (the
 * maintainer's pattern for list pages), and a table. Every choice lives in the URL.
 */
import type { LobbyDirectoryResult, LobbyOrgRow } from '#shared/types/lobbying'
import {
  DEFAULT_LOBBY_QUERY, LOBBY_SORTS, defaultLobbyDesc, defaultLobbySort, hasLobbyFilters, lobbyQueryToRoute, parseLobbyQuery,
  type LobbyQuery, type LobbySort, type LobbyView
} from '#shared/utils/lobbying'
import { exportPage } from '~/utils/exports/common'
import { lobbyingDirectoryFiles } from '~/utils/exports/directories'
import { formatUsd, formatStamp } from '~/utils/format'
import { amountStampText, filerName, issueAreaLabel, lobbyAmountText, lobbySource, NO_AMOUNT_NOTE, quarterName } from '~/utils/lobbying'
import { initialsOf } from '~/utils/record'

useSeoMeta({ title: 'Lobbying', description: 'Organizations that lobbied the federal government and the firms they hired: what each reported, issue areas and LDA filing IDs.' })

const route = useRoute()
const router = useRouter()

const q = computed(() => parseLobbyQuery(route.query))
const quarter = computed(() => (route.query.quarter === undefined ? {} : { quarter: String(route.query.quarter) }))
const update = (patch: Partial<LobbyQuery>) => router.replace({ query: { ...lobbyQueryToRoute({ ...q.value, ...patch }), ...quarter.value } })
const setView = (view: LobbyView) => update({ ...DEFAULT_LOBBY_QUERY, view, sort: defaultLobbySort(view), issue: q.value.issue })
const setSort = (sort: LobbySort) => update(sort === q.value.sort ? { desc: !q.value.desc } : { sort, desc: defaultLobbyDesc(sort) })
const setQuarter = (key: string) => router.replace({ query: { ...lobbyQueryToRoute(q.value), quarter: key } })

// The name filter writes to the URL a moment after typing stops.
const TYPING_PAUSE_MS = 300
const search = ref(q.value.q)
watch(() => q.value.q, v => (search.value = v))
let timer: ReturnType<typeof setTimeout> | undefined
watch(search, (v) => {
  clearTimeout(timer)
  timer = setTimeout(() => {
    if (v.trim() !== q.value.q) update({ q: v.trim() })
  }, TYPING_PAUSE_MS)
})

const apiQuery = computed(() => ({ ...lobbyQueryToRoute(q.value), ...quarter.value }))
const { data, status, error, refresh } = await useFetch<LobbyDirectoryResult>('/api/lobbying', { query: apiQuery })

const siteUrl = useSiteUrl()
const files = computed(() => data.value
  ? lobbyingDirectoryFiles(exportPage(siteUrl, '/lobbying', { ...lobbyQueryToRoute(q.value), quarter: data.value.period.key }, 'lobbying'), data.value)
  : [])

const firms = computed(() => q.value.view === 'firms')
const total = computed(() => data.value?.total ?? 0)
const noun = computed(() => (firms.value ? (total.value === 1 ? 'firm' : 'firms') : total.value === 1 ? 'organization' : 'organizations'))
const period = computed(() => (data.value ? quarterName(data.value.period) : ''))
const periodItems = computed(() => (data.value?.periods ?? []).toReversed().map(p => ({ label: quarterName(p), value: p.key })))

const issueItems = computed(() => [
  { label: 'All issue areas', value: 'all' },
  ...(data.value?.issues ?? []).map(i => ({ label: `${issueAreaLabel(i.code)} (${i.count})`, value: i.code }))
])
const SORT_LABELS: Record<LobbySort, string> = {
  own: 'Own expenses', firms_paid: 'Paid to firms', firms: 'Number of firms', income: 'Income', clients: 'Number of clients', name: 'Name'
}
const sortItems = computed(() => LOBBY_SORTS[q.value.view].map(s => ({ label: SORT_LABELS[s], value: s })))

const ISSUES_NAMED = 3
const named = (codes: string[]) => codes.slice(0, ISSUES_NAMED)
const others = (codes: string[]) => codes.slice(ISSUES_NAMED)

/** On phones each row shows its name and the figure it is sorted by. */
const shown = computed<LobbySort>(() => (q.value.sort === 'name' ? defaultLobbySort(q.value.view) : q.value.sort))
const ariaSort = (sort: LobbySort) => (q.value.sort !== sort ? undefined : q.value.desc ? 'descending' : 'ascending')

const ownStamps = (r: LobbyOrgRow) => r.own
  ? [
      { label: 'Own expenses', value: lobbyAmountText(r.own.amount), stamp: amountStampText(r.own) },
      ...(r.own.replaced ? [{ label: 'Before the amendment', value: lobbyAmountText(r.own.replaced.amount), stamp: formatStamp(r.own.replaced.as_of, lobbySource(r.own.replaced.filing_uuid)) }] : [])
    ]
  : []
const ORG_HEADS: { sort: LobbySort, label: string, note?: string }[] = [
  { sort: 'own', label: 'Own expenses', note: 'Total lobbying expenses on the organization\'s own quarterly report. It can include what it paid firms, so the two columns are never added.' },
  { sort: 'firms_paid', label: 'Paid to firms', note: `Income lobbying firms reported from the organization. ${NO_AMOUNT_NOTE}` },
  { sort: 'firms', label: 'Firms' }
]
const FIRM_HEADS: { sort: LobbySort, label: string, note?: string }[] = [
  { sort: 'income', label: 'Income', note: `Income the firm reported from the clients counted in the next column. ${NO_AMOUNT_NOTE}` },
  { sort: 'clients', label: 'Clients' }
]
const heads = computed(() => (firms.value ? FIRM_HEADS : ORG_HEADS))
const linkQuery = computed(() => (route.query.quarter === undefined ? undefined : quarter.value))
</script>

<!-- Classes from this file's scoped <style>, which the Tailwind class check cannot see. -->
<!-- eslint-disable better-tailwindcss/no-unknown-classes -->
<template>
  <div>
    <PageHeader
      title="Lobbying"
      :eyebrow="`Federal lobbying reports · ${period}`"
    >
      <UFieldGroup aria-label="Show">
        <UButton
          label="Organizations"
          :color="firms ? 'neutral' : 'primary'"
          :variant="firms ? 'outline' : 'solid'"
          :aria-pressed="!firms"
          @click="setView('organizations')"
        />
        <UButton
          label="Firms"
          :color="firms ? 'primary' : 'neutral'"
          :variant="firms ? 'solid' : 'outline'"
          :aria-pressed="firms"
          @click="setView('firms')"
        />
      </UFieldGroup>
    </PageHeader>

    <div class="flex flex-wrap items-center justify-between gap-2">
      <UInput
        v-model="search"
        icon="i-lucide-search"
        placeholder="Filter by name"
        :aria-label="`Filter ${firms ? 'firms' : 'organizations'} by name`"
        class="w-full sm:w-64"
      />
      <div
        class="controls flex items-center gap-1.5"
        role="group"
        aria-label="Filter and sort"
      >
        <USelect
          v-if="periodItems.length > 1"
          :model-value="data?.period.key"
          :items="periodItems"
          aria-label="Quarter"
          icon="i-lucide-calendar"
          class="w-56 shrink-0 sm:w-48"
          @update:model-value="v => setQuarter(String(v))"
        />
        <USelect
          :model-value="q.issue ?? 'all'"
          :items="issueItems"
          aria-label="Issue area"
          icon="i-lucide-filter"
          class="w-56 shrink-0"
          @update:model-value="v => update({ issue: v === 'all' ? null : String(v) })"
        />
        <USelect
          :model-value="q.sort"
          :items="sortItems"
          aria-label="Sort by"
          icon="i-lucide-arrow-down-up"
          class="w-48 shrink-0"
          @update:model-value="v => update({ sort: v as LobbySort, desc: defaultLobbyDesc(v as LobbySort) })"
        />
        <UButton
          :icon="q.desc ? 'i-lucide-arrow-down-wide-narrow' : 'i-lucide-arrow-up-narrow-wide'"
          color="neutral"
          variant="outline"
          class="shrink-0"
          :aria-label="q.desc ? 'Sorted high to low' : 'Sorted low to high'"
          @click="update({ desc: !q.desc })"
        />
      </div>
    </div>

    <div class="mx-0.5 mt-3 mb-2.5 flex flex-wrap items-center gap-2 text-sm text-muted">
      <span aria-live="polite">{{ total.toLocaleString('en-US') }} {{ noun }}</span>
      <span
        v-if="data?.sample"
        class="inline-flex items-center gap-1"
      ><span aria-hidden="true">·</span> Sample of real filings
        <StampInfo
          label="About this sample"
          :title="data.sample.label"
          :note="data.sample.note"
          :stamps="[{ asOf: data.as_of, source: 'LDA quarterly reports, lda.gov' }]"
        />
      </span>
      <UButton
        v-if="hasLobbyFilters(q)"
        label="Clear filters"
        color="neutral"
        variant="link"
        size="sm"
        @click="update({ issue: null, q: '' })"
      />
      <div class="ml-auto">
        <DownloadMenu :files="files" />
      </div>
    </div>

    <div
      v-if="error"
      class="rounded-md border border-default bg-default px-4 py-7 text-center text-muted"
      role="alert"
    >
      <p>The list could not be loaded.</p>
      <UButton
        class="mt-3"
        label="Try again"
        color="neutral"
        variant="outline"
        @click="() => refresh()"
      />
    </div>

    <table
      v-else
      class="dir w-full overflow-hidden rounded-md border border-default bg-default tabular-nums transition-opacity"
      :class="{ 'opacity-60': status === 'pending' }"
      :aria-busy="status === 'pending'"
    >
      <thead>
        <tr>
          <th
            scope="col"
            class="th-name"
            :aria-sort="ariaSort('name')"
          >
            <button
              type="button"
              class="sort-btn"
              @click="setSort('name')"
            >
              {{ firms ? 'Firm' : 'Organization' }}<UIcon
                name="i-lucide-chevron-down"
                class="sort-icon"
              />
            </button>
          </th>
          <th
            v-for="h in heads"
            :key="h.sort"
            scope="col"
            :aria-sort="ariaSort(h.sort)"
          >
            <span class="inline-flex items-center gap-1">
              <StampInfo
                v-if="h.note"
                :label="`About ${h.label}`"
                :title="`${h.label}, ${period}`"
                :note="h.note"
                :stamps="[{ asOf: data?.as_of, source: 'LDA quarterly reports' }]"
              />
              <button
                type="button"
                class="sort-btn"
                @click="setSort(h.sort)"
              >
                {{ h.label }}<UIcon
                  name="i-lucide-chevron-down"
                  class="sort-icon"
                />
              </button>
            </span>
          </th>
          <th
            scope="col"
            class="th-issues"
          >
            <span class="inline-flex items-center gap-1">
              <StampInfo
                label="About issue areas"
                note="General issue areas on the reports, the ones on most reports first. Reports give one amount for everything, so amounts are not split by issue."
              />
              Issue areas
            </span>
          </th>
        </tr>
      </thead>

      <tbody v-if="data && !total">
        <tr class="empty-r">
          <td
            :colspan="heads.length + 2"
            class="py-7 text-center! text-muted"
          >
            No matches
          </td>
        </tr>
      </tbody>

      <tbody v-else-if="data?.view === 'firms'">
        <tr
          v-for="r in data.firms"
          :key="r.registrant_id"
        >
          <td class="c-name">
            <div class="flex min-w-0 items-center gap-3 text-left">
              <span
                class="grid size-10 shrink-0 place-items-center rounded-lg bg-inverted text-xs font-semibold tracking-[0.02em] text-inverted"
                aria-hidden="true"
              >{{ initialsOf(r.name) }}</span>
              <div class="min-w-0">
                <NuxtLink
                  v-if="r.slug"
                  :to="{ path: `/lobbying/firms/${r.slug}`, query: linkQuery }"
                  class="line-clamp-2 text-[15px] leading-snug font-semibold text-default no-underline hover:underline"
                >
                  {{ filerName(r.name) }}
                </NuxtLink>
                <span
                  v-else
                  class="line-clamp-2 text-[15px] leading-snug font-semibold"
                >{{ filerName(r.name) }}</span>
                <small
                  v-if="data.sample"
                  class="mt-0.5 block truncate text-xs text-muted"
                >{{ r.slug ? 'All its clients' : 'Sample clients only' }}</small>
              </div>
            </div>
          </td>
          <td
            class="fig"
            :class="{ 'fig-shown': shown === 'income' }"
            data-l="Income"
          >
            <DirectoryStampButton
              v-if="r.income"
              :label="`${filerName(r.name)}, income, ${lobbyAmountText(r.income.amount)}`"
              :title="filerName(r.name)"
              :rows="[{ label: data.sample && !r.slug ? 'Income, sample clients' : 'Income', value: lobbyAmountText(r.income.amount), stamp: amountStampText(r.income) }]"
            >
              {{ r.income.amount === null ? '—' : formatUsd(r.income.amount) }}
            </DirectoryStampButton>
          </td>
          <td
            class="fig"
            :class="{ 'fig-shown': shown === 'clients' }"
            data-l="Clients"
          >
            {{ r.clients.toLocaleString('en-US') }}
          </td>
          <td class="fig issues-cell">
            <LobbyIssueChips
              :named="named(r.issue_codes)"
              :others="others(r.issue_codes)"
            />
          </td>
        </tr>
      </tbody>

      <tbody v-else>
        <tr
          v-for="r in data?.organizations ?? []"
          :key="r.slug"
        >
          <td class="c-name">
            <div class="flex min-w-0 items-center gap-3 text-left">
              <span
                class="grid size-10 shrink-0 place-items-center rounded-lg bg-inverted text-xs font-semibold tracking-[0.02em] text-inverted"
                aria-hidden="true"
              >{{ initialsOf(r.name) }}</span>
              <div class="min-w-0">
                <NuxtLink
                  :to="{ path: `/lobbying/${r.slug}`, query: linkQuery }"
                  class="line-clamp-2 text-[15px] leading-snug font-semibold text-default no-underline hover:underline"
                >
                  {{ r.name }}
                </NuxtLink>
                <small
                  v-if="r.own?.replaced"
                  class="mt-0.5 block text-xs text-muted"
                >Amended from {{ lobbyAmountText(r.own.replaced.amount) }}</small>
              </div>
            </div>
          </td>
          <td
            class="fig"
            :class="{ 'fig-shown': shown === 'own' }"
            data-l="Own expenses"
          >
            <DirectoryStampButton
              v-if="r.own"
              :label="`${r.name}, own expenses, ${lobbyAmountText(r.own.amount)}`"
              :title="r.name"
              :rows="ownStamps(r)"
            >
              {{ r.own.amount === null ? '—' : formatUsd(r.own.amount) }}
            </DirectoryStampButton>
            <span
              v-else
              class="text-muted"
            >—</span>
          </td>
          <td
            class="fig"
            :class="{ 'fig-shown': shown === 'firms_paid' }"
            data-l="Paid to firms"
          >
            <DirectoryStampButton
              v-if="r.firms_paid"
              :label="`${r.name}, paid to firms, ${lobbyAmountText(r.firms_paid.amount)}`"
              :title="r.name"
              :rows="[{ label: 'Paid to firms', value: lobbyAmountText(r.firms_paid.amount), stamp: amountStampText(r.firms_paid) }]"
            >
              {{ r.firms_paid.amount === null ? '—' : formatUsd(r.firms_paid.amount) }}
            </DirectoryStampButton>
            <span
              v-else
              class="text-muted"
            ><span aria-hidden="true">—</span><span class="sr-only">No firms on file</span></span>
          </td>
          <td
            class="fig"
            :class="{ 'fig-shown': shown === 'firms' }"
            data-l="Firms"
          >
            {{ r.firms || '—' }}
          </td>
          <td class="fig issues-cell">
            <LobbyIssueChips
              :named="named(r.issue_codes)"
              :others="others(r.issue_codes)"
              :more="!r.issues_complete"
            />
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.dir { border-collapse: separate; border-spacing: 0; }
.dir th { padding: 10px 16px; text-align: right; font-size: 12px; font-weight: 600; color: var(--pt-ink-3); border-bottom: 1px solid var(--pt-rule); white-space: nowrap; }
.dir th.th-name { text-align: left; }
.dir td { padding: 10px 16px; text-align: right; vertical-align: middle; border-top: 1px solid var(--pt-rule); }
.dir tbody tr:first-child td { border-top: 0; }
.dir td.c-name { text-align: left; max-width: 24rem; }

.sort-btn { display: inline-flex; align-items: center; gap: 4px; padding: 2px 0; font: inherit; color: inherit; cursor: pointer; white-space: nowrap; }
.sort-icon { width: 12px; height: 12px; opacity: 0; }
/* Number columns: the arrow goes before the label, so the label lines up with the figures. */
.dir th:not(.th-name) .sort-btn { flex-direction: row-reverse; }
th[aria-sort] .sort-btn { color: var(--pt-ink); }
th[aria-sort] .sort-icon { opacity: 1; }
th[aria-sort="ascending"] .sort-icon { transform: rotate(180deg); }
@media (prefers-reduced-motion: no-preference) {
  .sort-btn { transition: color var(--pt-duration-fade); }
}
@media (max-width: 1100px) {
  .dir .th-issues, .dir td.issues-cell { display: none; }
}

/* Phones: the bar scrolls sideways; each row shows the name and the sorted figure only. */
@media (max-width: 760px) {
  .controls { width: 100%; overflow-x: auto; scrollbar-width: none; }
  .controls::-webkit-scrollbar { display: none; }
  .dir thead { display: none; }
  .dir, .dir tbody { display: block; }
  .dir tr { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 12px; padding: 10px 14px; border-top: 1px solid var(--pt-rule); }
  .dir tbody tr:first-child { border-top: 0; }
  .dir td { padding: 0; border: 0; }
  .dir td.fig { display: none; }
  .dir td.fig.fig-shown { display: block; }
  .dir td.fig.fig-shown::before { content: attr(data-l); display: block; margin-bottom: 2px; font-size: 11px; font-weight: 500; color: var(--pt-ink-3); }
  .dir tr.empty-r { display: block; }
}
</style>
