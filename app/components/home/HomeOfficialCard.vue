<script setup lang="ts">
/*
 * One of the reader's officials: who they are, then their newest votes, contributions from committees and
 * outside spending. The kinds of money are separate lists, and no list has a total. With no official it is
 * the card's skeleton, which takes the same space.
 */
import type { LatestOfficial } from '#shared/types/latest'
import { committeeKind, donorHref, initials, personHref } from '#shared/utils/search'
import { POSITION_COLOR, POSITION_LABEL } from '~/utils/bill'
import { formatDate } from '~/utils/format'
import { formatAmount, STANCE_LABEL, voteOutcome, voteSource, voteSubject } from '~/utils/latest'
import { filingSource, partyInfo, titleCaseName } from '~/utils/record'

defineProps<{
  official?: LatestOfficial
  office?: string
  /** How many officials could hold this seat for the reader: more than 1 until they pick a district. */
  possible?: number
}>()
</script>

<template>
  <article
    class="card"
    :aria-labelledby="official ? `official-${official.slug}` : undefined"
  >
    <header class="flex h-18 items-center gap-3">
      <template v-if="official">
        <span
          class="grid size-14 shrink-0 place-items-center rounded-lg border-b-3 border-(--party) bg-elevated font-display text-2xl text-toned"
          :class="partyInfo(official.party).cls"
          aria-hidden="true"
        >{{ initials(official.name) }}</span>
        <div class="min-w-0">
          <h2
            :id="`official-${official.slug}`"
            class="truncate text-base leading-snug font-semibold"
          >
            <NuxtLink
              :to="personHref(official.slug)"
              class="underline"
            >
              {{ official.name }}
            </NuxtLink>
          </h2>
          <p class="truncate text-xs text-muted">
            {{ office }}
          </p>
          <p class="mt-1.5 flex items-center gap-1.5">
            <PartyChip :party="official.party" />
            <span
              v-if="possible && possible > 1"
              class="rounded-full border border-default px-2 text-xs leading-5 whitespace-nowrap text-toned"
            >1 of {{ possible }} possible</span>
          </p>
        </div>
      </template>
      <template v-else>
        <USkeleton class="size-14 shrink-0 rounded-lg" />
        <div class="space-y-2">
          <USkeleton class="h-4 w-36" />
          <USkeleton class="h-3 w-40" />
          <USkeleton class="h-4 w-24" />
        </div>
      </template>
    </header>

    <div class="mt-4 grid grid-cols-1 gap-5">
      <HomeLatestList
        title="Newest votes"
        note="Roll-call votes, where each member's vote is recorded by name. Voice votes are not."
        :list="official?.votes ?? null"
        size="vote"
        :row-key="v => `${v.chamber}-${v.session}-${v.roll_number}`"
      >
        <template #default="{ row: v }">
          <div class="flex h-5 items-center gap-2 text-sm">
            <i
              class="size-2.5 shrink-0 rounded-full"
              :class="{ 'border border-dashed border-(--pt-ink-3)': v.position === 'not_voting' }"
              :style="{ background: POSITION_COLOR[v.position] }"
              aria-hidden="true"
            />
            <b class="font-semibold">{{ POSITION_LABEL[v.position] }}</b>
            <span class="text-xs text-muted">{{ formatDate(v.voted_on) }}</span>
            <span class="ml-auto">
              <StampInfo
                :label="`About ${voteSource(v)}`"
                :title="voteSubject(v)"
                :note="voteOutcome(v)"
                :stamps="[{ asOf: v.as_of, source: voteSource(v) }]"
                :link="{ label: 'Roll call record', url: v.source_url }"
              />
            </span>
          </div>
          <p class="mt-1 line-clamp-2 min-h-10 text-sm leading-5">
            {{ voteSubject(v) }}
          </p>
          <p class="mt-1 truncate text-xs text-muted">
            {{ voteOutcome(v) }}
          </p>
        </template>
      </HomeLatestList>

      <HomeLatestList
        title="PACs and parties"
        note="The newest contributions to the campaign from PACs, parties and other committees. Contributions from individuals are on the full record."
        :list="official?.contributions ?? null"
        size="money"
        :row-key="c => String(c.id)"
      >
        <template #default="{ row: c }">
          <div class="flex items-baseline justify-between gap-3 text-sm">
            <NuxtLink
              :to="donorHref(c.from.slug)"
              class="truncate underline"
            >
              {{ titleCaseName(c.from.name) }}
            </NuxtLink>
            <b class="font-semibold whitespace-nowrap tabular-nums">{{ formatAmount(c.amount) }}</b>
          </div>
          <div class="mt-1 flex items-center gap-1 text-xs text-muted">
            <span class="truncate">{{ c.amount < 0 ? 'Refund' : committeeKind(c.from) }}{{ c.contributed_on ? ` · ${formatDate(c.contributed_on)}` : '' }}</span>
            <span class="ml-auto">
              <StampInfo
                :label="`Source of ${formatAmount(c.amount)} from ${titleCaseName(c.from.name)}`"
                :title="titleCaseName(c.from.name)"
                :note="c.amount < 0 ? `${committeeKind(c.from)}. Money the campaign gave back.` : committeeKind(c.from)"
                :stamps="[{ asOf: c.as_of, source: filingSource(c.from.jurisdiction, c.filing_id) }]"
              />
            </span>
          </div>
        </template>
      </HomeLatestList>

      <HomeLatestList
        title="Outside spending"
        note="The newest independent spending for or against the candidate. It does not go to the campaign, and is separate from contributions."
        :list="official?.outside ?? null"
        size="money"
        :row-key="o => String(o.id)"
      >
        <template #default="{ row: o }">
          <div class="flex items-baseline justify-between gap-3 text-sm">
            <NuxtLink
              :to="donorHref(o.by.slug)"
              class="truncate underline"
            >
              {{ titleCaseName(o.by.name) }}
            </NuxtLink>
            <b class="font-semibold whitespace-nowrap tabular-nums">{{ formatAmount(o.amount) }}</b>
          </div>
          <div class="mt-1 flex items-center gap-1 text-xs text-muted">
            <UIcon
              :name="o.stance === 'supports' ? 'i-lucide-check' : 'i-lucide-x'"
              class="size-3.5"
            />
            <span>{{ STANCE_LABEL[o.stance] }}{{ o.spent_on ? ` · ${formatDate(o.spent_on)}` : '' }}</span>
            <span class="ml-auto">
              <StampInfo
                :label="`Source of ${formatAmount(o.amount)} by ${titleCaseName(o.by.name)}`"
                :title="titleCaseName(o.by.name)"
                :note="o.purpose ?? undefined"
                :stamps="[{ asOf: o.as_of, source: filingSource('us', o.filing_id) }]"
              />
            </span>
          </div>
        </template>
      </HomeLatestList>
    </div>

    <NuxtLink
      v-if="official"
      :to="personHref(official.slug)"
      class="mt-4 inline-block text-sm leading-5 font-medium underline"
      :aria-label="`Full record of ${official.name}`"
    >
      Full record
    </NuxtLink>
    <USkeleton
      v-else
      class="mt-4 h-5 w-20"
    />
  </article>
</template>
