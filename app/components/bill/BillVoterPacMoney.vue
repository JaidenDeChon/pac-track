<script setup lang="ts">
/*
 * PAC money to the members who voted (design draft, maintainer's call Dec 22, 2026): each voter's
 * contributions from PACs and other committees in the current cycle, as the campaign reported
 * them (FEC candidate summary, the "reported receipts" line on record pages), split by how they
 * voted on the chosen roll call. It is all PAC money, not tied to this bill, so it is
 * labeled that way and kept apart from the lobbying groups' LD-203 money; the two are never added.
 * Each member's figure keeps its own data date and FEC source in the table.
 */
import type { BillMember, BillPage, MemberPacMoney, RollCall, VotePosition } from '#shared/types/bill'
import type { Column } from '../record/DataTable.vue'
import { CURRENT_CYCLE } from '#shared/utils/period'
import { formatDate, formatUsd } from '~/utils/format'
import { compactUsd, sumUsd } from '~/utils/money'
import { POSITION_COLOR, POSITION_LABEL, POSITIONS, rollCallLabel } from '~/utils/bill'
import { partyInfo } from '~/utils/record'

const props = defineProps<{
  bill: BillPage
  rollCall: RollCall
}>()

type Row = BillMember & { pac_money: MemberPacMoney }
const withMoney = computed(() => props.rollCall.members.filter((m): m is Row => m.pac_money !== null))
const cycle = computed(() => withMoney.value[0]?.pac_money.cycle ?? CURRENT_CYCLE)

function median(values: number[]): number {
  if (!values.length) return 0
  const v = [...values].sort((a, b) => a - b)
  const mid = Math.floor(v.length / 2)
  return v.length % 2 ? v[mid]! : (v[mid - 1]! + v[mid]!) / 2
}

const sides = computed(() => POSITIONS.filter(p => p !== 'not_voting' && props.rollCall[p] > 0).map((p) => {
  const list = withMoney.value.filter(m => m.position === p)
  const amounts = list.map(m => m.pac_money.from_pacs)
  return { position: p, voters: props.rollCall[p], filed: list.length, total: sumUsd(amounts), median: median(amounts) }
}))
const maxMedian = computed(() => Math.max(1, ...sides.value.map(s => s.median)))

const latest = computed(() => withMoney.value.reduce<string | null>((d, m) => (!d || m.pac_money.as_of > d ? m.pac_money.as_of : d), null))

const columns: Column<Row>[] = [
  { key: 'name', label: 'Member' },
  { key: 'party', label: 'Party', sort: r => r.party ?? 'ZZZ', text: r => r.party ? partyInfo(r.party).name : '—', wide: true },
  { key: 'position', label: 'Vote', sort: r => POSITIONS.indexOf(r.position), text: r => POSITION_LABEL[r.position] },
  { key: 'from_pacs', label: `From PACs, ${CURRENT_CYCLE}`, numeric: true, sort: r => r.pac_money.from_pacs, text: r => formatUsd(r.pac_money.from_pacs) },
  { key: 'stamp', label: 'Data', wide: true, sort: r => r.pac_money.as_of, text: r => `Through ${formatDate(r.pac_money.as_of)} · ${r.pac_money.source}` }
]
const dot = (p: VotePosition) => POSITION_COLOR[p]
</script>

<template>
  <section
    class="mt-10"
    aria-labelledby="h-voter-pacs"
  >
    <h2
      id="h-voter-pacs"
      class="sec-title"
    >
      All PAC money to the members who voted
      <StampInfo
        label="About all PAC money to the members who voted"
        :note="`Contributions from PACs and other committees to each member's campaign in ${cycle}, as the campaign reported them to the FEC (the same line as the reported receipts on their record page). This is all PAC money to the campaign, not tied to this bill, and a separate figure from the lobbying groups' money; the two are never added. Each member's report date and FEC source are in the table.`"
        :stamps="latest ? [{ label: 'Latest report', asOf: latest, source: withMoney[0]?.pac_money.source.split(',')[0] ?? null }] : []"
      />
    </h2>
    <p class="mt-1 text-sm text-muted">
      {{ rollCallLabel(rollCall) }} · {{ cycle }} · Not tied to this bill
    </p>

    <div
      v-if="!withMoney.length"
      class="card mt-4 text-sm text-toned"
    >
      Campaign totals for the members who voted on this roll call are not loaded yet.
    </div>
    <div
      v-else
      class="card mt-4"
    >
      <div class="flex flex-wrap items-start justify-between gap-2">
        <h3 class="card-title mb-3">
          From PACs, by how members voted
        </h3>
        <RecordTableDialog
          :title="`From PACs, ${cycle}: members who voted`"
          :description="`${rollCallLabel(rollCall)}. All PAC money to each campaign, not tied to this bill.`"
        >
          <RecordDataTable
            :columns="columns"
            :rows="withMoney"
            caption="Each voter's PAC money this cycle"
            initial-sort="from_pacs"
            :row-key="r => r.key"
          />
        </RecordTableDialog>
      </div>
      <ul class="grid gap-4">
        <li
          v-for="s in sides"
          :key="s.position"
          class="grid gap-1.5"
        >
          <div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
            <span class="flex items-center gap-2 font-semibold">
              <i
                class="size-3 rounded-full"
                :style="{ background: dot(s.position) }"
                aria-hidden="true"
              />{{ POSITION_LABEL[s.position] }} voters
              <span class="font-normal text-muted">{{ s.filed }} of {{ s.voters }} with a filing</span>
            </span>
            <span class="text-toned">
              Median <b class="font-semibold text-default">{{ compactUsd(s.median) }}</b> per member · Total <b class="font-semibold text-default">{{ compactUsd(s.total) }}</b>
            </span>
          </div>
          <span
            class="h-2.5 rounded-[3px] bg-elevated"
            aria-hidden="true"
          >
            <span
              class="block h-full rounded-[3px]"
              :style="{ width: `${(s.median / maxMedian) * 100}%`, background: dot(s.position) }"
            />
          </span>
        </li>
      </ul>
      <p class="mt-3 text-xs text-muted">
        Bars compare the median per member, since the two sides have different numbers of members.
      </p>
    </div>
  </section>
</template>
