<script setup lang="ts">
/*
 * Race card (DESIGN.md, Race card): photo or initials with the party line, name, party and status,
 * two figures never added together (From PACs, Outside spending for, with spending against in its
 * popover), PAC support by issue, and the Full record link.
 */
import type { RaceCandidate } from '#shared/types/race'
import { formatDate, formatUsd } from '~/utils/format'
import { ISSUES } from '~/utils/issues'
import { compactUsd } from '~/utils/money'
import { filingSource, partyInfo, personInitials } from '~/utils/record'
import { candidateResult } from '~/utils/race'

const props = defineProps<{
  candidate: RaceCandidate
  jurisdiction: string
  year: number
  /** Reader's issue slugs, in order. */
  issues: readonly string[]
}>()

const c = computed(() => props.candidate)
const party = computed(() => partyInfo(c.value.party))
const t = computed(() => c.value.totals)

const status = computed(() => {
  if (c.value.withdrew_on) return 'Withdrew'
  return c.value.status === 'incumbent' ? 'Incumbent' : 'Challenger'
})
const result = computed(() => candidateResult(c.value))

/** Vote share from an unofficial result, with its sources for the ⓘ. */
const vote = computed(() => {
  const call = c.value.call
  if (!call || call.pct === null) return null
  const stamps: { label: string, asOf: string | null, source: string }[] = [{ label: 'Votes', asOf: call.as_of, source: `civicAPI race ${call.source_race_id}` }]
  if (call.confirmed && call.confirm_source_url) stamps.push({ label: 'Call checked against', asOf: call.confirm_as_of, source: 'state results file (pushbuild/us-2026-election-results)' })
  return {
    text: `${Number(call.pct).toFixed(1)}% of the vote`,
    title: call.votes !== null ? `${call.votes.toLocaleString('en-US')} votes, ${Number(call.pct).toFixed(1)}%` : `${Number(call.pct).toFixed(1)}%`,
    note: `Unofficial until the state certifies. Results from civicAPI${call.percent_reporting !== null ? `, ${Number(call.percent_reporting).toFixed(0)}% reporting` : ''}.${call.confirmed ? ' Won or Lost is shown because the call matches the state\'s own results.' : ' Not yet checked against the state\'s own results, so no Won or Lost is shown.'}`,
    stamps
  }
})

const pac = computed(() => ({
  amount: Number(t.value?.direct_pac) || 0,
  loaded: Boolean(t.value?.direct_as_of),
  stamps: [{ asOf: t.value?.direct_as_of, source: filingSource(props.jurisdiction, t.value?.direct_filing_id) }]
}))
const outside = computed(() => ({
  supports: Number(t.value?.outside_support) || 0,
  opposes: Number(t.value?.outside_oppose) || 0,
  loaded: Boolean(t.value?.outside_as_of),
  stamps: [{ asOf: t.value?.outside_as_of, source: filingSource(props.jurisdiction, t.value?.outside_filing_id) }]
}))

const issueRows = computed(() => props.issues.map(slug => ISSUES.find(i => i.slug === slug)).filter(i => !!i))
</script>

<template>
  <article
    class="flex min-w-0 flex-col overflow-hidden rounded-md border border-default bg-default"
    :class="party.cls"
    :aria-labelledby="`rc-${c.slug}`"
  >
    <div
      class="relative grid aspect-[4/3] place-items-center border-b-4 border-(--party) bg-elevated"
      role="img"
      :aria-label="`Initials of ${c.full_name}; no portrait on file`"
    >
      <span class="font-display text-[clamp(44px,6vw,64px)] text-muted">{{ personInitials(c.first_name, c.last_name) }}</span>
    </div>

    <div class="flex flex-1 flex-col gap-3 p-4">
      <div>
        <h3
          :id="`rc-${c.slug}`"
          class="text-lg leading-tight font-extrabold tracking-[-0.02em]"
        >
          {{ c.full_name }}
        </h3>
        <div class="mt-1.5 flex flex-wrap items-center gap-1.5">
          <PartyChip :party="c.party" />
          <span
            v-if="result"
            class="status-pill font-semibold"
            :class="result === 'won' ? 'border-(--pt-ink)! bg-(--pt-ink) text-(--pt-surface)!' : ''"
          >{{ result === 'won' ? 'Won' : 'Lost' }}</span>
          <span class="status-pill">{{ status }}</span>
          <span
            v-if="c.withdrew_on"
            class="text-xs text-muted"
          >{{ formatDate(c.withdrew_on) }}</span>
        </div>
        <div
          v-if="vote"
          class="mt-1 flex items-center gap-0.5 text-sm text-toned"
        >
          {{ vote.text }} <span class="text-xs text-muted">· Unofficial</span>
          <StampInfo
            :label="`About the vote for ${c.full_name}`"
            :title="vote.title"
            :note="vote.note"
            :stamps="vote.stamps"
          />
        </div>
      </div>

      <dl class="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-default bg-(--pt-rule)">
        <div class="min-w-0 bg-default px-3 py-2.5">
          <dt class="flex items-center gap-0.5 text-xs text-muted">
            From PACs, {{ year }}
            <StampInfo
              :label="`About From PACs for ${c.full_name}`"
              :title="pac.loaded ? `From PACs: ${formatUsd(pac.amount)}` : 'From PACs'"
              note="Direct contributions from PACs and other non-party committees, net of refunds."
              :stamps="pac.stamps"
            />
          </dt>
          <dd class="mt-0.5 text-lg font-semibold whitespace-nowrap">
            {{ pac.loaded ? compactUsd(pac.amount) : '—' }}
          </dd>
        </div>
        <div class="min-w-0 bg-default px-3 py-2.5">
          <dt class="flex items-center gap-0.5 text-xs text-muted">
            Outside spending for
            <StampInfo
              :label="`About outside spending for ${c.full_name}`"
              :title="outside.loaded ? `For: ${formatUsd(outside.supports)} · Against: ${formatUsd(outside.opposes)}` : 'Outside spending'"
              note="Independent expenditures supporting the candidate. Spending against the candidate is its own amount, shown above. Spent by others, not received by the campaign."
              :stamps="outside.stamps"
            />
          </dt>
          <dd class="mt-0.5 text-lg font-semibold whitespace-nowrap">
            {{ outside.loaded ? compactUsd(outside.supports) : '—' }}
          </dd>
        </div>
      </dl>

      <div v-if="issueRows.length">
        <h4 class="text-xs font-semibold tracking-[0.05em] text-muted uppercase">
          PAC support by issue
        </h4>
        <dl class="mt-1.5 grid gap-1 text-sm">
          <div
            v-for="i in issueRows"
            :key="i.slug"
            class="flex flex-wrap gap-x-1.5"
          >
            <dt class="font-medium">
              {{ i.name }}:
            </dt>
            <dd class="text-muted italic">
              Unavailable
            </dd>
          </div>
        </dl>
      </div>

      <NuxtLink
        :to="`/officials/${c.slug}?cycle=${year}`"
        class="mt-auto inline-flex items-center gap-1 pt-1 text-sm font-semibold underline"
      >
        Full record
        <UIcon
          name="i-lucide-arrow-right"
          class="size-4"
          aria-hidden="true"
        />
      </NuxtLink>
    </div>
  </article>
</template>

<style scoped>
.status-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border: 1px solid var(--pt-rule);
  border-radius: 999px;
  font-size: 12px;
  font-weight: 500;
  color: var(--pt-ink-2);
}
</style>
