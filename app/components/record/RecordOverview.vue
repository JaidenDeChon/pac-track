<script setup lang="ts">
/* Quick facts, top PAC contributors and outside resources, under the profile header. */
import type { JurisdictionMoney, OfficialRecord } from '#shared/types/official'
import { formatDate, formatUsd } from '~/utils/format'
import { directPacs } from '~/utils/money'
import {
  activeCandidacies, currentTerm, filingSource, inOfficeSince, isoToday, latestTerm, officeLabel,
  racePath, raceLabel, resourceLinks, titleCaseName
} from '~/utils/record'

const props = defineProps<{
  record: OfficialRecord
  money: JurisdictionMoney | null
}>()
const emit = defineEmits<{ allPacs: [] }>()

const today = isoToday()
const term = computed(() => currentTerm(props.record.terms, today))
const last = computed(() => latestTerm(props.record.terms))
const running = computed(() => activeCandidacies(props.record.candidacies, today))

const committees = computed(() => {
  const seen = new Set<string>()
  return props.record.committees.filter(c => ['P', 'A'].includes(c.designation)).filter((c) => {
    if (seen.has(c.slug)) return false
    seen.add(c.slug)
    return true
  }).slice(0, 3)
})

const facts = computed(() => {
  const out: { label: string, value: string, to?: string, href?: string }[] = []
  const t = term.value ?? last.value
  if (t) {
    out.push({ label: term.value ? 'Office' : 'Last office', value: officeLabel(t) })
    if (term.value) {
      out.push({ label: 'In office since', value: formatDate(inOfficeSince(props.record.terms, term.value)) })
      if (term.value.end) out.push({ label: 'Term ends', value: formatDate(term.value.end) })
    } else if (t.end) {
      out.push({ label: 'Left office', value: formatDate(t.end) })
    }
    if (t.caucus && t.caucus !== t.party) out.push({ label: 'Caucuses with', value: t.caucus === 'DEM' ? 'Democrats' : t.caucus === 'REP' ? 'Republicans' : t.caucus })
  }
  for (const c of running.value) {
    out.push({ label: `Running in ${c.year}`, value: raceLabel(c), to: racePath(c) })
  }
  for (const c of committees.value) {
    out.push({
      label: c.designation === 'P' ? 'Campaign committee' : 'Authorized committee',
      value: `${titleCaseName(c.name)}${c.fec_id ? ` (${c.fec_id})` : ''}`,
      href: c.fec_id ? `https://www.fec.gov/data/committee/${c.fec_id}/` : undefined
    })
  }
  return out
})

const topPacs = computed(() => (props.money ? directPacs(props.money.pacs).filter(p => p.direct > 0).slice(0, 5) : []))
const pacCount = computed(() => (props.money ? directPacs(props.money.pacs).filter(p => p.direct > 0).length : 0))
const links = computed(() => resourceLinks(props.record.ids, term.value ?? last.value))
</script>

<template>
  <div class="overview mt-6 grid gap-4">
    <section
      class="card"
      aria-labelledby="h-facts"
    >
      <h2
        id="h-facts"
        class="card-title"
      >
        <UIcon
          name="i-lucide-user"
          aria-hidden="true"
        />Quick facts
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
            <a
              v-else-if="f.href"
              :href="f.href"
              target="_blank"
              rel="noopener"
              class="underline"
            >{{ f.value }}</a>
            <template v-else>
              {{ f.value }}
            </template>
          </dd>
        </template>
      </dl>
    </section>

    <section
      class="card"
      aria-labelledby="h-top"
    >
      <h2
        id="h-top"
        class="card-title"
      >
        <UIcon
          name="i-lucide-chart-bar"
          aria-hidden="true"
        />Top PAC contributors
        <StampInfo
          v-if="money && topPacs.length"
          label="About top PAC contributors"
          note="Direct contributions from PACs and other non-party committees, net of refunds, for the period shown. Money a PAC gave through a joint fundraising committee is not included."
          :stamps="[{ asOf: money.totals.direct_as_of, source: filingSource(money.jurisdiction, money.totals.direct_filing_id) }]"
        />
      </h2>
      <ol
        v-if="topPacs.length"
        class="grid gap-1"
      >
        <li
          v-for="p in topPacs"
          :key="p.slug"
          class="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5 py-1 text-sm"
        >
          <RecordCommitteeAvatar
            :name="p.name"
            size="sm"
          />
          <span class="truncate">{{ titleCaseName(p.name) }}</span>
          <b class="font-semibold">{{ formatUsd(p.direct) }}</b>
        </li>
      </ol>
      <p
        v-else
        class="text-sm text-muted"
      >
        No PAC contributions on file for this period.
      </p>
      <UButton
        v-if="pacCount > 5"
        variant="link"
        color="neutral"
        class="mt-2 px-0 underline"
        :label="`See all ${pacCount} committees`"
        @click="emit('allPacs')"
      />
    </section>

    <section
      v-if="links.length"
      class="card wide"
      aria-labelledby="h-links"
    >
      <h2
        id="h-links"
        class="card-title"
      >
        <UIcon
          name="i-lucide-link"
          aria-hidden="true"
        />Resources
      </h2>
      <ul class="links grid gap-1">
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
  </div>
</template>

<style scoped>
.overview { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.card.wide { grid-column: 1 / -1; }
.facts { grid-template-columns: minmax(0, 10em) minmax(0, 1fr); }
.links { grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr)); }
@media (max-width: 900px) {
  .overview { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 480px) {
  .facts { grid-template-columns: minmax(0, 1fr); }
}
</style>
