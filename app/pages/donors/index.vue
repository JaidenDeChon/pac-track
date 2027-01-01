<script setup lang="ts">
/*
 * Donors directory (draft for review; notes in docs/design-drafts/donors.md). Committees that gave
 * to candidates or spent on them, one row each, biggest giving first. Title with the period switch,
 * then the name filter on the left and the filter and sort dropdowns at the top right of the content
 * (the maintainer's pattern for list pages), and a table that loads 50 rows at a time.
 * Every choice lives in the URL (kind, state, q, sort, dir, cycle). Individual donors are not listed.
 */
import type { DonorDirectoryResult, DonorDirectoryRow, DonorKind } from '#shared/types/donor'
import {
  DEFAULT_DONOR_QUERY, DONOR_KINDS, DONOR_PAGE_SIZE, defaultDonorDesc, donorQueryToRoute, hasDonorFilters, parseDonorQuery,
  type DonorQuery, type DonorSort
} from '#shared/utils/donors'
import { CURRENT_CYCLE, parseCycle } from '#shared/utils/period'
import { exportPage } from '~/utils/exports/common'
import { donorsDirectoryFiles } from '~/utils/exports/directories'
import { formatStamp, formatUsd } from '~/utils/format'
import { DONOR_KIND_LABELS } from '~/utils/donor'
import { committeeTypeLabel, compactUsd, formatShare } from '~/utils/money'
import { initialsOf, titleCaseName } from '~/utils/record'
import { STATE_NAMES } from '~/utils/states'

useSeoMeta({ title: 'Donors', description: 'PACs, party committees and other committees: what each gave to candidates and spent for or against them, with FEC filing IDs.' })

const route = useRoute()
const router = useRouter()
const { settings } = useSettings()

const q = computed(() => parseDonorQuery(route.query))
const cycle = computed<number | null>(() => route.query.cycle === undefined
  ? (settings.value.period === 'career' ? null : CURRENT_CYCLE)
  : parseCycle(route.query.cycle))
const periodLabel = computed(() => cycle.value === null ? 'Career' : String(cycle.value))

function routeQuery(next: DonorQuery, nextCycle: number | null) {
  const out: Record<string, string> = donorQueryToRoute(next)
  if (route.query.cycle !== undefined || nextCycle !== cycle.value) out.cycle = nextCycle === null ? 'career' : String(nextCycle)
  return out
}
const update = (patch: Partial<DonorQuery>) => router.replace({ query: routeQuery({ ...q.value, ...patch }, cycle.value) })
const setCycle = (next: number | null) => router.replace({ query: { ...donorQueryToRoute(q.value), cycle: next === null ? 'career' : String(next) } })
const setSort = (sort: DonorSort) => update(sort === q.value.sort ? { desc: !q.value.desc } : { sort, desc: defaultDonorDesc(sort) })
const clearFilters = () => update({ ...DEFAULT_DONOR_QUERY, sort: q.value.sort, desc: q.value.desc })

// The name filter writes to the URL a moment after typing stops.
const search = ref(q.value.q)
watch(() => q.value.q, v => (search.value = v))
let timer: ReturnType<typeof setTimeout> | undefined
watch(search, (v) => {
  clearTimeout(timer)
  timer = setTimeout(() => {
    if (v.trim() !== q.value.q) update({ q: v.trim() })
  }, 300)
})

const apiQuery = computed(() => ({ ...donorQueryToRoute(q.value), cycle: cycle.value === null ? 'career' : String(cycle.value) }))
const { data, status, error, refresh } = await useFetch<DonorDirectoryResult>('/api/donors', { query: apiQuery })

const more = ref<DonorDirectoryRow[]>([])
const loadingMore = ref(false)
watch(apiQuery, () => (more.value = []))
const rows = computed(() => [...(data.value?.rows ?? []), ...more.value])
const total = computed(() => data.value?.total ?? 0)
const siteUrl = useSiteUrl()
const files = computed(() => donorsDirectoryFiles(
  exportPage(siteUrl, '/donors', apiQuery.value, 'donors'),
  total.value,
  (offset, limit) => $fetch<DonorDirectoryResult>('/api/donors', { query: { ...apiQuery.value, offset, limit } })
))

async function showMore() {
  loadingMore.value = true
  try {
    const page = await $fetch<DonorDirectoryResult>('/api/donors', { query: { ...apiQuery.value, offset: rows.value.length } })
    more.value = [...more.value, ...page.rows]
  } finally {
    loadingMore.value = false
  }
}

const kindItems = computed(() => [
  { label: 'All committees', value: 'all' },
  ...DONOR_KINDS.filter(k => (data.value?.kinds[k] ?? 0) > 0 || q.value.kind === k)
    .map(k => ({ label: `${DONOR_KIND_LABELS[k]} (${(data.value?.kinds[k] ?? 0).toLocaleString('en-US')})`, value: k }))
])
const stateItems = [{ label: 'Registered anywhere', value: 'all' }, ...Object.entries(STATE_NAMES).slice(0, 51).map(([code, name]) => ({ label: name, value: code }))]
const SORT_OPTIONS: { label: string, value: DonorSort }[] = [
  { label: 'Biggest giving first', value: 'direct' },
  { label: 'Spent supporting', value: 'supports' },
  { label: 'Spent opposing', value: 'opposes' },
  { label: 'Number of candidates', value: 'recipients' },
  { label: 'Name', value: 'name' }
]
const show = computed<'direct' | 'outside' | 'split'>(() => q.value.sort === 'supports' || q.value.sort === 'opposes' ? 'outside' : 'direct')

function ariaSort(column: 'name' | 'direct' | 'recipients' | 'outside'): 'ascending' | 'descending' | undefined {
  const s = q.value.sort
  const on = column === 'outside' ? s === 'supports' || s === 'opposes' : s === column
  if (!on) return undefined
  return q.value.desc ? 'descending' : 'ascending'
}

const directStamp = (r: DonorDirectoryRow) => r.direct_as_of && r.direct_filing_id ? formatStamp(r.direct_as_of, `FEC filing ${r.direct_filing_id}`) : ''
const outsideStamp = (r: DonorDirectoryRow) => r.outside_as_of && r.outside_filing_id ? formatStamp(r.outside_as_of, `FEC filing ${r.outside_filing_id}`) : ''
const split = (r: DonorDirectoryRow) => {
  const whole = r.to_dem + r.to_rep + r.to_other
  return [
    { key: 'dem', letter: 'D', name: 'Democratic', amount: r.to_dem },
    { key: 'rep', letter: 'R', name: 'Republican', amount: r.to_rep },
    { key: 'oth', letter: 'I', name: 'Other and independent', amount: r.to_other }
  ].filter(p => p.amount > 0).map(p => ({ ...p, share: formatShare(p.amount, whole) }))
}
const subline = (r: DonorDirectoryRow) => [
  r.connected_org && r.connected_org.trim().toUpperCase() !== 'NONE' ? titleCaseName(r.connected_org) : committeeTypeLabel(r.committee_type),
  r.state ? r.state.toUpperCase() : null
].filter(Boolean).join(' · ')
</script>

<!-- Classes from this file's scoped <style>, which the Tailwind class check cannot see. -->
<!-- eslint-disable better-tailwindcss/no-unknown-classes -->
<template>
  <div>
    <PageHeader
      title="Donors"
      eyebrow="PACs and other committees"
    >
      <UFieldGroup aria-label="Period">
        <UButton
          :label="String(CURRENT_CYCLE)"
          :color="cycle !== null ? 'primary' : 'neutral'"
          :variant="cycle !== null ? 'solid' : 'outline'"
          :aria-pressed="cycle !== null"
          @click="setCycle(CURRENT_CYCLE)"
        />
        <UButton
          label="Career"
          :color="cycle === null ? 'primary' : 'neutral'"
          :variant="cycle === null ? 'solid' : 'outline'"
          :aria-pressed="cycle === null"
          @click="setCycle(null)"
        />
      </UFieldGroup>
    </PageHeader>

    <div class="flex flex-wrap items-center justify-between gap-2">
      <UInput
        v-model="search"
        icon="i-lucide-search"
        placeholder="Filter by name or FEC ID"
        aria-label="Filter committees by name or FEC ID"
        class="w-full sm:w-64"
      />
      <div
        class="controls flex items-center gap-1.5"
        role="group"
        aria-label="Filter and sort"
      >
        <USelect
          :model-value="q.kind ?? 'all'"
          :items="kindItems"
          aria-label="Kind of committee"
          icon="i-lucide-filter"
          class="w-56 shrink-0"
          @update:model-value="v => update({ kind: v === 'all' ? null : v as DonorKind })"
        />
        <USelect
          :model-value="q.state ?? 'all'"
          :items="stateItems"
          aria-label="Registered state"
          class="w-44 shrink-0"
          @update:model-value="v => update({ state: v === 'all' ? null : String(v) })"
        />
        <USelect
          :model-value="q.sort"
          :items="SORT_OPTIONS"
          aria-label="Sort by"
          icon="i-lucide-arrow-down-up"
          class="w-52 shrink-0"
          @update:model-value="v => update({ sort: v as DonorSort, desc: defaultDonorDesc(v as DonorSort) })"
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
      <span aria-live="polite">{{ total.toLocaleString('en-US') }} {{ total === 1 ? 'committee' : 'committees' }}</span>
      <UButton
        v-if="hasDonorFilters(q)"
        label="Clear filters"
        color="neutral"
        variant="link"
        size="sm"
        @click="clearFilters"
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
      <p>The directory could not be loaded.</p>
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
      :class="{ 'opacity-60': status === 'pending' && data }"
      :aria-busy="status === 'pending'"
    >
      <thead>
        <tr>
          <th
            scope="col"
            class="text-left"
            :aria-sort="ariaSort('name')"
          >
            <button
              type="button"
              class="sort-btn"
              @click="setSort('name')"
            >
              Committee<UIcon
                name="i-lucide-chevron-down"
                class="sort-icon"
              />
            </button>
          </th>
          <th
            scope="col"
            :aria-sort="ariaSort('direct')"
          >
            <button
              type="button"
              class="sort-btn"
              @click="setSort('direct')"
            >
              To candidates<UIcon
                name="i-lucide-chevron-down"
                class="sort-icon"
              />
            </button>
            <StampInfo
              :label="`About To candidates, ${periodLabel}`"
              :title="`To candidates, ${periodLabel}`"
              note="Direct contributions to candidates' committees, net of refunds. A campaign's transfers to its own candidate are not counted."
              :stamps="[{ asOf: data?.as_of, source: 'FEC bulk file pas2' }]"
            />
          </th>
          <th
            scope="col"
            :aria-sort="ariaSort('recipients')"
          >
            <button
              type="button"
              class="sort-btn"
              @click="setSort('recipients')"
            >
              Candidates<UIcon
                name="i-lucide-chevron-down"
                class="sort-icon"
              />
            </button>
          </th>
          <th
            scope="col"
            class="th-split"
          >
            Recipients by party
            <StampInfo
              label="About recipients by party"
              title="Recipients by party"
              note="Share of direct contributions to candidates, by the party each candidate ran under in the period. Outside spending is not included."
            />
          </th>
          <th
            scope="col"
            :aria-sort="ariaSort('outside')"
          >
            <button
              type="button"
              class="sort-btn"
              @click="setSort(q.sort === 'supports' ? 'opposes' : 'supports')"
            >
              Outside spending<UIcon
                name="i-lucide-chevron-down"
                class="sort-icon"
              />
            </button>
            <StampInfo
              :label="`About outside spending, ${periodLabel}`"
              :title="`Outside spending, ${periodLabel}`"
              note="Independent expenditures supporting (✓) or opposing (✕) candidates. Two amounts, never added together or to contributions."
              :stamps="[{ asOf: data?.as_of, source: 'FEC 24- and 48-hour reports' }]"
            />
          </th>
        </tr>
      </thead>

      <tbody v-if="status === 'pending' && !data">
        <tr
          v-for="n in 8"
          :key="n"
        >
          <td>
            <div class="flex items-center gap-3">
              <USkeleton class="size-10 rounded-lg" />
              <div class="space-y-1.5">
                <USkeleton class="h-4 w-48" />
                <USkeleton class="h-3 w-32" />
              </div>
            </div>
          </td>
          <td
            v-for="c in 4"
            :key="c"
            class="fig"
          >
            <USkeleton class="ml-auto h-4 w-20" />
          </td>
        </tr>
      </tbody>

      <tbody v-else-if="!rows.length">
        <tr class="empty-r">
          <td
            colspan="5"
            class="py-7 text-center! text-muted"
          >
            No matches
          </td>
        </tr>
      </tbody>

      <tbody v-else>
        <tr
          v-for="r in rows"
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
                  :to="{ path: `/donors/${r.slug}`, query: route.query.cycle ? { cycle: route.query.cycle } : undefined }"
                  class="line-clamp-2 text-[15px] leading-snug font-semibold text-default no-underline hover:underline"
                >
                  {{ titleCaseName(r.name) }}
                </NuxtLink>
                <small class="mt-0.5 block truncate text-xs text-muted">{{ subline(r) }}</small>
              </div>
            </div>
          </td>
          <td
            class="fig"
            :class="{ 'fig-shown': show === 'direct' }"
            data-l="To candidates"
          >
            <span
              v-if="r.direct_as_of"
              :title="directStamp(r)"
            >{{ formatUsd(r.direct) }}</span>
            <span
              v-else
              class="text-muted"
            ><span aria-hidden="true">—</span><span class="sr-only">None on file</span></span>
          </td>
          <td class="fig">
            {{ r.recipients ? r.recipients.toLocaleString('en-US') : '—' }}
          </td>
          <td class="fig split-cell">
            <div
              v-if="split(r).length"
              class="flex flex-wrap justify-end gap-1"
            >
              <span
                v-for="p in split(r)"
                :key="p.key"
                :class="`p-${p.key}`"
                class="inline-flex items-center gap-1 rounded-full bg-(--party-tint) py-0.5 pr-1.5 pl-0.5 text-[11px] font-semibold"
                :aria-label="`${p.name}: ${p.share}`"
              >
                <b
                  class="inline-grid size-4 place-items-center rounded-full bg-(--party) text-[10px] text-(--pt-surface)"
                  aria-hidden="true"
                >{{ p.letter }}</b>{{ p.share.replace('.0%', '%') }}
              </span>
            </div>
            <span
              v-else
              class="text-muted"
            >—</span>
          </td>
          <td
            class="fig"
            :class="{ 'fig-shown': show === 'outside' }"
            data-l="Outside spending"
          >
            <div
              v-if="r.supports || r.opposes"
              class="grid justify-items-end gap-1 text-[13px]"
              :title="outsideStamp(r)"
            >
              <span class="inline-flex items-center gap-1">
                <UIcon
                  name="i-lucide-circle-check"
                  class="size-3.5 text-success"
                />{{ compactUsd(r.supports) }}
              </span>
              <span class="inline-flex items-center gap-1">
                <UIcon
                  name="i-lucide-circle-x"
                  class="size-3.5 text-error"
                />{{ compactUsd(r.opposes) }}
              </span>
            </div>
            <span
              v-else
              class="text-muted"
            ><span aria-hidden="true">—</span><span class="sr-only">None on file</span></span>
          </td>
        </tr>
      </tbody>
    </table>

    <div
      v-if="!error && rows.length < total"
      class="mt-4 flex justify-center"
    >
      <UButton
        :label="`Show ${Math.min(DONOR_PAGE_SIZE, total - rows.length)} more`"
        color="neutral"
        variant="outline"
        :loading="loadingMore"
        @click="showMore"
      />
    </div>
  </div>
</template>

<style scoped>
.dir { border-collapse: separate; border-spacing: 0; }
.dir th { padding: 10px 16px; text-align: right; font-size: 12px; font-weight: 600; color: var(--pt-ink-3); border-bottom: 1px solid var(--pt-rule); white-space: nowrap; }
.dir td { padding: 10px 16px; text-align: right; vertical-align: middle; border-top: 1px solid var(--pt-rule); }
.dir tbody tr:first-child td { border-top: 0; }
.dir td.c-name { text-align: left; max-width: 26rem; }

.sort-btn { display: inline-flex; align-items: center; gap: 4px; padding: 2px 0; font: inherit; color: inherit; cursor: pointer; white-space: nowrap; }
.sort-icon { width: 12px; height: 12px; opacity: 0; }
th[aria-sort] .sort-btn { color: var(--pt-ink); }
th[aria-sort] .sort-icon { opacity: 1; }
th[aria-sort="ascending"] .sort-icon { transform: rotate(180deg); }
@media (prefers-reduced-motion: no-preference) {
  .sort-btn { transition: color var(--pt-duration-fade); }
}
@media (max-width: 900px) {
  .dir .th-split, .dir td.split-cell { display: none; }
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
