<script setup lang="ts">
/*
 * Races index (draft, docs/design-drafts/races.md): every race for a year, grouped by state,
 * Senate first. A state select narrows the list; the choice is written to the URL.
 */
import type { RaceListItem } from '#shared/types/race'
import { CURRENT_CYCLE } from '#shared/utils/period'
import { partyInfo } from '~/utils/record'
import { raceTitle } from '~/utils/race'
import { STATE_NAMES, stateName } from '~/utils/states'

useSeoMeta({ title: 'Races', description: 'Every 2026 race for Congress, with candidates side by side and their money by source.' })

const route = useRoute()
const year = CURRENT_CYCLE
const state = computed(() => (typeof route.query.state === 'string' && /^[a-z]{2}$/.test(route.query.state) ? route.query.state : null))

const { data } = await useFetch<RaceListItem[]>('/api/races', {
  query: computed(() => ({ year, state: state.value ?? undefined })),
  key: computed(() => `races:${year}:${state.value ?? 'all'}`)
})

const groups = computed(() => {
  const by = new Map<string, RaceListItem[]>()
  for (const r of data.value ?? []) by.set(r.state, [...(by.get(r.state) ?? []), r])
  return [...by.entries()].map(([code, races]) => ({ code, name: stateName(code), races }))
})

const stateItems = computed(() => [
  { value: 'all', label: 'All states' },
  ...Object.entries(STATE_NAMES).filter(([code]) => code.length === 2 && !['aa', 'ae', 'ap'].includes(code))
    .sort((a, b) => a[1].localeCompare(b[1])).map(([value, label]) => ({ value, label }))
])
function setState(value: string) {
  navigateTo({ query: { ...route.query, state: value === 'all' ? undefined : value } }, { replace: true })
}
</script>

<template>
  <div>
    <PageHeader
      title="Races"
      :eyebrow="String(year)"
    >
      <USelect
        :model-value="state ?? 'all'"
        :items="stateItems"
        value-key="value"
        label-key="label"
        class="w-52"
        aria-label="State"
        @update:model-value="v => setState(String(v))"
      />
    </PageHeader>

    <div class="grid gap-6">
      <section
        v-for="g in groups"
        :key="g.code"
        :aria-labelledby="`st-${g.code}`"
      >
        <h2
          :id="`st-${g.code}`"
          class="mb-2 text-xs font-semibold tracking-[0.08em] text-muted uppercase"
        >
          {{ g.name }}
        </h2>
        <ul class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-2">
          <li
            v-for="r in g.races"
            :key="r.office_slug"
          >
            <NuxtLink
              :to="`/races/${r.state}/${r.office_slug}/${r.year}`"
              class="card flex min-h-11 items-center justify-between gap-3 py-3 no-underline hover:bg-elevated"
            >
              <span class="min-w-0">
                <span class="block font-semibold">{{ raceTitle(r) }}</span>
                <span class="block truncate text-xs text-muted">
                  <template v-if="r.incumbents.length">
                    Incumbent:
                    <template
                      v-for="(p, i) in r.incumbents"
                      :key="p.slug"
                    >{{ p.full_name }} ({{ partyInfo(p.party).letter }})<span v-if="i < r.incumbents.length - 1">, </span></template>
                  </template>
                  <template v-else>Open seat</template>
                </span>
              </span>
              <span class="text-sm whitespace-nowrap text-muted">{{ r.candidates }} {{ r.candidates === 1 ? 'candidate' : 'candidates' }}</span>
            </NuxtLink>
          </li>
        </ul>
      </section>
      <p
        v-if="!groups.length"
        class="card text-sm text-muted"
      >
        No races on file for {{ state ? stateName(state) : 'this year' }}.
      </p>
    </div>
  </div>
</template>
