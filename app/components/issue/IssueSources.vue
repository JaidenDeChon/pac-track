<script setup lang="ts">
/* Sources and notes for an issue page: where every figure and position comes from, with data dates. */
import type { IssuePage } from '#shared/types/issue'
import { formatDate } from '~/utils/format'

const props = defineProps<{ page: IssuePage }>()

const committees = computed(() => props.page.groups.flatMap(g => g.committees))
const billSources = computed(() => props.page.bills.flatMap(b => [...b.sources, ...b.votes.map(v => v.source)]))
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
    <div class="src mt-4 grid gap-8 text-sm">
      <div>
        <h3 class="font-semibold">
          Sources
        </h3>
        <ul class="mt-2 list-disc space-y-1.5 pl-5">
          <li>
            Issue order: Pew Research Center surveys, April 2026 (problems rated "very big") and January 2026 (economic concerns)
          </li>
          <li>
            <a
              :href="page.scopeSource.url"
              target="_blank"
              rel="noopener"
              class="underline"
            >{{ page.scopeSource.label }}</a>
          </li>
          <li
            v-for="s in billSources"
            :key="s.url"
          >
            <a
              :href="s.url"
              target="_blank"
              rel="noopener"
              class="underline"
            >{{ s.label }}</a>
          </li>
          <li
            v-for="c in committees"
            :key="c.committeeId"
          >
            <a
              :href="`https://www.fec.gov/data/committee/${c.committeeId}/`"
              target="_blank"
              rel="noopener"
              class="underline"
            >{{ c.name }} ({{ c.committeeId }})</a>
          </li>
          <li>
            <a
              href="https://www.fec.gov/data/browse-data/?tab=bulk-data"
              target="_blank"
              rel="noopener"
              class="underline"
            >FEC bulk data</a>: contributions from committees to candidates and independent expenditures ({{ page.moneyFile }})
          </li>
        </ul>
        <h3 class="mt-5 font-semibold">
          Data dates
        </h3>
        <dl class="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          <dt class="text-muted">
            Contributions and outside spending
          </dt>
          <dd>{{ formatDate(page.moneyAsOf) }}</dd>
          <dt class="text-muted">
            Positions last checked
          </dt>
          <dd>{{ formatDate(page.tags.map(t => t.checkedOn).sort().at(-1)!) }}</dd>
        </dl>
      </div>
      <div>
        <h3 class="font-semibold">
          About these numbers
        </h3>
        <ul class="mt-2 list-disc space-y-1.5 pl-5 text-toned">
          <li>A group's position is its stated stance on a specific bill, quoted or linked from the group's own statement. Groups are not labeled beyond that.</li>
          <li>A group's statement is shown with the PACs connected to it, labeled as the group's statement. It is not the PACs' own record; what each PAC gave is shown beside it, separately.</li>
          <li>Money is counted for the PACs connected to each group. Direct contributions and outside spending are separate amounts. Neither is added to the other.</li>
          <li>Money next to votes compares this cycle's contributions with past roll-call votes. It shows who gave to whom and how each member voted; it does not show why anyone voted as they did.</li>
          <li>
            FEC contributor data may not be used to solicit contributions or for commercial purposes (52 U.S.C. § 30111(a)(4)). See the
            <NuxtLink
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
.src { grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr)); }
</style>
