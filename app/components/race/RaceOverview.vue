<script setup lang="ts">
/* Race facts, top outside spenders and outside resources, under the race header (mirrors the record page overview). */
import type { RaceRecord } from '#shared/types/race'
import { formatDate, formatUsd } from '~/utils/format'
import { filingSource, partyInfo, titleCaseName } from '~/utils/record'
import { fecRaceUrl, hasMoney } from '~/utils/race'

const props = defineProps<{
  record: RaceRecord
}>()
const emit = defineEmits<{ allSpenders: [] }>()

const race = computed(() => props.record.race)
const name = (slug: string) => props.record.candidates.find(c => c.slug === slug)?.full_name ?? slug

const facts = computed(() => {
  const out: { label: string, value: string, to?: string }[] = []
  for (const h of props.record.holders) {
    out.push({ label: 'Held by', value: `${h.full_name} (${partyInfo(h.party).letter})`, to: `/officials/${h.slug}` })
    out.push({ label: 'In office since', value: formatDate(h.since) })
  }
  for (const c of props.record.candidates.filter(c => c.holds_seat && race.value.chamber === 'upper')) {
    out.push({ label: 'Held by', value: `${c.full_name} (${partyInfo(c.party).letter})`, to: `/officials/${c.slug}` })
  }
  out.push({ label: 'Election', value: race.value.election_date ? formatDate(race.value.election_date) : `${race.value.election_type === 'general' ? 'General' : race.value.election_type}, ${race.value.year}` })
  out.push({ label: 'Candidates filed', value: String(props.record.candidates.length) })
  out.push({ label: 'With money on file', value: String(props.record.candidates.filter(hasMoney).length) })
  return out
})

/** Largest single amounts in the race, one line per spender and candidate, support and opposition kept apart. */
const top = computed(() => props.record.spenders.flatMap(s => s.rows.flatMap(r => [
  ...(Number(r.supports) > 0 ? [{ key: `${s.slug}-${r.slug}-s`, spender: s.name, side: 'Supporting' as const, who: name(r.slug), amount: Number(r.supports), asOf: r.as_of, filing: r.filing_id }] : []),
  ...(Number(r.opposes) > 0 ? [{ key: `${s.slug}-${r.slug}-o`, spender: s.name, side: 'Opposing' as const, who: name(r.slug), amount: Number(r.opposes), asOf: r.as_of, filing: r.filing_id }] : [])
])).sort((a, b) => b.amount - a.amount).slice(0, 5))

const links = computed(() => {
  const out: { label: string, kind: string, url: string }[] = []
  const fec = fecRaceUrl(race.value)
  if (fec) out.push({ label: 'FEC race page', kind: 'Filings', url: fec })
  return out
})
</script>

<template>
  <div class="overview mt-6 grid gap-4">
    <section
      class="card"
      aria-labelledby="h-race-facts"
    >
      <h2
        id="h-race-facts"
        class="card-title"
      >
        <UIcon
          name="i-lucide-landmark"
          aria-hidden="true"
        />Race facts
      </h2>
      <dl class="facts grid gap-x-3.5 gap-y-2 text-sm">
        <template
          v-for="f in facts"
          :key="f.label + f.value"
        >
          <dt class="text-muted">
            {{ f.label }}
          </dt>
          <dd class="min-w-0">
            <NuxtLink
              v-if="f.to"
              :to="f.to"
              class="underline"
            >
              {{ f.value }}
            </NuxtLink>
            <template v-else>
              {{ f.value }}
            </template>
          </dd>
        </template>
      </dl>
      <ul
        v-if="links.length"
        class="mt-3 grid gap-1 border-t border-default pt-3"
      >
        <li
          v-for="l in links"
          :key="l.url"
        >
          <a
            :href="l.url"
            target="_blank"
            rel="noopener"
            class="flex min-h-11 items-center justify-between gap-3 rounded-sm px-2.5 py-2 text-sm no-underline hover:bg-elevated"
          >
            <span>{{ l.label }}</span>
            <span class="rounded-full border border-default px-2 text-xs whitespace-nowrap text-muted">{{ l.kind }}</span>
          </a>
        </li>
      </ul>
    </section>

    <section
      class="card"
      aria-labelledby="h-race-top"
    >
      <h2
        id="h-race-top"
        class="card-title"
      >
        <UIcon
          name="i-lucide-megaphone"
          aria-hidden="true"
        />Largest outside spending
        <StampInfo
          v-if="top.length"
          label="About largest outside spending"
          note="Independent expenditures in this race, from 24- and 48-hour reports: one line per spender and candidate. Spending for and against a candidate are separate amounts."
          :stamps="top.map(t => ({ label: `${titleCaseName(t.spender)}, ${t.who}`, asOf: t.asOf, source: filingSource(race.jurisdiction, t.filing) }))"
        />
      </h2>
      <ol
        v-if="top.length"
        class="grid gap-1"
      >
        <li
          v-for="t in top"
          :key="t.key"
          class="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5 py-1 text-sm"
        >
          <RecordCommitteeAvatar
            :name="t.spender"
            size="sm"
          />
          <span class="min-w-0">
            <span class="block truncate">{{ titleCaseName(t.spender) }}</span>
            <small class="block truncate text-xs text-muted">
              <span :class="t.side === 'Supporting' ? 'text-success' : 'text-error'">{{ t.side === 'Supporting' ? '✓' : '✕' }}</span>
              {{ t.side }} {{ t.who }}
            </small>
          </span>
          <b class="font-semibold">{{ formatUsd(t.amount) }}</b>
        </li>
      </ol>
      <p
        v-else
        class="text-sm text-muted"
      >
        No outside spending reported in this race.
      </p>
      <UButton
        v-if="record.spenders.length > 3"
        variant="link"
        color="neutral"
        class="mt-2 px-0 underline"
        :label="`See all ${record.spenders.length} spenders`"
        @click="emit('allSpenders')"
      />
    </section>
  </div>
</template>

<style scoped>
.overview { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.facts { grid-template-columns: minmax(0, 10em) minmax(0, 1fr); }
@media (max-width: 900px) {
  .overview { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 480px) {
  .facts { grid-template-columns: minmax(0, 1fr); }
}
</style>
