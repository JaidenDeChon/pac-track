<script setup lang="ts">
/* Sources and notes for the race page: where every figure comes from, with data dates. */
import type { RaceRecord } from '#shared/types/race'
import { formatDate } from '~/utils/format'
import { stateName } from '~/utils/states'
import { fecRaceUrl } from '~/utils/race'

const props = defineProps<{
  record: RaceRecord
}>()

const fecRace = computed(() => fecRaceUrl(props.record.race))
const fecIds = computed(() => [...new Set(props.record.candidates.flatMap(c => c.summaries.map(s => s.fec_candidate_id)))])
const latest = (values: (string | null | undefined)[]) => values.filter((v): v is string => !!v).sort().at(-1) ?? null
const dates = computed(() => {
  const t = props.record.candidates.map(c => c.totals)
  return [
    { label: 'Direct contributions', asOf: latest(t.map(x => x?.direct_as_of)) },
    { label: 'Contributions via conduits', asOf: latest(t.map(x => x?.earmarked_as_of)) },
    { label: 'Outside spending', asOf: latest(t.map(x => x?.outside_as_of)) },
    { label: 'Campaign report totals', asOf: latest(props.record.candidates.flatMap(c => c.summaries.map(s => s.as_of))) },
    { label: 'Election results (unofficial)', asOf: latest(props.record.candidates.map(c => c.call?.as_of)) }
  ].filter(d => d.asOf)
})
</script>

<template>
  <section
    class="mt-12 border-t border-default pt-8"
    aria-labelledby="h-race-src"
  >
    <h2
      id="h-race-src"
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
          <li v-if="fecRace">
            <a
              :href="fecRace"
              target="_blank"
              rel="noopener"
              class="underline"
            >FEC race page</a>
          </li>
          <li v-if="fecIds.length">
            FEC candidates:
            <template
              v-for="(id, i) in fecIds"
              :key="id"
            >
              <a
                :href="`https://www.fec.gov/data/candidate/${id}/`"
                target="_blank"
                rel="noopener"
                class="underline"
              >{{ id }}</a><span v-if="i < fecIds.length - 1">, </span>
            </template>
          </li>
          <li v-if="record.race.jurisdiction === 'us'">
            <a
              href="https://www.fec.gov/data/browse-data/?tab=bulk-data"
              target="_blank"
              rel="noopener"
              class="underline"
            >FEC bulk data</a>: candidate master, contributions by individuals, contributions from committees, transactions between committees, candidate summaries, and 24- and 48-hour independent expenditure reports
          </li>
          <li v-else>
            {{ stateName(record.race.jurisdiction) }} campaign finance filings
          </li>
          <li v-if="record.candidates.some(c => c.call)">
            Election results (unofficial): <a
              href="https://civicapi.org"
              target="_blank"
              rel="noopener"
              class="underline"
            >civicAPI</a>, with calls checked against each state's own results as collected in <a
              href="https://github.com/pushbuild/us-2026-election-results"
              target="_blank"
              rel="noopener"
              class="underline"
            >pushbuild/us-2026-election-results</a> (CC0)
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
          <li>Each candidate's money is shown on its own. Nothing on this page adds candidates together.</li>
          <li>Direct contributions, contributions via conduits, the candidate's own money, loans and outside spending are separate amounts. None is added to another.</li>
          <li>Election results are unofficial until each state certifies. Won and Lost are shown only where civicAPI's call matches the leader in the state's own results.</li>
          <li>Candidates are listed from the FEC candidate file. Candidates with no money of any kind on file for the year are listed by name only.</li>
          <li>Figures cover the whole two-year period ending in the election year, including money raised for a primary.</li>
          <li>The campaigns' reported receipts are their own totals and include unitemized gifts; they are shown beside the itemized figures, not combined with them.</li>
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
