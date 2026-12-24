<script setup lang="ts">
/* Sources and notes for the lobbying pages. */
import type { LobbySample } from '#shared/types/lobbying'
import { formatDate } from '~/utils/format'
import { ldaFilingUrl } from '~/utils/lobbying'

defineProps<{
  dates: { label: string, asOf: string }[]
  sample: LobbySample | null
  /** LD-203 report the page uses, if any. */
  contributionReport?: string | null
}>()
</script>

<template>
  <section
    class="mt-12 border-t border-default pt-8"
    aria-labelledby="h-src"
  >
    <h2
      id="h-src"
      class="sec-title"
    >
      Sources and notes
    </h2>
    <div class="mt-4 grid grid-cols-[repeat(auto-fit,minmax(min(100%,340px),1fr))] gap-8 text-sm">
      <div>
        <h3 class="font-semibold">
          Sources
        </h3>
        <ul class="mt-2 list-disc space-y-1.5 pl-5">
          <li>
            <a
              href="https://lda.gov"
              target="_blank"
              rel="noopener"
              class="underline"
            >lda.gov</a>: registrations (LD-1) and quarterly reports (LD-2) filed with the Senate and House under the Lobbying Disclosure Act
          </li>
          <li v-if="contributionReport">
            <a
              :href="ldaFilingUrl(contributionReport)"
              target="_blank"
              rel="noopener"
              class="underline"
            >Contribution report (LD-203)</a>, filed twice a year
          </li>
        </ul>
        <h3 class="mt-5 font-semibold">
          Data dates
        </h3>
        <dl class="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          <template
            v-for="d in dates"
            :key="d.label"
          >
            <dt class="text-muted">
              {{ d.label }}
            </dt>
            <dd>{{ formatDate(d.asOf) }}</dd>
          </template>
        </dl>
        <p
          v-if="sample"
          class="mt-3 text-toned"
        >
          {{ sample.note }}
        </p>
      </div>
      <div>
        <h3 class="font-semibold">
          About these numbers
        </h3>
        <ul class="mt-2 list-disc space-y-1.5 pl-5 text-toned">
          <li>An organization's own expenses and the income firms report from it are separate amounts. The first can already include the second, so they are never added.</li>
          <li>Lobbying amounts are never added to campaign contributions, outside spending or the contributions on LD-203 reports.</li>
          <li>Each amount is for a whole report. Reports do not split amounts by issue, bill or office, and neither do these pages.</li>
          <li>Amounts are as filed. Filers round to the nearest $10,000 and can check a box in place of an amount under $5,000.</li>
          <li>An amendment replaces the report it amends.</li>
          <li>Reports do not say which side a filer took on a bill.</li>
          <li>
            More on the <NuxtLink
              to="/methodology"
              class="underline"
            >methodology</NuxtLink> page.
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>
