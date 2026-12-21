<script setup lang="ts">
useSeoMeta({
  title: 'Coverage',
  description: 'The sources pac-track loads, the years each covers, how often each updates, and known gaps.'
})

const groups = (['Federal', 'Arizona'] as const).map(jurisdiction => ({
  jurisdiction,
  sources: COVERAGE_SOURCES.filter(s => s.jurisdiction === jurisdiction)
}))
</script>

<template>
  <div class="max-w-4xl leading-relaxed">
    <PageHeader title="Coverage" />

    <p class="max-w-3xl">
      The public sources pac-track loads, the years each covers and how current each is expected to be. Sources load nightly. A source is flagged for review when its last load is more than 36 hours old or its data is older than the age listed. Each figure's own data date and filing ID are in its ⓘ.
    </p>

    <section
      v-for="g in groups"
      :key="g.jurisdiction"
      :aria-labelledby="`h-${g.jurisdiction}`"
      class="mt-10"
    >
      <h2
        :id="`h-${g.jurisdiction}`"
        class="font-heading text-xl"
      >
        {{ g.jurisdiction }}
      </h2>
      <div class="mt-3 overflow-x-auto rounded-md border border-default">
        <table class="w-full min-w-[640px] text-left text-sm">
          <thead class="bg-surface-2 text-xs text-muted">
            <tr>
              <th
                scope="col"
                class="px-3 py-2 font-semibold"
              >
                Source
              </th>
              <th
                scope="col"
                class="px-3 py-2 font-semibold"
              >
                Covers
              </th>
              <th
                scope="col"
                class="px-3 py-2 font-semibold"
              >
                Years
              </th>
              <th
                scope="col"
                class="px-3 py-2 font-semibold"
              >
                Data age
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="s in g.sources"
              :key="s.name"
              class="border-t border-default align-top"
            >
              <th
                scope="row"
                class="px-3 py-2.5 font-semibold"
              >
                <a
                  :href="s.url"
                  class="underline"
                  target="_blank"
                  rel="noopener"
                >{{ s.name }}</a>
                <div class="font-normal text-muted">
                  {{ s.publisher }}
                </div>
              </th>
              <td class="px-3 py-2.5 text-toned">
                {{ s.covers }}
              </td>
              <td class="px-3 py-2.5 tabular-nums">
                {{ s.cycles }}
              </td>
              <td class="px-3 py-2.5 tabular-nums">
                {{ dataAgeLabel(s) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
    <p class="mt-3 max-w-3xl text-sm text-muted">
      "Last load date" marks a source that publishes no data date, so the date pac-track last loaded it stands in.
    </p>

    <section
      aria-labelledby="h-gaps"
      class="mt-10 max-w-3xl"
    >
      <h2
        id="h-gaps"
        class="font-heading text-xl"
      >
        Known gaps
      </h2>
      <dl class="mt-4 space-y-3">
        <div
          v-for="gap in KNOWN_GAPS"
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
        class="font-heading text-xl"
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
