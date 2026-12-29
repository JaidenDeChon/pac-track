<script setup lang="ts">
/*
 * Compare page (DESIGN.md, Compare page): two officials or two donors side by side. The comparison
 * lives in the URL (type, a, b, cycle, filings, kind, sort), so a link opens the same one for anyone.
 */
import {
  compareQueryToRoute, DEFAULT_COMPARE_QUERY, parseCompareQuery, type CompareQuery, type CompareType
} from '#shared/utils/compare'
import { CURRENT_CYCLE, parseCycle } from '#shared/utils/period'
import {
  chosenFilings, donorName, donorPeriodNotes, filingOptions, officialPeriodNotes, personName
} from '~/utils/compare'
import { jurisdictionLabel } from '~/utils/record'

const route = useRoute()
const router = useRouter()
const { settings } = useSettings()

const query = computed(() => parseCompareQuery(route.query))
const cycle = computed<number | null>(() => {
  if (route.query.cycle !== undefined) return parseCycle(route.query.cycle)
  return settings.value.period === 'career' ? null : CURRENT_CYCLE
})
const { a, b, pending, refresh } = await useCompareSides(query, cycle)

function show(next: Partial<CompareQuery>, nextCycle = cycle.value) {
  return router.replace({ query: { ...compareQueryToRoute({ ...query.value, ...next }), cycle: String(nextCycle ?? 'career') } })
}
const showType = (type: CompareType) => (type === query.value.type ? undefined : show({ ...DEFAULT_COMPARE_QUERY, type }))
const swap = () => show({ a: query.value.b, b: query.value.a })

const officials = computed(() => a.value.state === 'ready' && b.value.state === 'ready' && a.value.type === 'officials' && b.value.type === 'officials'
  ? { a: a.value.record, b: b.value.record }
  : null)
const donors = computed(() => a.value.state === 'ready' && b.value.state === 'ready' && a.value.type === 'donors' && b.value.type === 'donors'
  ? { a: a.value.profile, b: b.value.profile }
  : null)
const ready = computed(() => Boolean(officials.value || donors.value))
/** Both sides are one person or donor, for example a slug on one side and its FEC ID on the other. */
const same = computed(() => officials.value?.a.person.slug === officials.value?.b.person.slug
  && donors.value?.a.committee.slug === donors.value?.b.committee.slug
  && ready.value)

const filings = computed(() => (officials.value ? chosenFilings(officials.value, query.value.filings) : null))
const agencies = computed(() => (officials.value ? filingOptions(officials.value) : []))
const notes = computed(() => {
  if (officials.value && filings.value) return officialPeriodNotes(officials.value, cycle.value, filings.value)
  return donors.value ? donorPeriodNotes(donors.value, cycle.value) : []
})

const title = computed(() => {
  if (officials.value) return `${personName(officials.value.a)} and ${personName(officials.value.b)} compared`
  if (donors.value) return `${donorName(donors.value.a)} and ${donorName(donors.value.b)} compared`
  return 'Compare'
})
useSeoMeta({
  title,
  description: 'Two officials or two donors side by side: each kind of campaign money on its own line, with data dates and filing IDs.'
})

const TYPES: { value: CompareType, label: string }[] = [
  { value: 'officials', label: 'Officials' },
  { value: 'donors', label: 'Donors' }
]
const PERIODS = [
  { value: CURRENT_CYCLE, label: String(CURRENT_CYCLE) },
  { value: null, label: 'Career' }
]

const COPIED_MS = 2000
const copied = ref(false)
async function share() {
  const url = window.location.href
  try {
    if (navigator.share) return await navigator.share({ title: title.value, url })
    await navigator.clipboard.writeText(url)
    copied.value = true
    setTimeout(() => (copied.value = false), COPIED_MS)
  } catch {
    // Dismissed share sheet or blocked clipboard: nothing to do.
  }
}
</script>

<template>
  <div>
    <PageHeader
      title="Compare"
      eyebrow="Two officials or two donors"
    >
      <div class="flex flex-wrap items-center gap-2">
        <UFieldGroup
          role="group"
          aria-label="What to compare"
        >
          <UButton
            v-for="t in TYPES"
            :key="t.value"
            :label="t.label"
            :color="query.type === t.value ? 'primary' : 'neutral'"
            :variant="query.type === t.value ? 'solid' : 'outline'"
            :aria-pressed="query.type === t.value"
            @click="showType(t.value)"
          />
        </UFieldGroup>
        <UFieldGroup
          role="group"
          aria-label="Period"
        >
          <UButton
            v-for="p in PERIODS"
            :key="p.label"
            :label="p.label"
            :color="cycle === p.value ? 'primary' : 'neutral'"
            :variant="cycle === p.value ? 'solid' : 'outline'"
            :aria-pressed="cycle === p.value"
            @click="show({}, p.value)"
          />
        </UFieldGroup>
        <USelect
          v-if="filings && agencies.length > 1"
          :model-value="filings"
          :items="agencies.map(value => ({ value, label: jurisdictionLabel(value) }))"
          aria-label="Whose filings"
          @update:model-value="value => show({ filings: value })"
        />
        <UButton
          v-if="query.a && query.b"
          :icon="copied ? 'i-lucide-check' : 'i-lucide-share-2'"
          color="neutral"
          variant="ghost"
          square
          :aria-label="copied ? 'Link copied' : 'Share this comparison'"
          :title="copied ? 'Link copied' : 'Share this comparison'"
          @click="share"
        />
      </div>
    </PageHeader>

    <div
      class="relative grid gap-3"
      :class="ready ? 'grid-cols-2' : 'sm:grid-cols-2'"
      :aria-busy="pending"
    >
      <CompareSide
        side="a"
        :type="query.type"
        :loaded="a"
        :taken="query.b"
        :cycle="cycle"
        @pick="slug => show({ a: slug })"
        @retry="refresh"
      />
      <CompareSide
        side="b"
        :type="query.type"
        :loaded="b"
        :taken="query.a"
        :cycle="cycle"
        @pick="slug => show({ b: slug })"
        @retry="refresh"
      />
      <UButton
        v-if="ready"
        icon="i-lucide-arrow-left-right"
        color="neutral"
        variant="outline"
        size="sm"
        square
        class="absolute top-3 left-1/2 -translate-x-1/2 rounded-full"
        aria-label="Swap sides"
        title="Swap sides"
        @click="swap"
      />
    </div>

    <p
      v-if="same"
      class="card mt-4 text-sm"
      role="status"
    >
      Both sides are the same. Change one to compare.
    </p>
    <template v-else>
      <section
        v-if="notes.length"
        class="mt-4 flex gap-3 rounded-md border border-default bg-elevated px-4 py-3 text-sm"
        aria-labelledby="h-periods"
      >
        <UIcon
          name="i-lucide-calendar-range"
          class="mt-0.5 size-4 shrink-0"
          aria-hidden="true"
        />
        <div>
          <h2
            id="h-periods"
            class="font-semibold"
          >
            The two sides cover different periods
          </h2>
          <p
            v-for="note in notes"
            :key="note"
            class="mt-1 text-toned"
          >
            {{ note }}
          </p>
        </div>
      </section>

      <CompareOfficials
        v-if="officials && filings"
        :sides="officials"
        :jurisdiction="filings"
        :cycle="cycle"
        :sort="query.sort"
        @update:sort="sort => show({ sort })"
      />
      <CompareDonors
        v-else-if="donors"
        :sides="donors"
        :cycle="cycle"
        :sort="query.sort"
        :kind="query.kind"
        @update:sort="sort => show({ sort })"
        @update:kind="kind => show({ kind })"
      />
      <p
        v-else
        class="mt-6 text-sm text-muted"
      >
        Choose two {{ query.type === 'officials' ? 'officials or candidates' : 'PACs or other committees' }} to see each kind of money side by side.
      </p>

      <p
        v-if="ready"
        class="mt-6 text-sm text-toned"
      >
        Each amount's data date and filing are in its ⓘ and in the tables. What each kind of money is and how it is counted is on the
        <NuxtLink
          to="/methodology"
          class="underline"
        >methodology</NuxtLink> page.
      </p>
    </template>
  </div>
</template>
