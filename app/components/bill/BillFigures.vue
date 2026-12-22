<script setup lang="ts">
/*
 * Figures strip (design draft): each passage vote, the number of recorded votes, and the days
 * from introduction to law, as separate figures. Lobbying figures live in their own tabs below.
 */
import type { BillPage } from '#shared/types/bill'
import { formatDate } from '~/utils/format'
import { chamberName, daysBetween, rollCallLabel, rollCallSource, tally } from '~/utils/bill'

const props = defineProps<{ bill: BillPage }>()

const passages = computed(() => props.bill.roll_calls.filter(r => r.passage).sort((a, b) => a.voted_on.localeCompare(b.voted_on)))
const recorded = computed(() => props.bill.actions.filter(a => a.roll_number !== null).length)
const introduced = computed(() => props.bill.actions.find(a => a.kind === 'introduced')?.on ?? props.bill.introduced_on)
const law = computed(() => props.bill.actions.find(a => a.kind === 'law')?.on ?? null)
const stamp = computed(() => [{ asOf: props.bill.as_of, source: 'Congress.gov bill status' }])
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
          Recorded votes
          <StampInfo
            label="About recorded votes"
            note="Roll calls on this bill in either chamber, including procedural votes."
            :stamps="stamp"
          />
        </dt>
        <dd class="mt-1 text-[22px] font-semibold tracking-[-0.01em] whitespace-nowrap tabular-nums">
          {{ recorded }}
        </dd>
      </div>
      <div
        v-if="law"
        class="min-w-0 bg-default px-4 pt-3 pb-3.5"
      >
        <dt class="flex items-center gap-1 text-xs text-muted">
          Days from introduction to law
          <StampInfo
            label="About days from introduction to law"
            :note="`Introduced ${formatDate(introduced)}; became law ${formatDate(law)}.`"
            :stamps="stamp"
          />
        </dt>
        <dd class="mt-1 text-[22px] font-semibold tracking-[-0.01em] whitespace-nowrap tabular-nums">
          {{ daysBetween(introduced, law) }}
        </dd>
      </div>
    </dl>
  </section>
</template>

<style scoped>
.figs { grid-template-columns: repeat(auto-fit, minmax(min(100%, 170px), 1fr)); }
</style>
