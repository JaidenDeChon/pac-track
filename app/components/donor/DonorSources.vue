<script setup lang="ts">
/* Sources and notes for the donor page: where every figure comes from, with data dates. */
import type { DonorFunding, DonorProfile } from '#shared/types/donor'
import { formatDate } from '~/utils/format'
import { titleCaseName } from '~/utils/record'

const props = defineProps<{
  profile: DonorProfile
  funding: DonorFunding | null
}>()

const c = computed(() => props.profile.committee)
const hasFunding = computed(() => (props.funding?.lists.length ?? 0) > 0)
const dates = computed(() => {
  const t = props.profile.totals
  return [
    { label: 'Committee registration', asOf: c.value.as_of },
    { label: 'Contributions to candidates', asOf: t.direct_as_of },
    { label: 'Outside spending', asOf: t.outside_as_of },
    { label: 'Funded by', asOf: hasFunding.value ? props.funding?.loaded_as_of ?? null : null },
    { label: 'Total receipts reported', asOf: props.funding?.reported?.as_of ?? null }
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
          <li v-if="c.fec_id">
            <a
              :href="`https://www.fec.gov/data/committee/${c.fec_id}/`"
              target="_blank"
              rel="noopener"
              class="underline"
            >{{ titleCaseName(c.name) }} ({{ c.fec_id }})</a> on fec.gov
          </li>
          <li>
            <a
              href="https://www.fec.gov/data/browse-data/?tab=bulk-data"
              target="_blank"
              rel="noopener"
              class="underline"
            >FEC bulk data</a>: committee master, contributions from committees to candidates, transactions between committees<template v-if="hasFunding">
              , contributions by individuals, PAC and party summary
            </template>, and 24- and 48-hour independent expenditure reports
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
          <li>Contributions to candidates, gifts through joint fundraising committees, spending supporting candidates and spending opposing them are separate amounts. None is added to another.</li>
          <li>Amounts are net of refunds. A candidate who refunded more than this committee gave in the period shows a negative amount.</li>
          <li>A campaign committee's transfers to its own candidate are not counted as gifts to candidates.</li>
          <li>Individuals who gave this committee $1,000 or more in a cycle are named, with the occupation and employer they reported. Smaller amounts are grouped by reported employer.</li>
          <li>Money the committee received is listed by kind: contributions, contributions through conduits such as ActBlue and WinRed, and transfers from other committees. Contributions a conduit passes on are listed on the committee or candidate that received them, not on the conduit.</li>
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
