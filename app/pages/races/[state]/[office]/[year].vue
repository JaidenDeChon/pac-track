<script setup lang="ts">
/*
 * Race page (draft for review, docs/design-drafts/races.md): one seat in one election year.
 * Race header and facts, candidate cards side by side (DESIGN.md, Race card), money compared one
 * kind at a time, each campaign's receipts, outside spending, committees that gave to more than one
 * candidate, money from the state, a closer look at one candidate with the officeholder page's own
 * sections, and sources. Every number carries its data date and filing in its ⓘ.
 */
import { raceFiles } from '~/utils/exports/race'
import { DEFAULT_ISSUES } from '~/utils/issues'
import { parseRaceSort, RACE_SORTS, raceTitle, raceYearPath, sortCandidates, splitCandidates, splitFinalists, type RaceSort } from '~/utils/race'
import { partyInfo } from '~/utils/record'
import { raceCard } from '~/utils/shareCards'

const route = useRoute()
const { race: record } = await useRace()
const { settings } = useSettings()

const sort = computed<RaceSort>(() => parseRaceSort(route.query.sort))
function setSort(value: RaceSort) {
  navigateTo({ query: { ...route.query, sort: value === 'raised' ? undefined : value } }, { replace: true })
}
const picked = computed<string | null>({
  get: () => (typeof route.query.pick === 'string' ? route.query.pick : null),
  set: value => navigateTo({ query: { ...route.query, pick: value ?? undefined } }, { replace: true })
})

const sorted = computed(() => (record.value ? sortCandidates(record.value.candidates, sort.value) : []))
const split = computed(() => splitCandidates(sorted.value))
/** Finalists lead when results or ballot data are on file; otherwise one group. */
const finalists = computed(() => splitFinalists(sorted.value).finalists)
const groups = computed(() => {
  // Finalists get a card whether or not money is on file; everyone else needs money on file for a card.
  const others = split.value.withMoney.filter(c => !finalists.value.includes(c))
  if (!finalists.value.length) return [{ key: 'all', label: null as string | null, list: others }]
  return [
    { key: 'finalists', label: 'General election', list: finalists.value },
    ...(others.length ? [{ key: 'others', label: 'Also ran', list: others }] : [])
  ]
})
/** Listed by name under the cards: no money on file and not a finalist. */
const nameOnly = computed(() => split.value.without.filter(c => !finalists.value.includes(c)))
/** Candidates with money, finalists first, in the chosen order: the order the rest of the page follows. */
const ordered = computed(() => groups.value.flatMap(g => g.list))
const issues = computed(() => (settings.value.issues.length ? settings.value.issues : DEFAULT_ISSUES))

const spending = useTemplateRef<{ showAll: () => void }>('spending')

const outputs = usePageOutputs(() => {
  if (!record.value) return null
  const { race } = record.value
  return {
    path: raceYearPath(race, race.year),
    query: {},
    name: `${race.state}-${race.office_slug}-${race.year}`,
    card: raceCard(record.value),
    files: page => raceFiles(page, record.value!)
  }
})

useSeoMeta({
  title: () => (record.value ? `${raceTitle(record.value.race)}, ${record.value.race.year}` : 'Race'),
  description: () => record.value
    ? `${raceTitle(record.value.race)}, ${record.value.race.year}: ${record.value.candidates.length} candidates side by side, campaign money by source and outside spending, with FEC filing IDs and data dates.`
    : undefined
})
</script>

<template>
  <div v-if="record && outputs">
    <RaceHeader
      :record="record"
      :outputs="outputs"
    />
    <RaceOverview
      :record="record"
      @all-spenders="spending?.showAll()"
    />

    <section
      class="mt-10"
      aria-labelledby="h-cands"
    >
      <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2
          id="h-cands"
          class="sec-title"
        >
          Candidates
        </h2>
        <USelect
          :model-value="sort"
          :items="RACE_SORTS"
          value-key="value"
          label-key="label"
          size="sm"
          icon="i-lucide-arrow-down-wide-narrow"
          class="w-52"
          aria-label="Sort candidates"
          @update:model-value="v => setSort(v as RaceSort)"
        />
      </div>
      <template v-if="ordered.length">
        <div
          v-for="g in groups"
          :key="g.key"
          :class="g.key === 'others' ? 'mt-8' : ''"
        >
          <h3
            v-if="g.label"
            class="mb-2 text-xs font-semibold tracking-[0.08em] text-muted uppercase"
          >
            {{ g.label }}
          </h3>
          <div
            class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,250px),1fr))] gap-4 max-sm:-mx-4 max-sm:flex max-sm:snap-x max-sm:snap-mandatory max-sm:scroll-px-4 max-sm:overflow-x-auto max-sm:px-4 max-sm:pb-2"
            role="list"
            :aria-label="g.label ?? 'Candidates'"
          >
            <RaceCard
              v-for="c in g.list"
              :key="c.slug"
              role="listitem"
              class="max-sm:w-[80%] max-sm:shrink-0 max-sm:snap-start"
              :candidate="c"
              :jurisdiction="record.race.jurisdiction"
              :year="record.race.year"
              :issues="issues"
            />
          </div>
        </div>
      </template>
      <p
        v-else
        class="card text-sm text-muted"
      >
        No money on file for any candidate in {{ record.race.year }}.
      </p>
      <div
        v-if="nameOnly.length"
        class="mt-4 text-sm"
      >
        <span class="text-muted">No money on file: </span>
        <template
          v-for="(c, i) in nameOnly"
          :key="c.slug"
        >
          <NuxtLink
            :to="`/officials/${c.slug}`"
            class="underline"
          >{{ c.full_name }}</NuxtLink>
          <span class="text-muted"> ({{ partyInfo(c.party).letter }})</span><span v-if="i < nameOnly.length - 1">, </span>
        </template>
      </div>
    </section>

    <template v-if="ordered.length">
      <RaceMoneyCompare
        :candidates="ordered"
        :jurisdiction="record.race.jurisdiction"
        :year="record.race.year"
      />
      <RaceReceiptDonuts
        :candidates="ordered"
        :year="record.race.year"
      />
      <RaceOutsideSpending
        ref="spending"
        :record="record"
      />
      <RaceSharedPacs :record="record" />
      <RaceHomeState :record="record" />
      <RaceCandidateDetail
        v-model:picked="picked"
        :candidates="ordered"
        :year="record.race.year"
        :jurisdiction="record.race.jurisdiction"
        :state="record.race.state"
      />
    </template>

    <RaceSources :record="record" />
  </div>
</template>
