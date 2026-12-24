<script setup lang="ts">
/*
 * Path to law (design draft): the bill's dated steps on the shared timeline (TimelineList, ported
 * from the UAP Gerb Knowledge Base and restyled). Phases come from the steps themselves (time in
 * the Senate, time in the House, becoming law), so a rebuilt list of steps rebuilds the timeline.
 * A step decided by a recorded vote shows the vote by party in party colors, blue for Democratic
 * and red for Republican, always with the party letter and count, and opens that roll call below.
 */
import type { BillPage, RollCall } from '#shared/types/bill'
import { billTimeline } from '~/utils/bill'
import { partyInfo } from '~/utils/record'

const props = defineProps<{ bill: BillPage }>()
const emit = defineEmits<{ vote: [string] }>()

const timeline = computed(() => billTimeline(props.bill))
const rollCalls = computed(() => new Map(props.bill.roll_calls.map(r => [r.key, r])))

function sides(rc: RollCall) {
  return (['yea', 'nay'] as const).map(p => ({
    position: p,
    total: rc[p],
    parts: rc.by_party.filter(b => b[p] > 0).map(b => ({ party: b.party, count: b[p], info: partyInfo(b.party) }))
  }))
}

function openVote(key: string) {
  emit('vote', key)
  nextTick(() => document.getElementById('h-votes')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }))
}
</script>

<template>
  <section
    class="mt-10"
    aria-labelledby="h-path"
  >
    <h2
      id="h-path"
      class="sec-title"
    >
      Path to law
      <StampInfo
        label="About the path to law"
        note="Main steps from the bill's status record at the Library of Congress, with the roll call for each recorded vote. Party colors show how each party voted."
        :stamps="[{ asOf: bill.as_of, source: 'Congress.gov bill status' }]"
        :link="{ label: 'Bill status record', url: bill.status_url }"
      />
    </h2>
    <TimelineList
      :events="timeline.events"
      :phases="timeline.phases"
      label="Path to law"
      query-key="path"
      help="Scroll through the steps, or click or drag the ruler to move through them. The arrow keys step through the ruler. The filter button shows one chamber or the major steps only."
    >
      <template #entry="{ event }">
        <div
          v-if="event.rollNumber"
          class="mt-2"
        >
          <template v-if="event.rollCallKey && rollCalls.get(event.rollCallKey)">
            <dl class="grid max-w-md gap-1.5">
              <div
                v-for="s in sides(rollCalls.get(event.rollCallKey)!)"
                :key="s.position"
                class="grid grid-cols-[3.6em_minmax(0,1fr)] items-center gap-2 text-xs"
              >
                <dt class="font-semibold">
                  {{ s.position === 'yea' ? 'Yea' : 'Nay' }} {{ s.total }}
                </dt>
                <dd class="flex h-4.5 overflow-hidden rounded-[3px] bg-elevated">
                  <span
                    v-for="part in s.parts"
                    :key="part.party"
                    class="grid min-w-5 place-items-center text-[10px] font-bold text-(--pt-surface)"
                    :class="part.info.cls"
                    :style="{ width: `${(part.count / Math.max(1, s.total)) * 100}%`, background: 'var(--party)' }"
                    :title="`${part.info.name}: ${part.count}`"
                  >{{ part.info.letter }} {{ part.count }}</span>
                </dd>
              </div>
            </dl>
            <UButton
              variant="link"
              color="neutral"
              size="xs"
              class="mt-1 px-0 underline"
              :label="`Open roll call ${event.rollNumber}`"
              @click="openVote(event.rollCallKey)"
            />
          </template>
          <p
            v-else
            class="text-xs text-muted"
          >
            Roll call {{ event.rollNumber }}
          </p>
        </div>
      </template>
    </TimelineList>
  </section>
</template>
