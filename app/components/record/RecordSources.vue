<script setup lang="ts">
/* Sources and notes for the record page: where every figure comes from, with data dates. */
import type { JurisdictionMoney, OfficialRecord } from '#shared/types/official'
import { formatDate } from '~/utils/format'
import { stateName } from '~/utils/states'
import { titleCaseName } from '~/utils/record'

const props = defineProps<{
  record: OfficialRecord
  money: JurisdictionMoney | null
}>()

const fecIds = computed(() => props.record.ids.filter(i => i.scheme === 'fec_candidate' && /^[HSP][0-9A-Z]{8}$/.test(i.value)).map(i => i.value))
const committees = computed(() => {
  const seen = new Set<string>()
  return props.record.committees.filter(c => c.fec_id && !seen.has(c.fec_id) && seen.add(c.fec_id))
})
const dates = computed(() => {
  const t = props.money?.totals
  if (!t) return []
  return [
    { label: 'Direct contributions', asOf: t.direct_as_of },
    { label: 'Contributions via conduits', asOf: t.earmarked_as_of },
    { label: 'Outside spending', asOf: t.outside_as_of },
    { label: 'Campaign report totals', asOf: props.record.summaries.map(s => s.as_of).sort().at(-1) ?? null }
  ].filter(d => d.asOf)
})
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
          <li
            v-for="id in fecIds"
            :key="id"
          >
            <a
              :href="`https://www.fec.gov/data/candidate/${id}/`"
              target="_blank"
              rel="noopener"
              class="underline"
            >FEC candidate {{ id }}</a>
          </li>
          <li
            v-for="c in committees"
            :key="c.fec_id!"
          >
            <a
              :href="`https://www.fec.gov/data/committee/${c.fec_id}/`"
              target="_blank"
              rel="noopener"
              class="underline"
            >{{ titleCaseName(c.name) }} ({{ c.fec_id }})</a>
          </li>
          <li v-if="money?.jurisdiction === 'us' || fecIds.length">
            <a
              href="https://www.fec.gov/data/browse-data/?tab=bulk-data"
              target="_blank"
              rel="noopener"
              class="underline"
            >FEC bulk data</a>: contributions by individuals, contributions from committees, transactions between committees, candidate summaries, and 24- and 48-hour independent expenditure reports
          </li>
          <li v-if="money && money.jurisdiction !== 'us'">
            {{ stateName(money.jurisdiction) }} campaign finance filings
          </li>
          <li>
            Map shapes: <a
              href="https://github.com/topojson/us-atlas"
              target="_blank"
              rel="noopener"
              class="underline"
            >us-atlas</a> (ISC License), from U.S. Census Bureau boundary files
          </li>
        </ul>
        <h3
          v-if="dates.length"
          class="mt-5 font-semibold"
        >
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
            <dd>{{ formatDate(d.asOf!) }}</dd>
          </template>
        </dl>
      </div>
      <div>
        <h3 class="font-semibold">
          About these numbers
        </h3>
        <ul class="mt-2 list-disc space-y-1.5 pl-5 text-toned">
          <li>Direct contributions, contributions via conduits, joint fundraising transfers, the candidate's own money and outside spending are separate amounts. None is added to another.</li>
          <li>Individual donors are named only when they gave this candidate $1,000 or more in a cycle. Smaller amounts are grouped by reported employer.</li>
          <li>Amounts are net of refunds. A committee whose refunds were larger than its gifts in the period shows a negative amount.</li>
          <li>The campaign's reported receipts are the campaign's own totals and include unitemized gifts; they are shown beside the itemized figures, not combined with them.</li>
          <li>
            FEC contributor data may not be used to solicit contributions or for commercial purposes (52 U.S.C. § 30111(a)(4)). See the <NuxtLink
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
