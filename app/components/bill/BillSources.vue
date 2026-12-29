<script setup lang="ts">
/* Sources and notes (design draft): where each kind of number comes from, its data date, and how the kinds are kept apart. */
import type { BillPage } from '#shared/types/bill'
import { formatDate } from '~/utils/format'
import { rollCallLabel } from '~/utils/bill'

const props = defineProps<{ bill: BillPage }>()

const dates = computed(() => [
  { label: 'Bill and actions', asOf: props.bill.as_of },
  ...props.bill.roll_calls.map(r => ({ label: rollCallLabel(r), asOf: r.as_of })),
  { label: 'Lobbying filings', asOf: props.bill.lobbying.as_of },
  ...props.bill.contribution_reports.map(r => ({ label: `LD-203, ${r.organization}, ${r.period}`, asOf: r.as_of }))
])
</script>

<template>
  <section
    class="mt-12 border-t border-default pt-6"
    aria-labelledby="h-sources"
  >
    <h2
      id="h-sources"
      class="sec-title"
    >
      Sources and notes
    </h2>
    <div class="src mt-4 grid gap-8 text-sm">
      <div>
        <h3 class="font-semibold">
          Sources
        </h3>
        <ul class="mt-2 list-disc space-y-1.5 pl-5">
          <li>
            <a
              :href="bill.source_url"
              target="_blank"
              rel="noopener"
              class="underline"
            >{{ bill.label }} on Congress.gov</a>: actions, titles and sponsor
          </li>
          <li
            v-for="d in bill.documents"
            :key="d.url"
          >
            <a
              :href="d.url"
              target="_blank"
              rel="noopener"
              class="underline"
            >{{ d.title }}</a>
          </li>
          <li
            v-for="r in bill.roll_calls"
            :key="r.key"
          >
            <a
              :href="r.source_url"
              target="_blank"
              rel="noopener"
              class="underline"
            >{{ rollCallLabel(r) }}</a>
          </li>
          <li>
            <a
              href="https://lda.gov/"
              target="_blank"
              rel="noopener"
              class="underline"
            >Lobbying Disclosure Act filings</a>: LD-1 and LD-2 reports that name the bill, and LD-203 contribution reports
          </li>
        </ul>
        <h3 class="mt-5 font-semibold">
          Data dates
        </h3>
        <dl class="mt-2 grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1">
          <template
            v-for="d in dates"
            :key="d.label"
          >
            <dt class="text-muted">
              {{ d.label }}
            </dt>
            <dd class="tabular-nums">
              {{ formatDate(d.asOf) }}
            </dd>
          </template>
        </dl>
      </div>
      <div>
        <h3 class="font-semibold">
          About these numbers
        </h3>
        <ul class="mt-2 list-disc space-y-1.5 pl-5 text-toned">
          <li>Vote counts, lobbying filings and contributions are separate kinds of figures. None is added to another.</li>
          <li>A lobbying filing's income or expenses cover every issue on that filing, so they are listed per filing and not totaled for this bill.</li>
          <li>When a lobbying filing is amended, the latest filing for the same registrant, client and period is the one counted.</li>
          <li>Contributions from lobbying groups come from their LD-203 reports and are shown beside the votes. They do not show why any member voted as they did.</li>
          <li>
            A reason for a vote appears only as the member's own words from a primary source. See the <NuxtLink
              to="/methodology"
              class="underline"
            >methodology</NuxtLink>.
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>

<style scoped>
.src { grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr)); }
</style>
