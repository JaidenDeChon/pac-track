<script setup lang="ts">
/*
 * One candidate up close, picked from the race: the officeholder page's own sections
 * (money at a glance, PAC contributors donut, money by state map, individual donors),
 * read from that candidate's record for the race's year (public.official_record).
 */
import type { OfficialRecordResult, OfficialRecord } from '#shared/types/official'
import type { RaceCandidate } from '#shared/types/race'
import { partyInfo } from '~/utils/record'

const props = defineProps<{
  candidates: RaceCandidate[]
  year: number
  jurisdiction: string
  state: string
}>()

const picked = defineModel<string | null>('picked', { default: null })
const slug = computed(() => picked.value && props.candidates.some(c => c.slug === picked.value) ? picked.value : props.candidates[0]?.slug ?? null)
const candidate = computed(() => props.candidates.find(c => c.slug === slug.value) ?? null)

const { data, status } = await useFetch<OfficialRecordResult>(() => `/api/officials/${slug.value}`, {
  query: { cycle: computed(() => props.year) },
  key: computed(() => `official:${slug.value}:${props.year}`),
  lazy: true,
  immediate: Boolean(slug.value)
})
const record = computed<OfficialRecord | null>(() => (data.value && !('redirect' in data.value) ? data.value : null))
const money = computed(() => record.value?.money.find(m => m.jurisdiction === props.jurisdiction) ?? null)
const pacs = useTemplateRef<{ showBand: (key: string) => void }>('pacs')
</script>

<template>
  <section
    v-if="candidates.length"
    class="mt-12 border-t border-default pt-8"
    aria-labelledby="h-closer"
  >
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2
          id="h-closer"
          class="sec-title"
        >
          A closer look
        </h2>
        <p class="mt-1 text-sm text-muted">
          One candidate's {{ year }} money in detail
        </p>
      </div>
      <NuxtLink
        v-if="candidate"
        :to="`/officials/${candidate.slug}?cycle=${year}`"
        class="inline-flex items-center gap-1 text-sm font-semibold underline"
      >
        Full record for {{ candidate.full_name }}
        <UIcon
          name="i-lucide-arrow-right"
          class="size-4"
          aria-hidden="true"
        />
      </NuxtLink>
    </div>

    <div
      class="sticky top-14 z-10 -mx-1 mt-4 flex gap-1.5 overflow-x-auto bg-(--pt-paper) px-1 py-2 [scrollbar-width:thin]"
      role="radiogroup"
      aria-label="Candidate"
    >
      <button
        v-for="c in candidates"
        :key="c.slug"
        type="button"
        role="radio"
        :aria-checked="c.slug === slug"
        class="inline-flex transition-colors shrink-0 cursor-pointer items-center gap-1.5 rounded-full border py-1 pr-3 pl-1 text-sm font-medium"
        :class="[partyInfo(c.party).cls, c.slug === slug ? 'border-(--pt-ink) bg-(--pt-ink) text-(--pt-surface)' : 'border-default bg-default']"
        @click="picked = c.slug"
      >
        <b
          class="inline-grid size-[20px] place-items-center rounded-full bg-(--party) text-[11px] text-(--pt-surface)"
          aria-hidden="true"
        >{{ partyInfo(c.party).letter }}</b>
        {{ c.full_name }}
      </button>
    </div>

    <div
      v-if="status === 'pending' && !record"
      class="card mt-6 text-sm text-muted"
    >
      Loading…
    </div>
    <template v-else-if="record && money">
      <RecordMoneyAtAGlance
        :record="record"
        :money="money"
      />
      <RecordPacContributors
        ref="pacs"
        :money="money"
      />
      <RecordMoneyByState
        :money="money"
        :home="state"
      />
      <RecordIndividualDonors :money="money" />
    </template>
    <div
      v-else-if="record"
      class="card mt-6 text-sm text-muted"
    >
      No itemized money on file for {{ candidate?.full_name }} in {{ year }}.
    </div>
  </section>
</template>
