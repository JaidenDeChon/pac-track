<script setup lang="ts">
/*
 * Votes (design draft): every roll call on the bill, passage votes first. The chosen roll call
 * (`vote` in the URL) shows its tally, one dot per member grouped by position with the party
 * letter inside (party colors stay on party chips only), counts by party, and a table of every
 * member. Positions use chart colors, never party or status colors.
 */
import type { BillMember, BillPage, RollCall, VotePosition } from '#shared/types/bill'
import type { Column } from '../record/DataTable.vue'
import { formatDate } from '~/utils/format'
import { chamberName, POSITION_COLOR, POSITION_LABEL, POSITIONS, rollCallLabel, rollCallSource } from '~/utils/bill'
import { partyInfo } from '~/utils/record'

const props = defineProps<{
  bill: BillPage
  rollCall: RollCall
}>()
const emit = defineEmits<{ vote: [string] }>()

const ordered = computed(() => [...props.bill.roll_calls].sort((a, b) =>
  Number(b.passage) - Number(a.passage) || b.voted_on.localeCompare(a.voted_on)))

const PARTY_ORDER = ['REP', 'DEM', 'IND']
const partyRank = (p: string | null) => {
  const i = PARTY_ORDER.indexOf(p ?? '')
  return i === -1 ? PARTY_ORDER.length : i
}

const counts = computed(() => POSITIONS
  .map(p => ({ position: p, count: props.rollCall[p] }))
  .filter(c => c.count > 0))
const total = computed(() => counts.value.reduce((s, c) => s + c.count, 0))

const groups = computed(() => counts.value.map(c => ({
  ...c,
  members: props.rollCall.members
    .filter(m => m.position === c.position)
    .sort((a, b) => partyRank(a.party) - partyRank(b.party) || a.name.localeCompare(b.name))
})))

const partyRows = computed(() => props.rollCall.by_party)
const shownPositions = computed<VotePosition[]>(() => POSITIONS.filter(p => props.rollCall[p] > 0))

const letter = (m: BillMember) => (m.party ? partyInfo(m.party).letter : '')
const who = (m: BillMember) => `${m.name}${m.party ? ` (${partyInfo(m.party).letter}${m.state ? `-${m.state}` : ''})` : ''}`

// Table ---------------------------------------------------------------------
const filter = ref('')
const tableRows = computed(() => {
  const q = filter.value.trim().toLowerCase()
  return props.rollCall.members.filter(m => !q || m.name.toLowerCase().includes(q) || (m.state ?? '').toLowerCase() === q)
})
const columns = computed<Column<BillMember>[]>(() => [
  { key: 'name', label: 'Member' },
  { key: 'party', label: 'Party', sort: r => r.party ?? 'ZZZ', text: r => r.party ? partyInfo(r.party).name : '—' },
  { key: 'state', label: 'State', text: r => r.state ?? '—', wide: true },
  { key: 'position', label: 'Vote', sort: r => POSITIONS.indexOf(r.position), text: r => POSITION_LABEL[r.position] }
])
</script>

<template>
  <section
    class="mt-10"
    aria-labelledby="h-votes"
  >
    <h2
      id="h-votes"
      class="sec-title scroll-mt-24"
    >
      Votes
    </h2>

    <div
      class="mt-4 flex gap-2 overflow-x-auto pb-1"
      role="group"
      aria-label="Roll call"
    >
      <button
        v-for="rc in ordered"
        :key="rc.key"
        type="button"
        class="grid min-w-44 flex-none cursor-pointer gap-0.5 rounded-md border px-3 py-2 text-left text-sm transition-colors duration-200"
        :class="rc.key === rollCall.key ? 'border-(--pt-ink) bg-elevated' : 'border-default hover:bg-elevated'"
        :aria-pressed="rc.key === rollCall.key"
        @click="emit('vote', rc.key)"
      >
        <span class="text-xs text-muted">{{ chamberName(rc.chamber) }} · {{ formatDate(rc.voted_on) }}</span>
        <span class="font-semibold">{{ rc.passage ? 'Passage' : rc.question.startsWith('On Cloture') ? 'Cloture' : 'Other vote' }}</span>
        <span class="text-xs text-toned tabular-nums">{{ rc.yea }} yea · {{ rc.nay }} nay</span>
      </button>
    </div>

    <div class="card mt-3">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="min-w-0">
          <h3 class="card-title mb-1">
            {{ rollCallLabel(rollCall) }}
            <StampInfo
              :label="`About ${rollCallLabel(rollCall)}`"
              :title="rollCall.question"
              :note="`Result: ${rollCall.result}.`"
              :stamps="[{ asOf: rollCall.as_of, source: rollCallSource(rollCall) }]"
              :link="{ label: 'Roll call record', url: rollCall.source_url }"
            />
          </h3>
          <p class="text-sm text-toned">
            {{ rollCall.question }} · <b class="font-semibold text-default">{{ rollCall.result }}</b>
          </p>
        </div>
        <RecordTableDialog
          :title="rollCallLabel(rollCall)"
          :description="rollCall.question"
        >
          <UInput
            v-model="filter"
            icon="i-lucide-search"
            placeholder="Filter by name or state"
            class="mb-3 w-full max-w-72"
            aria-label="Filter members"
          />
          <RecordDataTable
            :columns="columns"
            :rows="tableRows"
            :caption="`Votes on ${rollCallLabel(rollCall)}`"
            initial-sort="name"
            initial-dir="asc"
            :row-key="r => r.key"
          >
            <template #cell-name="{ row }">
              <NuxtLink
                v-if="row.slug"
                :to="`/officials/${row.slug}`"
                class="underline"
              >
                {{ row.name }}
              </NuxtLink>
              <template v-else>
                {{ row.name }}
              </template>
            </template>
            <template #cell-party="{ row }">
              <PartyChip
                v-if="row.party"
                :party="row.party"
              />
              <span
                v-else
                class="text-muted"
              >—</span>
            </template>
          </RecordDataTable>
        </RecordTableDialog>
      </div>

      <dl class="mt-4 flex flex-wrap gap-x-6 gap-y-2">
        <div
          v-for="c in counts"
          :key="c.position"
          class="flex items-center gap-2"
        >
          <i
            class="size-3 rounded-full"
            :class="c.position === 'not_voting' ? 'border border-dashed border-(--pt-ink-3)' : ''"
            :style="{ background: POSITION_COLOR[c.position] }"
            aria-hidden="true"
          />
          <dt class="text-sm text-muted">
            {{ POSITION_LABEL[c.position] }}
          </dt>
          <dd class="text-xl font-semibold tabular-nums">
            {{ c.count }}
          </dd>
        </div>
      </dl>

      <div
        class="mt-3 flex h-2.5 overflow-hidden rounded-[3px] bg-elevated"
        aria-hidden="true"
      >
        <span
          v-for="c in counts"
          :key="c.position"
          class="h-full"
          :style="{ width: `${(c.count / total) * 100}%`, background: POSITION_COLOR[c.position] }"
        />
      </div>

      <div
        v-if="rollCall.members.length"
        class="mt-5 grid gap-4"
      >
        <div
          v-for="g in groups"
          :key="g.position"
        >
          <div class="mb-1.5 text-xs font-semibold tracking-[0.05em] text-muted uppercase">
            {{ POSITION_LABEL[g.position] }} · {{ g.count }}
          </div>
          <ul
            class="flex flex-wrap gap-1"
            :aria-label="`${POSITION_LABEL[g.position]}: ${g.members.map(who).join(', ')}`"
          >
            <li
              v-for="m in g.members"
              :key="m.key"
              class="inline-grid size-4 place-items-center rounded-full text-[9px] font-bold"
              :class="g.position === 'not_voting' ? 'border border-dashed border-(--pt-ink-3) text-(--pt-ink-3)' : 'text-(--pt-surface)'"
              :style="g.position === 'not_voting' ? undefined : { background: POSITION_COLOR[g.position] }"
              :title="who(m)"
              aria-hidden="true"
            >
              {{ letter(m) }}
            </li>
          </ul>
        </div>
      </div>

      <div class="mt-5 overflow-x-auto">
        <table class="w-full max-w-xl border-collapse text-sm">
          <caption class="sr-only">
            Votes by party
          </caption>
          <thead>
            <tr class="border-b border-default">
              <th
                scope="col"
                class="py-1.5 pr-2 text-left font-semibold"
              >
                Party
              </th>
              <th
                v-for="p in shownPositions"
                :key="p"
                scope="col"
                class="px-2 py-1.5 text-right font-semibold"
              >
                {{ POSITION_LABEL[p] }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="r in partyRows"
              :key="r.party"
              class="border-b border-default"
            >
              <th
                scope="row"
                class="py-1.5 pr-2 text-left font-normal"
              >
                <PartyChip :party="r.party" />
              </th>
              <td
                v-for="p in shownPositions"
                :key="p"
                class="px-2 py-1.5 text-right tabular-nums"
              >
                {{ r[p] }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </section>
</template>
