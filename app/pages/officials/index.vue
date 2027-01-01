<script setup lang="ts">
/*
 * Officials & Candidates directory. Mockup: docs/design/mockups/officials.html; DESIGN.md, Officials directory.
 * Every choice lives in the URL (state, party, chamber, status, ballot, sort, dir, cycle).
 */
import type { DirectoryResult, DirectoryRow } from '#shared/types/directory'
import {
  DEFAULT_DIRECTORY_QUERY, DIRECTORY_PAGE_SIZE, defaultDesc, directoryQueryToRoute, hasDirectoryFilters, parseDirectoryQuery,
  type DirectoryQuery, type DirectorySort, type PartyGroup
} from '#shared/utils/directory'
import { CURRENT_CYCLE, parseCycle } from '#shared/utils/period'
import { formatStamp, formatUsd } from '~/utils/format'

useSeoMeta({ title: 'Officials & Candidates' })

const route = useRoute()
const router = useRouter()
const { settings } = useSettings()

const q = computed(() => parseDirectoryQuery(route.query))
// No cycle in the URL: the reader's default period from /settings.
const cycle = computed<number | null>(() => route.query.cycle === undefined
  ? (settings.value.period === 'career' ? null : CURRENT_CYCLE)
  : parseCycle(route.query.cycle))
const periodLabel = computed(() => cycle.value === null ? 'Career' : String(cycle.value))

function routeQuery(next: DirectoryQuery, nextCycle: number | null) {
  const out: Record<string, string> = directoryQueryToRoute(next)
  if (route.query.cycle !== undefined || nextCycle !== cycle.value) out.cycle = nextCycle === null ? 'career' : String(nextCycle)
  return out
}

function update(patch: Partial<DirectoryQuery>) {
  router.replace({ query: routeQuery({ ...q.value, ...patch }, cycle.value) })
}

function setCycle(next: number | null) {
  router.replace({ query: { ...directoryQueryToRoute(q.value), cycle: next === null ? 'career' : String(next) } })
}

function setSort(sort: DirectorySort) {
  update(sort === q.value.sort ? { desc: !q.value.desc } : { sort, desc: defaultDesc(sort) })
}

function toggleParty(p: PartyGroup) {
  const on = q.value.party.includes(p)
  update({ party: on ? q.value.party.filter(x => x !== p) : [...q.value.party, p] })
}

function clearFilters() {
  update({ ...DEFAULT_DIRECTORY_QUERY, party: [], sort: q.value.sort, desc: q.value.desc })
}

const apiQuery = computed(() => ({ ...directoryQueryToRoute(q.value), cycle: cycle.value === null ? 'career' : String(cycle.value) }))
const { data, status, error, refresh } = await useFetch<DirectoryResult>('/api/officials', { query: apiQuery })

// Rows past the first page, loaded with "Show more". Any change of view starts over.
const more = ref<DirectoryRow[]>([])
const loadingMore = ref(false)
watch(apiQuery, () => {
  more.value = []
})
const rows = computed(() => [...(data.value?.rows ?? []), ...more.value])
const total = computed(() => data.value?.total ?? 0)

async function showMore() {
  loadingMore.value = true
  try {
    const page = await $fetch<DirectoryResult>('/api/officials', { query: { ...apiQuery.value, offset: rows.value.length } })
    more.value = [...more.value, ...page.rows]
  } finally {
    loadingMore.value = false
  }
}

// Sorting by state groups rows under a header for each state.
const grouped = computed(() => q.value.sort === 'state')
const show = computed(() => shownColumn(q.value.sort))

const stateItems = [{ label: 'All states', value: 'all' }, ...STATES.map(s => ({ label: s.name, value: s.code }))]
const statusItems = [
  { label: 'Any status', value: 'all' },
  { label: 'Incumbents', value: 'incumbent' },
  { label: 'Challengers', value: 'challenger' },
  { label: 'Former', value: 'former' }
]
const parties: { value: PartyGroup, letter: string, label: string, name: string }[] = [
  { value: 'dem', letter: 'D', label: 'Democratic', name: 'Democratic' },
  { value: 'rep', letter: 'R', label: 'Republican', name: 'Republican' },
  { value: 'oth', letter: 'I', label: 'Other', name: 'Independent and other' }
]
const chambers = [
  { value: null, label: 'All' },
  { value: 'house', label: 'House' },
  { value: 'senate', label: 'Senate' }
] as const

function ariaSort(column: 'name' | 'pacs' | 'individuals' | 'outside' | 'votes'): 'ascending' | 'descending' | undefined {
  const s = q.value.sort
  const on = column === 'outside'
    ? s === 'outside-for' || s === 'outside-against'
    : s === ({ name: 'name', pacs: 'pacs', individuals: 'individuals', votes: 'votes-with-party' } as const)[column]
  if (!on) return undefined
  return q.value.desc ? 'descending' : 'ascending'
}

const usd = (n: number | null) => n === null ? null : formatUsd(n)
const directStamp = (r: DirectoryRow) => r.direct_as_of && r.direct_filing_id
  ? formatStamp(r.direct_as_of, `FEC filing ${r.direct_filing_id}`)
  : ''
const outsideStamp = (r: DirectoryRow) => r.outside_as_of && r.outside_filing_id
  ? formatStamp(r.outside_as_of, `FEC filing ${r.outside_filing_id}`)
  : ''
const votesStamp = (r: DirectoryRow) => r.votes_as_of
  ? formatStamp(r.votes_as_of, `${(r.votes_cast ?? 0).toLocaleString('en-US')} roll calls`)
  : ''
const caucusNote = (r: DirectoryRow) => `Votes with ${partyLabel(r.votes_compared_party).name} caucus`
const statusText = (r: DirectoryRow) => q.value.sort === 'years' && r.first_term_on
  ? `Since ${r.first_term_on.slice(0, 4)}`
  : DIRECTORY_STATUS_LABELS[r.status]
const isGroupStart = (i: number) => grouped.value && (i === 0 || rows.value[i - 1]!.state !== rows.value[i]!.state)
</script>

<template>
  <div class="@container">
    <PageHeader
      title="Officials & Candidates"
      eyebrow="U.S. Congress"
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

    <div
      class="filters flex flex-wrap items-center gap-2 rounded-md border border-default bg-default px-3 py-2.5"
      role="group"
      aria-label="Filters"
    >
      <USelect
        :model-value="q.state ?? 'all'"
        :items="stateItems"
        aria-label="State"
        class="w-40 shrink-0"
        @update:model-value="v => update({ state: v === 'all' ? null : String(v) })"
      />
      <span
        class="w-px self-stretch bg-accented"
        aria-hidden="true"
      />
      <button
        v-for="p in parties"
        :key="p.value"
        type="button"
        :class="`p-${p.value}`"
        class="party-toggle flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-default py-0.5 pr-2.5 pl-0.5 text-xs font-semibold text-toned transition-colors"
        :aria-pressed="q.party.includes(p.value)"
        :aria-label="p.name"
        @click="toggleParty(p.value)"
      >
        <b class="grid size-5.5 place-items-center rounded-full bg-elevated text-[11px]">{{ p.letter }}</b>{{ p.label }}
      </button>
      <span
        class="w-px self-stretch bg-accented"
        aria-hidden="true"
      />
      <UFieldGroup
        aria-label="Chamber"
        class="shrink-0"
      >
        <UButton
          v-for="c in chambers"
          :key="c.label"
          :label="c.label"
          size="sm"
          :color="q.chamber === c.value ? 'primary' : 'neutral'"
          :variant="q.chamber === c.value ? 'solid' : 'outline'"
          :aria-pressed="q.chamber === c.value"
          @click="update({ chamber: c.value })"
        />
      </UFieldGroup>
      <USelect
        :model-value="q.status ?? 'all'"
        :items="statusItems"
        aria-label="Status"
        class="w-36 shrink-0"
        @update:model-value="v => update({ status: v === 'all' ? null : v as DirectoryQuery['status'] })"
      />
      <UButton
        :label="`On ${CURRENT_CYCLE} ballot`"
        size="sm"
        class="shrink-0 rounded-full"
        :color="q.ballot ? 'primary' : 'neutral'"
        :variant="q.ballot ? 'solid' : 'outline'"
        :aria-pressed="q.ballot"
        @click="update({ ballot: !q.ballot })"
      />
    </div>

    <div class="mx-0.5 mt-4 mb-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 text-sm text-muted">
      <div class="flex items-center gap-2">
        <span aria-live="polite">{{ total.toLocaleString('en-US') }} {{ total === 1 ? 'person' : 'people' }}</span>
        <UButton
          v-if="hasDirectoryFilters(q)"
          label="Clear filters"
          color="neutral"
          variant="link"
          size="sm"
          @click="clearFilters"
        />
      </div>
      <div class="flex items-center gap-1.5">
        <USelect
          :model-value="q.sort"
          :items="SORT_OPTIONS"
          aria-label="Sort by"
          class="w-52"
          @update:model-value="v => update({ sort: v as DirectorySort, desc: defaultDesc(v as DirectorySort) })"
        />
        <UButton
          :icon="q.desc ? 'i-lucide-arrow-down-wide-narrow' : 'i-lucide-arrow-up-narrow-wide'"
          color="neutral"
          variant="outline"
          :aria-label="q.desc ? 'Sorted high to low' : 'Sorted low to high'"
          @click="update({ desc: !q.desc })"
        />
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
              Name<UIcon
                name="i-lucide-chevron-down"
                class="sort-icon"
              />
            </button>
          </th>
          <th
            scope="col"
            :aria-sort="ariaSort('pacs')"
          >
            <div class="flex items-center justify-end @4xl:whitespace-nowrap">
              <button
                type="button"
                class="sort-btn"
                @click="setSort('pacs')"
              >
                From PACs<UIcon
                  name="i-lucide-chevron-down"
                  class="sort-icon"
                />
              </button>
              <DirectoryInfoButton
                :title="`From PACs, ${periodLabel}`"
                text="Direct contributions from PACs and party committees to the campaign."
                source="FEC Schedule A"
              />
            </div>
          </th>
          <th
            scope="col"
            :aria-sort="ariaSort('individuals')"
          >
            <div class="flex items-center justify-end @4xl:whitespace-nowrap">
              <button
                type="button"
                class="sort-btn"
                @click="setSort('individuals')"
              >
                From individuals<UIcon
                  name="i-lucide-chevron-down"
                  class="sort-icon"
                />
              </button>
              <DirectoryInfoButton
                :title="`From individuals, ${periodLabel}`"
                text="Itemized contributions from individuals, not counting those routed through conduits."
                source="FEC Schedule A"
              />
            </div>
          </th>
          <th
            scope="col"
            :aria-sort="ariaSort('outside')"
          >
            <div class="flex items-center justify-end @4xl:whitespace-nowrap">
              <button
                type="button"
                class="sort-btn"
                @click="setSort(q.sort === 'outside-for' ? 'outside-against' : 'outside-for')"
              >
                Outside spending<UIcon
                  name="i-lucide-chevron-down"
                  class="sort-icon"
                />
              </button>
              <DirectoryInfoButton
                :title="`Outside spending, ${periodLabel}`"
                text="Independent expenditures supporting (✓) or opposing (✕) each person. Shown as two amounts."
                source="FEC Schedule E"
              />
            </div>
          </th>
          <th
            scope="col"
            :aria-sort="ariaSort('votes')"
          >
            <div class="flex items-center justify-end @4xl:whitespace-nowrap">
              <button
                type="button"
                class="sort-btn"
                @click="setSort('votes-with-party')"
              >
                Votes with party<UIcon
                  name="i-lucide-chevron-down"
                  class="sort-icon"
                />
              </button>
              <DirectoryInfoButton
                title="Votes with party"
                text="Share of yea and nay roll-call votes cast with a majority of the person's party. An independent is compared with the party they caucus with (*)."
                source="House and Senate roll calls"
              />
            </div>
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
                <USkeleton class="h-4 w-36" />
                <USkeleton class="h-3 w-48" />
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
        <template
          v-for="(r, i) in rows"
          :key="r.slug"
        >
          <tr
            v-if="isGroupStart(i)"
            class="grp"
          >
            <th
              colspan="5"
              scope="colgroup"
            >
              {{ r.state_name }}<span>{{ r.state_count }}</span>
            </th>
          </tr>
          <tr>
            <td class="c-name">
              <div
                :class="`p-${r.party_group}`"
                class="flex min-w-0 items-center gap-3 text-left"
              >
                <span
                  class="grid size-10 shrink-0 place-items-center rounded-lg border-b-3 border-(--party) bg-elevated font-display text-lg text-muted"
                  aria-hidden="true"
                >{{ directoryInitials(r) }}</span>
                <div class="min-w-0">
                  <NuxtLink
                    :to="`/officials/${r.slug}`"
                    class="text-[15px] leading-snug font-semibold text-default no-underline hover:underline"
                  >
                    {{ r.full_name }}
                  </NuxtLink>
                  <small class="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                    <DirectoryPartyChip
                      :party="r.party"
                      :group="r.party_group"
                    />
                    <span>{{ directoryOffice(r) }}</span>
                    <span>· {{ statusText(r) }}</span>
                  </small>
                </div>
              </div>
            </td>

            <td
              class="fig"
              :class="{ 'fig-shown': show === 'pacs' }"
              data-l="From PACs"
            >
              <DirectoryStampButton
                v-if="r.from_pacs !== null"
                :label="`${r.full_name}, from PACs, ${usd(r.from_pacs)}`"
                :title="r.full_name"
                :rows="[{ label: `From PACs, ${periodLabel}`, value: usd(r.from_pacs)!, stamp: directStamp(r) }]"
              >
                {{ usd(r.from_pacs) }}
              </DirectoryStampButton>
              <span
                v-else
                class="text-muted"
              ><span aria-hidden="true">—</span><span class="sr-only">No figure on file</span></span>
            </td>

            <td
              class="fig"
              :class="{ 'fig-shown': show === 'individuals' }"
              data-l="From individuals"
            >
              <DirectoryStampButton
                v-if="r.from_individuals !== null"
                :label="`${r.full_name}, from individuals, ${usd(r.from_individuals)}`"
                :title="r.full_name"
                :rows="[{ label: `From individuals, ${periodLabel}`, value: usd(r.from_individuals)!, stamp: directStamp(r) }]"
              >
                {{ usd(r.from_individuals) }}
              </DirectoryStampButton>
              <span
                v-else
                class="text-muted"
              ><span aria-hidden="true">—</span><span class="sr-only">No figure on file</span></span>
            </td>

            <td
              class="fig"
              :class="{ 'fig-shown': show === 'outside' }"
              data-l="Outside spending"
            >
              <div
                v-if="r.outside_support !== null"
                class="grid justify-items-end gap-1 text-[13px]"
              >
                <DirectoryStampButton
                  v-for="side in (['support', 'oppose'] as const)"
                  :key="side"
                  :label="`${r.full_name}, outside spending ${side === 'support' ? 'supporting' : 'opposing'}, ${usd(side === 'support' ? r.outside_support : r.outside_oppose)}`"
                  :title="r.full_name"
                  :rows="[
                    { label: `Supporting, ${periodLabel}`, value: usd(r.outside_support)!, stamp: outsideStamp(r) },
                    { label: `Opposing, ${periodLabel}`, value: usd(r.outside_oppose)!, stamp: outsideStamp(r) }
                  ]"
                >
                  <UIcon
                    :name="side === 'support' ? 'i-lucide-circle-check' : 'i-lucide-circle-x'"
                    :class="side === 'support' ? 'text-success' : 'text-error'"
                    class="size-3.5"
                  />
                  {{ usd(side === 'support' ? r.outside_support : r.outside_oppose) }}
                </DirectoryStampButton>
              </div>
              <span
                v-else
                class="text-muted"
              ><span aria-hidden="true">—</span><span class="sr-only">No figure on file</span></span>
            </td>

            <td
              class="fig"
              :class="{ 'fig-shown': show === 'votes' }"
              data-l="Votes with party"
            >
              <template v-if="votesWithPartyShare(r) !== null">
                <DirectoryStampButton
                  :label="`${r.full_name}, votes with party, ${votesWithPartyShare(r)}%${r.votes_by_caucus ? `, ${caucusNote(r)}` : ''}`"
                  :title="r.full_name"
                  :rows="[{
                    label: r.votes_by_caucus ? caucusNote(r) : 'Votes with party',
                    value: `${votesWithPartyShare(r)}%`,
                    stamp: votesStamp(r)
                  }]"
                >
                  {{ votesWithPartyShare(r) }}%
                </DirectoryStampButton>
                <UTooltip
                  v-if="r.votes_by_caucus"
                  :text="caucusNote(r)"
                >
                  <span
                    class="ml-0.5 cursor-help font-semibold"
                    aria-hidden="true"
                  >*</span>
                </UTooltip>
                <small class="mt-0.5 block text-xs text-muted">{{ (r.votes_cast ?? 0).toLocaleString('en-US') }} votes</small>
              </template>
              <span
                v-else
                class="text-muted"
              ><span aria-hidden="true">—</span><span class="sr-only">No voting record</span></span>
            </td>
          </tr>
        </template>
      </tbody>
    </table>

    <div
      v-if="!error && rows.length < total"
      class="mt-4 flex justify-center"
    >
      <UButton
        :label="`Show ${Math.min(DIRECTORY_PAGE_SIZE, total - rows.length)} more`"
        color="neutral"
        variant="outline"
        :loading="loadingMore"
        @click="showMore"
      />
    </div>
  </div>
</template>

<style scoped>
.party-toggle[aria-pressed="true"] { background: var(--party-tint); border-color: transparent; color: var(--pt-ink); }
.party-toggle[aria-pressed="true"] b { background: var(--party); color: var(--pt-surface); }

.dir { border-collapse: separate; border-spacing: 0; }
/* Headings stay on one line while the page is wide enough (the 4xl container size) and may wrap
   onto two below that, so the table fits without dropping a column. */
.dir th { padding: 10px 16px; text-align: right; font-size: 12px; font-weight: 600; color: var(--pt-ink-3); border-bottom: 1px solid var(--pt-rule); text-wrap: balance; }
.dir td { padding: 10px 16px; text-align: right; vertical-align: middle; border-top: 1px solid var(--pt-rule); }
.dir tbody tr:first-child td { border-top: 0; }
.dir th:first-child, .dir td.c-name { text-align: left; }
/* The name column takes the room the figures leave, so the table never runs past the page,
   whatever the widest figure. A cell ignores max-width unless it is set this way. */
.dir td.c-name { width: 100%; max-width: 0; }
.dir tr.grp th { padding: 7px 16px; text-align: left; background: var(--pt-surface-2); font-size: 12px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: var(--pt-ink-2); border-bottom: 0; }
.dir tr.grp th span { margin-left: 6px; color: var(--pt-ink-3); font-weight: 600; }
.dir tr.grp + tr td { border-top: 0; }

.sort-btn { display: inline-flex; align-items: center; gap: 4px; padding: 2px 0; font: inherit; color: inherit; text-align: inherit; cursor: pointer; }
.sort-icon { width: 12px; height: 12px; opacity: 0; }
th[aria-sort] .sort-btn { color: var(--pt-ink); }
th[aria-sort] .sort-icon { opacity: 1; }
th[aria-sort="ascending"] .sort-icon { transform: rotate(180deg); }

@media (prefers-reduced-motion: no-preference) {
  .sort-btn { transition: color var(--pt-duration-fade); }
}

/* Phones: the bar scrolls sideways; each row shows the name and the sorted figure only. */
@media (max-width: 760px) {
  .filters { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; margin-inline: -16px; border-radius: 0; border-inline: 0; padding-inline: 16px; }
  .filters::-webkit-scrollbar { display: none; }
  .dir thead { display: none; }
  .dir, .dir tbody { display: block; }
  .dir tr { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 12px; padding: 10px 14px; border-top: 1px solid var(--pt-rule); }
  .dir tbody tr:first-child, .dir tr.grp + tr { border-top: 0; }
  .dir td { padding: 0; border: 0; }
  .dir td.c-name { width: auto; max-width: none; }
  .dir td.fig { display: none; }
  .dir td.fig.fig-shown { display: block; }
  .dir td.fig.fig-shown::before { content: attr(data-l); display: block; margin-bottom: 2px; font-size: 11px; font-weight: 500; color: var(--pt-ink-3); }
  .dir tr.grp { display: block; padding: 0; }
  .dir tr.grp th { display: block; padding: 7px 14px; }
  .dir tr.empty-r { display: block; }
}
</style>
