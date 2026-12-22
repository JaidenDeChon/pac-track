<script setup lang="ts">
/*
 * Figures strip (design draft): each passage vote, the lobbying filings that name the bill,
 * and the LD-203 contributions to voting members, as separate figures. Counts and money are
 * different kinds and never added together.
 */
import type { BillPage } from '#shared/types/bill'
import { formatUsd } from '~/utils/format'
import { compactUsd, sumUsd } from '~/utils/money'
import { chamberName, rollCallLabel, rollCallSource, tally } from '~/utils/bill'

const props = defineProps<{ bill: BillPage }>()

const passages = computed(() => props.bill.roll_calls.filter(r => r.passage).sort((a, b) => a.voted_on.localeCompare(b.voted_on)))
const ld203 = computed(() => sumUsd(props.bill.contributions.map(c => c.amount)))
const ld203Stamps = computed(() => props.bill.contribution_reports.map(r => ({ label: `${r.organization}, ${r.period}`, asOf: r.as_of, source: `LDA filing ${r.filing_uuid}` })))
</script>

<template>
  <section
    class="mt-10"
    aria-label="Figures"
  >
    <dl class="figs grid gap-px overflow-hidden rounded-md border border-default bg-(--pt-rule)">
      <div
        v-for="rc in passages"
        :key="rc.key"
        class="min-w-0 bg-default px-4 pt-3 pb-3.5"
      >
        <dt class="flex items-center gap-1 text-xs text-muted">
          {{ chamberName(rc.chamber) }} passage
          <StampInfo
            :label="`About the ${chamberName(rc.chamber)} passage vote`"
            :title="rollCallLabel(rc)"
            :note="`${rc.yea} yea, ${rc.nay} nay${rc.present ? `, ${rc.present} present` : ''}, ${rc.not_voting} not voting. ${rc.result}.`"
            :stamps="[{ asOf: rc.as_of, source: rollCallSource(rc) }]"
          />
        </dt>
        <dd class="mt-1 text-[22px] font-semibold tracking-[-0.01em] whitespace-nowrap tabular-nums">
          {{ tally(rc) }}
        </dd>
      </div>
      <div class="min-w-0 bg-default px-4 pt-3 pb-3.5">
        <dt class="flex items-center gap-1 text-xs text-muted">
          Lobbying filings naming it
          <StampInfo
            label="About lobbying filings"
            :note="bill.lobbying.method"
            :stamps="[{ asOf: bill.lobbying.as_of, source: bill.lobbying.source }]"
          />
        </dt>
        <dd class="mt-1 text-[22px] font-semibold tracking-[-0.01em] whitespace-nowrap tabular-nums">
          {{ bill.lobbying.filings.toLocaleString('en-US') }}
        </dd>
      </div>
      <div class="min-w-0 bg-default px-4 pt-3 pb-3.5">
        <dt class="flex items-center gap-1 text-xs text-muted">
          From lobbying groups' PACs
          <StampInfo
            label="About contributions from lobbying groups' PACs"
            :title="formatUsd(ld203)"
            note="Contributions that organizations lobbying on this bill reported on their LD-203 forms, to members who voted on it. Reported under the lobbying law, a separate kind from FEC contributions; never added to them."
            :stamps="ld203Stamps"
          />
        </dt>
        <dd class="mt-1 text-[22px] font-semibold tracking-[-0.01em] whitespace-nowrap">
          {{ compactUsd(ld203) }}
        </dd>
      </div>
    </dl>
  </section>
</template>

<style scoped>
.figs { grid-template-columns: repeat(auto-fit, minmax(min(100%, 170px), 1fr)); }
</style>
