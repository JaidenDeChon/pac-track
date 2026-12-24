<script setup lang="ts">
/*
 * Bills in an issue as snapping slides (docs/design-drafts/issues.md). Each slide: the bill, its summary
 * and cost lines, its floor votes, the groups in favor and opposed (✓ / ✕ boxes), and money next
 * to votes: this cycle's direct contributions from each side's PACs to the members who voted for
 * and against. Members are those serving now who cast a vote on the roll call.
 */
import type { IssueBill, IssueMember, IssuePage, VoteCast } from '#shared/types/issue'
import type { Column } from '~/components/record/DataTable.vue'
import { formatDate, formatUsd } from '~/utils/format'
import { compactUsd } from '~/utils/money'
import { stateName } from '~/utils/states'
import { tagsFor } from '~/utils/issue'

const props = defineProps<{
  page: IssuePage
  /** Show money next to votes (only for the period the money figures cover). */
  money?: boolean
}>()

const track = useTemplateRef<HTMLElement>('track')
const index = ref(0)
function go(i: number) {
  const el = track.value
  if (!el) return
  const slide = el.children[i] as HTMLElement | undefined
  if (slide) el.scrollTo({ left: slide.offsetLeft - el.offsetLeft, behavior: 'smooth' })
}
function onScroll() {
  const el = track.value
  if (!el) return
  const w = (el.children[0] as HTMLElement | undefined)?.offsetWidth ?? 1
  index.value = Math.round(el.scrollLeft / w)
}

const groupName = (key: string) => props.page.groups.find(g => g.key === key)?.name ?? key
const pacsOf = (key: string) => props.page.groups.find(g => g.key === key)?.committees ?? []

const chamberName = (c: string) => (c === 'senate' ? 'Senate' : 'House')
const memberWord = (b: IssueBill) => (b.moneyChamber === 'senate' ? 'senators' : 'representatives')
const members = computed(() => props.page.data.senators)

const VOTE_LABEL: Record<VoteCast, string> = { yea: 'Voted for', nay: 'Voted against', not_voting: 'Did not vote' }
function voteRows(b: IssueBill) {
  if (!b.moneyChamber || !b.votes.length) return []
  return (['yea', 'nay', 'not_voting'] as VoteCast[]).map((v) => {
    const ms = members.value.filter(m => m.vote === v)
    return {
      vote: v,
      label: VOTE_LABEL[v],
      count: ms.length,
      favor: ms.reduce((s, m) => s + m.fromFavor, 0),
      favorN: ms.filter(m => m.fromFavor).length,
      opposed: ms.reduce((s, m) => s + m.fromOpposed, 0),
      opposedN: ms.filter(m => m.fromOpposed).length
    }
  }).filter(r => r.count)
}

const PARTY_CODE: Record<string, string> = { Democrat: 'DEM', Republican: 'REP', Independent: 'IND' }
const columns: Column<IssueMember>[] = [
  { key: 'name', label: 'Member' },
  { key: 'state', label: 'State', text: m => stateName(m.state), wide: true },
  { key: 'party', label: 'Party', text: m => m.party, wide: true },
  { key: 'vote', label: 'Vote', text: m => VOTE_LABEL[m.vote], nowrap: true },
  { key: 'fromFavor', label: 'From PACs in favor', numeric: true, text: m => formatUsd(m.fromFavor) },
  { key: 'fromOpposed', label: 'From PACs opposed', numeric: true, text: m => formatUsd(m.fromOpposed) }
]
const stamp = computed(() => [{ asOf: props.page.moneyAsOf, source: props.page.moneyFile }])
</script>

<template>
  <section
    class="mt-10"
    aria-labelledby="h-bills"
  >
    <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
      <h2
        id="h-bills"
        class="sec-title"
      >
        Bills
      </h2>
      <div
        v-if="page.bills.length > 1"
        class="flex items-center gap-1 text-sm text-muted"
      >
        <span aria-live="polite">{{ index + 1 }} of {{ page.bills.length }}</span>
        <UButton
          icon="i-lucide-chevron-left"
          color="neutral"
          variant="outline"
          size="sm"
          square
          aria-label="Previous bill"
          :disabled="index === 0"
          @click="go(index - 1)"
        />
        <UButton
          icon="i-lucide-chevron-right"
          color="neutral"
          variant="outline"
          size="sm"
          square
          aria-label="Next bill"
          :disabled="index >= page.bills.length - 1"
          @click="go(index + 1)"
        />
      </div>
    </div>

    <div
      ref="track"
      class="grid snap-x snap-mandatory auto-cols-[min(100%,640px)] grid-flow-col gap-4 overflow-x-auto overscroll-x-contain pb-1.5"
      @scroll.passive="onScroll"
    >
      <article
        v-for="b in page.bills"
        :key="b.key"
        class="card grid snap-start content-start gap-4"
        :aria-label="`${b.number}, ${b.title}`"
      >
        <header>
          <div class="text-xs text-muted">
            <span class="font-mono">{{ b.number }}</span> · {{ b.congress }}th Congress · {{ b.status }}
          </div>
          <h3 class="mt-1 font-heading text-xl">
            {{ b.title }}
          </h3>
          <p class="mt-1.5 text-sm">
            {{ b.doesLine }}
          </p>
          <p class="mt-1 text-sm text-toned">
            {{ b.costLine ?? 'No cost estimate on file.' }}
          </p>
          <p class="mt-1.5 flex flex-wrap gap-x-3 text-xs text-muted">
            <a
              v-for="s in b.sources"
              :key="s.url"
              :href="s.url"
              target="_blank"
              rel="noopener"
              class="underline"
            >{{ s.label }}</a>
          </p>
        </header>

        <div>
          <h4 class="text-xs font-semibold tracking-[0.05em] text-muted uppercase">
            Floor votes
          </h4>
          <ul
            v-if="b.votes.length"
            class="mt-1.5 grid gap-1 text-sm"
          >
            <li
              v-for="v in b.votes"
              :key="v.rollCall"
              class="flex flex-wrap items-baseline gap-x-2"
            >
              <b class="font-semibold">{{ chamberName(v.chamber) }}</b>
              <span>{{ v.yea }} to {{ v.nay }}<span v-if="v.notVoting">, {{ v.notVoting }} not voting</span></span>
              <span class="text-muted">{{ formatDate(v.date) }}</span>
              <a
                :href="v.source.url"
                target="_blank"
                rel="noopener"
                class="text-xs underline"
              >{{ v.rollCall }}</a>
            </li>
          </ul>
          <p
            v-else
            class="mt-1.5 text-sm text-muted"
          >
            No floor vote on record.
          </p>
        </div>

        <div class="grid grid-cols-[repeat(auto-fit,minmax(min(100%,220px),1fr))] gap-2">
          <div
            v-for="side in (['supports', 'opposes'] as const)"
            :key="side"
            class="rounded-md px-3 py-2.5"
            :class="side === 'supports' ? 'bg-(--pt-success-tint)' : 'bg-(--pt-critical-tint)'"
          >
            <div class="flex items-center gap-1.5 text-xs font-semibold">
              <UIcon
                :name="side === 'supports' ? 'i-lucide-check' : 'i-lucide-x'"
                class="size-3.5"
                aria-hidden="true"
              />
              {{ side === 'supports' ? 'In favor' : 'Opposed' }}
            </div>
            <div
              v-if="tagsFor(page, b.key, side).length"
              class="mt-2 flex flex-wrap gap-1.5"
            >
              <UPopover
                v-for="t in tagsFor(page, b.key, side)"
                :key="t.group"
                :content="{ side: 'top', align: 'start' }"
              >
                <button
                  type="button"
                  class="flex cursor-pointer items-center gap-1.5 rounded-full bg-default py-0.5 pr-2.5 pl-0.5 text-xs font-medium ring-1 ring-(--pt-rule) transition-shadow duration-200 hover:ring-2 hover:ring-(--pt-brass) data-[state=open]:ring-2 data-[state=open]:ring-(--pt-brass)"
                  :aria-label="`${groupName(t.group)}: ${t.stance} ${b.number}`"
                >
                  <RecordCommitteeAvatar
                    :name="groupName(t.group)"
                    size="sm"
                  />
                  {{ groupName(t.group) }}
                </button>
                <template #content>
                  <div class="max-w-80 space-y-2 p-3 text-sm">
                    <p class="font-semibold">
                      {{ groupName(t.group) }}
                    </p>
                    <p class="text-xs font-semibold tracking-[0.05em] text-muted uppercase">
                      Group's statement
                    </p>
                    <p>
                      <span
                        class="inline-block rounded-sm px-1.5 text-xs font-semibold"
                        :class="t.stance === 'supports' ? 'bg-(--pt-success-tint)' : 'bg-(--pt-critical-tint)'"
                      >{{ t.stance === 'supports' ? 'Supports' : 'Opposes' }}</span>
                      {{ b.number }}, {{ b.title }}.
                    </p>
                    <blockquote
                      v-if="t.excerpt"
                      class="border-l-2 border-default pl-2 text-toned"
                    >
                      "{{ t.excerpt }}"
                    </blockquote>
                    <p class="text-xs text-toned">
                      Source:
                      <a
                        :href="t.source.url"
                        target="_blank"
                        rel="noopener"
                        class="underline"
                      >{{ t.source.label }}</a><span v-if="t.source.date">, {{ formatDate(t.source.date) }}</span>.
                      Checked against the source {{ formatDate(t.checkedOn) }}.
                    </p>
                    <p class="text-xs text-toned">
                      This is the group's own statement. Its PACs, {{ pacsOf(t.group).map(c => `${c.name} (${c.committeeId})`).join('; ') }}, are counted on this side below; what each PAC gave is under Positions on file.
                    </p>
                  </div>
                </template>
              </UPopover>
            </div>
            <p
              v-else
              class="mt-2 text-sm text-muted"
            >
              —
            </p>
          </div>
        </div>

        <div v-if="money">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h4 class="flex items-center gap-1 text-xs font-semibold tracking-[0.05em] text-muted uppercase">
              Money next to votes, {{ page.cycle }}
              <StampInfo
                label="About money next to votes"
                :note="b.moneyChamber ? `Direct contributions in ${page.cycle} from the PACs of groups on each side of ${b.number}, to ${memberWord(b)} serving now who were in the ${chamberName(b.moneyChamber)} for the vote. Direct money only; outside spending is listed separately below.` : 'Shown when the bill has a floor vote.'"
                :stamps="b.moneyChamber ? stamp : []"
              />
            </h4>
            <RecordTableDialog
              v-if="b.moneyChamber && b.votes.length"
              :title="`${chamberName(b.moneyChamber)} votes on ${b.number} and ${page.cycle} money`"
              :description="`Members serving now who were in the ${chamberName(b.moneyChamber)} for the vote. Direct contributions from each side's PACs.`"
            >
              <RecordDataTable
                :columns="columns"
                :rows="members"
                caption="Members, their votes, and direct contributions from each side's PACs"
                initial-sort="fromOpposed"
                :row-key="m => m.bioguide"
              >
                <template #cell-party="{ row }">
                  <PartyChip :party="PARTY_CODE[row.party] ?? row.party" />
                </template>
              </RecordDataTable>
            </RecordTableDialog>
          </div>
          <table
            v-if="voteRows(b).length"
            class="mt-2 w-full text-sm"
          >
            <caption class="sr-only">
              Direct contributions by how members voted
            </caption>
            <thead class="text-xs text-muted">
              <tr>
                <th
                  scope="col"
                  class="py-1 text-left font-medium"
                >
                  {{ chamberName(b.moneyChamber!) }} members serving now
                </th>
                <th
                  scope="col"
                  class="py-1 text-right font-medium"
                >
                  From PACs in favor
                </th>
                <th
                  scope="col"
                  class="py-1 text-right font-medium"
                >
                  From PACs opposed
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="r in voteRows(b)"
                :key="r.vote"
                class="border-t border-default"
              >
                <th
                  scope="row"
                  class="py-1.5 text-left font-normal"
                >
                  <b class="font-semibold">{{ r.label }}</b>
                  <small class="ml-1 text-xs text-muted">{{ r.count }} {{ memberWord(b) }}</small>
                </th>
                <td class="py-1.5 text-right whitespace-nowrap">
                  <template v-if="r.favor">
                    <b class="font-semibold">{{ compactUsd(r.favor) }}</b>
                    <small class="block text-xs text-muted">to {{ r.favorN }}</small>
                  </template>
                  <span
                    v-else
                    class="text-muted"
                  >—</span>
                </td>
                <td class="py-1.5 text-right whitespace-nowrap">
                  <template v-if="r.opposed">
                    <b class="font-semibold">{{ compactUsd(r.opposed) }}</b>
                    <small class="block text-xs text-muted">to {{ r.opposedN }}</small>
                  </template>
                  <span
                    v-else
                    class="text-muted"
                  >—</span>
                </td>
              </tr>
            </tbody>
          </table>
          <p
            v-else
            class="mt-2 text-sm text-muted"
          >
            — No floor vote, so no money is set beside votes.
          </p>
        </div>
      </article>
    </div>
  </section>
</template>
