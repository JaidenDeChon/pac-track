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
/** Column headers, and the labels of the same cells on narrow screens. */
const HEADINGS = { source: 'Source', covers: 'Covers', years: 'Years', lastLoad: 'Last load', dataDate: 'Data date', status: 'Status' }
const date = (iso: string | null | undefined) => iso ? formatDate(iso) : '—'
</script>

<template>
  <section :aria-labelledby="`h-${title}`">
    <h3
      :id="`h-${title}`"
      class="font-heading text-base"
    >
      {{ title }}
    </h3>
    <table
      role="table"
      :aria-labelledby="`h-${title}`"
      class="stack-table mt-2 w-full overflow-hidden rounded-md border border-default bg-default text-sm tabular-nums"
    >
      <thead role="rowgroup">
        <tr role="row">
          <th
            v-for="h in HEADINGS"
            :key="h"
            role="columnheader"
            scope="col"
          >
            {{ h }}
          </th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        <tr
          v-for="{ source, freshness } in rows"
          :key="source.name"
          role="row"
        >
          <th
            role="rowheader"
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
          <td
            role="cell"
            data-wide
            class="text-toned"
          >
            {{ source.covers }}
          </td>
          <td
            :data-l="HEADINGS.years"
            role="cell"
          >
            {{ source.cycles }}
          </td>
          <td
            :data-l="HEADINGS.lastLoad"
            role="cell"
            class="whitespace-nowrap"
          >
            {{ date(freshness?.loadedOn) }}
          </td>
          <td
            :data-l="HEADINGS.dataDate"
            role="cell"
            class="whitespace-nowrap"
          >
            {{ date(freshness?.asOf) }}
            <span
              v-if="freshness && dataAgeLabel(freshness.maxDataAgeDays)"
              class="block text-xs text-muted"
            >Expected: {{ dataAgeLabel(freshness.maxDataAgeDays) }}</span>
          </td>
          <td
            :data-l="HEADINGS.status"
            role="cell"
          >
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
