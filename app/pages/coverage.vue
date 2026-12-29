<script setup lang="ts">
/*
 * Coverage: what pac-track has loaded and what it has not. Sources that need attention first, then
 * the grid by state, every source with its last load, and the gaps. Dates and counts come from the
 * database, so the page follows each nightly load with nothing to edit.
 */
import type { CoverageResult } from '#shared/types/coverage'
import { formatDate } from '~/utils/format'

useSeoMeta({
  title: 'Coverage',
  description: 'What pac-track has loaded for each state, when each source last loaded, how old its data is, and known gaps.'
})

const { data, error, refresh, status } = await useFetch<CoverageResult>('/api/coverage')

const groups = JURISDICTIONS.map(jurisdiction => ({
  jurisdiction,
  sources: COVERAGE_SOURCES.filter(s => s.jurisdiction === jurisdiction)
}))

const checked = computed(() => COVERAGE_SOURCES.map(source => ({ source, freshness: sourceFreshness(source.jobs, data.value?.runs ?? []) })))
/** Sources that are late or not loaded, late ones first. */
const attention = computed(() => checked.value
  .filter(c => ATTENTION_ORDER.includes(c.freshness.status))
  .sort((a, b) => ATTENTION_ORDER.indexOf(a.freshness.status) - ATTENTION_ORDER.indexOf(b.freshness.status)))
const onSchedule = computed(() => checked.value.length - attention.value.length)

const gaps = computed(() => [...(data.value ? measuredGaps(data.value) : []), ...KNOWN_GAPS])
</script>

<template>
  <div class="leading-relaxed">
    <PageHeader title="Coverage" />

    <p class="max-w-3xl">
      What pac-track has loaded for each state, how current it is, and what is missing. Sources load nightly. Each figure on the site has its own data date and filing ID in its ⓘ.
    </p>

    <div
      v-if="error"
      class="card mt-6 text-center text-sm text-muted"
      role="alert"
    >
      <p>Load dates and counts could not be read.</p>
      <UButton
        class="mt-3"
        label="Try again"
        color="neutral"
        variant="outline"
        :loading="status === 'pending'"
        @click="() => refresh()"
      />
    </div>

    <template v-if="data">
      <section
        aria-labelledby="h-now"
        class="card mt-6"
      >
        <h2
          id="h-now"
          class="text-base font-semibold"
        >
          {{ onSchedule }} of {{ checked.length }} sources are on schedule
        </h2>
        <ul
          v-if="attention.length"
          class="mt-3 grid gap-2 text-sm"
        >
          <li
            v-for="{ source, freshness } in attention"
            :key="source.name"
            class="flex flex-wrap gap-x-3"
          >
            <CoverageStatus
              :status="freshness.status"
              class="w-32"
            />
            <span class="min-w-0 flex-1 basis-60">
              <span class="font-semibold">{{ source.name }}</span><template v-if="freshness.loadedOn && freshness.asOf">: last loaded {{ formatDate(freshness.loadedOn) }}, data through {{ formatDate(freshness.asOf) }}</template><template v-else> ({{ source.publisher }})</template>
            </span>
          </li>
        </ul>
      </section>

      <CoverageStates
        :states="data.states"
        :runs="data.runs"
        class="mt-10"
      />
    </template>

    <section
      aria-labelledby="h-sources"
      class="mt-10"
    >
      <h2
        id="h-sources"
        class="sec-title"
      >
        Sources
      </h2>
      <p class="mt-1 max-w-3xl text-sm text-muted">
        A source is late when its last load is more than a night behind or its data is older than expected. Some sources publish no data date; the load date stands in.
      </p>
      <CoverageSources
        v-for="g in groups"
        :key="g.jurisdiction"
        :title="g.jurisdiction"
        :sources="g.sources"
        :runs="data?.runs ?? null"
        class="mt-5"
      />
    </section>

    <section
      aria-labelledby="h-gaps"
      class="mt-10"
    >
      <h2
        id="h-gaps"
        class="sec-title"
      >
        Known gaps
      </h2>
      <dl class="mt-4 grid gap-x-10 gap-y-4 lg:grid-cols-2">
        <div
          v-for="gap in gaps"
          :key="gap.title"
        >
          <dt class="font-semibold">
            {{ gap.title }}
          </dt>
          <dd class="text-toned">
            {{ gap.detail }}
          </dd>
        </div>
      </dl>
    </section>

    <section
      aria-labelledby="h-not-available"
      class="mt-10 max-w-3xl"
    >
      <h2
        id="h-not-available"
        class="sec-title"
      >
        Sources not used
      </h2>
      <ul class="mt-3 list-disc space-y-1.5 ps-5">
        <li>OpenSecrets API: closed to new registrations in April 2025.</li>
        <li>ProPublica Congress API: shut down.</li>
        <li>FollowTheMoney: state data not updated after 2024.</li>
      </ul>
    </section>

    <p class="mt-10 max-w-3xl">
      How each amount is computed is on the
      <NuxtLink
        to="/methodology"
        class="underline"
      >Methodology</NuxtLink>
      page. To report missing or wrong data, see
      <NuxtLink
        to="/corrections"
        class="underline"
      >Corrections</NuxtLink>.
    </p>
  </div>
</template>
