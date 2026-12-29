<script setup lang="ts">
/* The sources of one jurisdiction: what each covers, when it last loaded and how old its data is. */
import type { SourceRun } from '#shared/types/coverage'
import { dataAgeLabel, sourceFreshness, type CoverageSource } from '~/utils/coverage'
import { formatDate } from '~/utils/format'

const props = defineProps<{
  title: string
  sources: CoverageSource[]
  /** Null when the load dates could not be read. */
  runs: SourceRun[] | null
}>()

const rows = computed(() => props.sources.map(source => ({
  source,
  freshness: props.runs ? sourceFreshness(source.jobs, props.runs) : null
})))
const HEADINGS = ['Source', 'Covers', 'Years', 'Last load', 'Data date', 'Status']
const date = (iso: string | null | undefined) => iso ? formatDate(iso) : '—'
</script>

<!-- Classes from this file's scoped <style>, which the Tailwind class check cannot see. -->
<!-- eslint-disable better-tailwindcss/no-unknown-classes -->
<template>
  <section :aria-labelledby="`h-${title}`">
    <h3
      :id="`h-${title}`"
      class="font-heading text-base"
    >
      {{ title }}
    </h3>
    <table class="src-table mt-2 w-full overflow-hidden rounded-md border border-default bg-default text-left text-sm tabular-nums">
      <thead class="bg-elevated text-xs text-toned">
        <tr>
          <th
            v-for="h in HEADINGS"
            :key="h"
            scope="col"
            class="font-semibold"
          >
            {{ h }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="{ source, freshness } in rows"
          :key="source.name"
        >
          <th
            scope="row"
            class="font-semibold"
          >
            <a
              :href="source.url"
              class="underline"
              target="_blank"
              rel="noopener"
            >{{ source.name }}</a>
            <span class="block font-normal text-muted">{{ source.publisher }}</span>
          </th>
          <td class="covers text-toned">
            {{ source.covers }}
          </td>
          <td :data-l="HEADINGS[2]">
            {{ source.cycles }}
          </td>
          <td
            :data-l="HEADINGS[3]"
            class="whitespace-nowrap"
          >
            {{ date(freshness?.loadedOn) }}
          </td>
          <td
            :data-l="HEADINGS[4]"
            class="whitespace-nowrap"
          >
            {{ date(freshness?.asOf) }}
            <span
              v-if="freshness && dataAgeLabel(freshness.maxDataAgeDays)"
              class="block text-xs text-muted"
            >Expected: {{ dataAgeLabel(freshness.maxDataAgeDays) }}</span>
          </td>
          <td :data-l="HEADINGS[5]">
            <CoverageStatus
              v-if="freshness"
              :status="freshness.status"
            />
            <template v-else>
              —
            </template>
          </td>
        </tr>
      </tbody>
    </table>
  </section>
</template>

<style scoped>
.src-table { border-collapse: separate; border-spacing: 0; }
.src-table th, .src-table td { padding: 10px 12px; vertical-align: top; }
.src-table tbody th, .src-table tbody td { border-top: 1px solid var(--pt-rule); }

/* Narrow: each source is a block, with its dates in two columns. */
@media (max-width: 1100px) {
  .src-table, .src-table tbody { display: block; }
  .src-table thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .src-table tbody tr { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px 14px; padding: 12px 14px; border-top: 1px solid var(--pt-rule); }
  .src-table tbody tr:first-child { border-top: 0; }
  .src-table tbody th, .src-table tbody td { padding: 0; border: 0; }
  .src-table tbody th, .src-table tbody .covers { grid-column: 1 / -1; }
  .src-table tbody td[data-l]::before { content: attr(data-l); display: block; font-size: 11px; color: var(--pt-ink-3); }
}
</style>
