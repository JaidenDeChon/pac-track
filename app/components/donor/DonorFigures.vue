<script setup lang="ts">
/*
 * Donor figures strip (DESIGN.md, Donor page): each kind of money as its own amount, never added
 * together. The last cell shows recipients by party, as shares of direct gifts only.
 */
import type { DonorProfile } from '#shared/types/donor'
import { formatUsd } from '~/utils/format'
import { byParty, PARTY_GROUP_LABELS, type PartyGroup } from '~/utils/donor'
import { compactUsd, formatShare } from '~/utils/money'
import { filingSource } from '~/utils/record'

const props = defineProps<{
  profile: DonorProfile
}>()

const t = computed(() => props.profile.totals)
const j = computed(() => props.profile.committee.jurisdiction)

const main = computed(() => [
  {
    key: 'to', label: 'To candidates', amount: t.value.direct, count: t.value.direct_count, people: t.value.direct_recipients,
    asOf: t.value.direct_as_of, filing: t.value.direct_filing_id,
    note: 'Direct contributions to candidates\' committees, net of refunds. Gifts through joint fundraising committees and transfers to the committee\'s own candidate are not included.'
  },
  {
    key: 'sup', label: 'Spent supporting', amount: t.value.supports, count: t.value.supports_count, people: t.value.supports_recipients,
    asOf: t.value.outside_as_of, filing: t.value.outside_filing_id,
    note: 'Independent expenditures supporting candidates, from 24- and 48-hour reports. Spent by this committee, not given to the campaigns.'
  },
  {
    key: 'opp', label: 'Spent opposing', amount: t.value.opposes, count: t.value.opposes_count, people: t.value.opposes_recipients,
    asOf: t.value.outside_as_of, filing: t.value.outside_filing_id,
    note: 'Independent expenditures opposing candidates, from 24- and 48-hour reports.'
  }
])

const parties = computed(() => byParty(props.profile.recipients, r => r.direct))
const partyTotal = computed(() => Object.values(parties.value).reduce((s, p) => s + p.amount, 0))
const partyRows = computed(() => (['dem', 'rep', 'oth'] as PartyGroup[]).map(k => ({ key: k, ...parties.value[k] })).filter(p => p.amount > 0))
const LETTER: Record<PartyGroup, string> = { dem: 'D', rep: 'R', oth: 'I' }
</script>

<template>
  <div>
    <dl class="figs grid gap-px overflow-hidden rounded-md border border-default bg-(--pt-rule)">
      <div
        v-for="f in main"
        :key="f.key"
        class="min-w-0 bg-default px-4 pt-3 pb-3.5"
      >
        <dt class="flex items-center gap-1 text-xs text-muted">
          {{ f.label }}
          <StampInfo
            :label="`About ${f.label}`"
            :title="f.asOf ? `${f.label}: ${formatUsd(f.amount)}` : f.label"
            :note="f.asOf ? `${f.note} ${f.count.toLocaleString('en-US')} ${f.count === 1 ? 'entry' : 'entries'}, ${f.people.toLocaleString('en-US')} ${f.people === 1 ? 'candidate' : 'candidates'}.` : `${f.note} None reported for this period.`"
            :stamps="[{ asOf: f.asOf, source: filingSource(j, f.filing) }]"
          />
        </dt>
        <dd class="mt-1 text-[22px] font-semibold tracking-[-0.01em] whitespace-nowrap">
          {{ f.asOf ? compactUsd(f.amount) : '—' }}
        </dd>
        <dd
          v-if="f.asOf && f.people"
          class="text-xs text-muted"
        >
          {{ f.people.toLocaleString('en-US') }} {{ f.people === 1 ? 'candidate' : 'candidates' }}
        </dd>
      </div>
      <div class="min-w-0 bg-default px-4 pt-3 pb-3.5">
        <dt class="flex items-center gap-1 text-xs text-muted">
          Recipients by party
          <StampInfo
            label="About recipients by party"
            title="Recipients by party"
            note="Share of direct contributions to candidates, by the party each candidate ran under in the period (else their newest term). Outside spending is not included."
            :stamps="[{ asOf: t.direct_as_of, source: filingSource(j, t.direct_filing_id) }]"
          />
        </dt>
        <dd
          v-if="partyRows.length"
          class="mt-2 flex flex-wrap gap-1.5"
        >
          <span
            v-for="p in partyRows"
            :key="p.key"
            :class="`p-${p.key}`"
            class="inline-flex items-center gap-1.5 rounded-full bg-(--party-tint) py-0.5 pr-2 pl-0.5 text-xs font-semibold"
            :aria-label="`${PARTY_GROUP_LABELS[p.key]}: ${formatShare(p.amount, partyTotal)}`"
          >
            <b
              class="inline-grid size-[18px] place-items-center rounded-full bg-(--party) text-[11px] text-(--pt-surface)"
              aria-hidden="true"
            >{{ LETTER[p.key] }}</b>{{ formatShare(p.amount, partyTotal) }}
          </span>
        </dd>
        <dd
          v-else
          class="mt-1 text-[22px] font-semibold"
        >
          —
        </dd>
      </div>
    </dl>
    <dl
      v-if="t.jfc !== 0"
      class="mt-2 flex flex-wrap gap-x-6 gap-y-1 px-1 text-sm"
    >
      <div class="flex items-center gap-1.5">
        <dt class="text-muted">
          Through joint fundraising
        </dt>
        <dd class="font-semibold">
          {{ formatUsd(t.jfc) }}
        </dd>
        <StampInfo
          label="About gifts through joint fundraising"
          :note="`This committee's share of its gifts to joint fundraising committees that reached ${t.jfc_recipients} ${t.jfc_recipients === 1 ? 'candidate' : 'candidates'}. Kept apart from direct contributions and never added to them.`"
          :stamps="[{ asOf: t.jfc_as_of, source: filingSource(j, t.jfc_filing_id) }]"
        />
      </div>
    </dl>
  </div>
</template>

<style scoped>
.figs { grid-template-columns: repeat(auto-fit, minmax(min(100%, 170px), 1fr)); }
</style>
