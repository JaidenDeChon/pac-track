<script setup lang="ts">
/*
 * Money from the PACs of groups with positions (docs/design-drafts/issues.md), direct contributions only:
 * a donut by PAC grouped under each side of the anchor bill, the top recipients for one side at a
 * time, and a map of recipients' states for one side at a time. Outside spending is its own
 * section (IssueOutside). Every chart has a "View as table".
 */
import type { IssuePage, IssueRecipient, Side } from '#shared/types/issue'
import type { Column } from '~/components/record/DataTable.vue'
import type { IssueBarRow } from '~/components/issue/IssueBarRows.vue'
import type { DonutItem } from '~/components/record/MoneyDonut.vue'
import { formatUsd } from '~/utils/format'
import { CHART_PALETTE, compactUsd, formatShare, sumUsd } from '~/utils/money'
import { stateName } from '~/utils/states'
import { candidateName, committeeName, directBySide, groupOfCommittee, raceOf, SIDE_LABEL, sideOf } from '~/utils/issue'

const props = defineProps<{ page: IssuePage }>()

const anchor = computed(() => props.page.bills.find(b => b.key === props.page.anchorBill)!)
const sideHeading = (s: Side) => `PACs of groups ${s === 'favor' ? 'in favor of' : 'opposed to'} ${anchor.value.number}`
const stamp = computed(() => [{ asOf: props.page.moneyAsOf, source: props.page.moneyFile }])

/* Donut: one slice per PAC with direct contributions, favor side first. */
const pacRows = computed(() => props.page.data.committees
  .filter(c => c.direct > 0)
  .map((c) => {
    const g = groupOfCommittee(props.page, c.committeeId)
    return { ...c, name: committeeName(props.page, c.committeeId), group: g?.name ?? '', side: g ? sideOf(props.page, g.key) : null }
  })
  .sort((a, b) => (a.side === b.side ? b.direct - a.direct : a.side === 'favor' ? -1 : 1)))
const donutItems = computed<DonutItem[]>(() => pacRows.value.map((r, i) => ({
  key: r.committeeId,
  label: r.name,
  amount: r.direct,
  color: CHART_PALETTE[i % CHART_PALETTE.length]!,
  note: `PAC of ${r.group} · ${r.recipients} candidates · ${r.committeeId}`,
  group: r.side ? sideHeading(r.side) : 'No position on this bill',
  short: r.group
})))
const directTotal = computed(() => sumUsd(pacRows.value.map(r => r.direct)))
type PacRow = (typeof pacRows.value)[number]
const pacColumns = computed<Column<PacRow>[]>(() => [
  { key: 'name', label: 'PAC' },
  { key: 'group', label: 'Group', wide: true },
  { key: 'side', label: `Group's statement on ${anchor.value.number}`, text: r => (r.side ? SIDE_LABEL[r.side] : 'No statement'), nowrap: true },
  { key: 'recipients', label: 'Candidates', numeric: true, text: r => String(r.recipients) },
  { key: 'direct', label: 'Direct contributions', numeric: true, text: r => formatUsd(r.direct) }
])

/* Top recipients and the map: one side at a time. */
const side = ref<Side>('opposed')
const recipients = computed(() => props.page.data.recipients[side.value])
/** Recipients shown as bars; the rest are in the table. */
const TOP_ROWS = 8
const topRows = computed<IssueBarRow[]>(() => recipients.value.slice(0, TOP_ROWS)
  .map(r => ({ key: r.candidateId, name: candidateName(r.name), party: r.party, sub: raceOf(r), amount: r.amount })))
const sideTotal = computed(() => directBySide(props.page, side.value))
const recipColumns: Column<IssueRecipient>[] = [
  { key: 'name', label: 'Candidate', text: r => candidateName(r.name) },
  { key: 'race', label: 'Race', text: r => raceOf(r), sort: r => raceOf(r), wide: true },
  { key: 'count', label: 'Gifts', numeric: true, text: r => String(r.count) },
  { key: 'amount', label: 'Amount', numeric: true, text: r => formatUsd(r.amount) }
]

const stateValues = computed(() => Object.fromEntries(props.page.data.byState.filter(r => r.side === side.value && r.amount > 0).map(r => [r.state, r.amount])))
const stateTotal = computed(() => sumUsd(Object.values(stateValues.value)))
type StateRow = { code: string, name: string, amount: number }
const stateRows = computed<StateRow[]>(() => Object.entries(stateValues.value).map(([code, amount]) => ({ code, name: stateName(code), amount })))
const stateColumns = computed<Column<StateRow>[]>(() => [
  { key: 'name', label: 'Recipient\'s state' },
  { key: 'amount', label: 'Amount', numeric: true, text: r => formatUsd(r.amount) },
  { key: 'share', label: 'Share', numeric: true, sort: r => r.amount, text: r => formatShare(r.amount, stateTotal.value) }
])
</script>

<template>
  <section
    class="mt-10"
    aria-labelledby="h-money"
  >
    <h2
      id="h-money"
      class="sec-title mb-3"
    >
      Money from groups with positions, {{ page.cycle }}
    </h2>

    <div class="grid grid-cols-[repeat(auto-fit,minmax(min(100%,420px),1fr))] gap-4">
      <div class="card @container">
        <div class="mb-3 flex flex-wrap items-start justify-between gap-2">
          <h3 class="card-title">
            Direct contributions, by PAC
            <StampInfo
              label="About direct contributions by PAC"
              :note="`Direct contributions to candidates in ${page.cycle} from the PACs of groups with a stated position on ${anchor.number}, grouped by the group's statement. The statement is the group's, not the PAC's. Net of refunds; memo entries are not counted.`"
              :stamps="stamp"
            />
          </h3>
          <RecordTableDialog
            title="Direct contributions, by PAC"
            :description="`Grouped by each group's position on ${anchor.number}, ${anchor.title}.`"
          >
            <RecordDataTable
              :columns="pacColumns"
              :rows="pacRows"
              caption="Direct contributions by PAC"
              initial-sort="direct"
              :row-key="r => r.committeeId"
            />
          </RecordTableDialog>
        </div>
        <RecordMoneyDonut
          :items="donutItems"
          :center-top="compactUsd(directTotal)"
          :center-sub="`from ${pacRows.length} PACs`"
          label="Direct contributions by PAC, grouped by position on the anchor bill"
        />
      </div>

      <div class="card">
        <div class="mb-3 flex flex-wrap items-start justify-between gap-2">
          <h3 class="card-title">
            Top recipients
            <StampInfo
              label="About top recipients"
              :note="`Candidates who received the most in direct contributions in ${page.cycle} from the PACs of groups ${side === 'favor' ? 'in favor of' : 'opposed to'} ${anchor.number}. ${page.data.recipientCounts[side]} candidates in all.`"
              :stamps="stamp"
            />
          </h3>
          <RecordTableDialog
            :title="`Top recipients from PACs ${side === 'favor' ? 'in favor of' : 'opposed to'} ${anchor.number}`"
            :description="`The ${recipients.length} largest of ${page.data.recipientCounts[side]} candidates.`"
          >
            <RecordDataTable
              :columns="recipColumns"
              :rows="recipients"
              caption="Top recipients"
              initial-sort="amount"
              :row-key="r => r.candidateId"
            />
          </RecordTableDialog>
        </div>
        <UFieldGroup
          size="sm"
          role="group"
          aria-label="Side"
          class="mb-3"
        >
          <UButton
            v-for="s in (['favor', 'opposed'] as const)"
            :key="s"
            :label="SIDE_LABEL[s]"
            :color="side === s ? 'primary' : 'neutral'"
            :variant="side === s ? 'solid' : 'outline'"
            :aria-pressed="side === s"
            @click="side = s"
          />
        </UFieldGroup>
        <IssueBarRows
          :rows="topRows"
          color="var(--pt-chart-1)"
        />
        <p class="mt-3 text-xs text-muted">
          {{ page.data.recipientCounts[side] }} candidates received {{ formatUsd(sideTotal) }} in all.
        </p>
      </div>
    </div>

    <div class="card mt-4">
      <div class="mb-3 flex flex-wrap items-start justify-between gap-2">
        <h3 class="card-title">
          By recipient's state, {{ side === 'favor' ? 'from PACs in favor' : 'from PACs opposed' }}
          <StampInfo
            label="About the map"
            note="Direct contributions by the state of the race each candidate is filed for. The side switch above changes the map too."
            :stamps="stamp"
          />
        </h3>
        <RecordTableDialog
          title="Direct contributions by recipient's state"
          :description="`From PACs ${side === 'favor' ? 'in favor of' : 'opposed to'} ${anchor.number}.`"
        >
          <RecordDataTable
            :columns="stateColumns"
            :rows="stateRows"
            caption="Direct contributions by recipient's state"
            initial-sort="amount"
            :row-key="r => r.code"
            :footer="{ name: `Total, ${stateRows.length} places`, amount: formatUsd(stateTotal), share: '100.0%' }"
          />
        </RecordTableDialog>
      </div>
      <RecordUsMoneyMap
        :values="stateValues"
        :total="stateTotal"
        :label="`Map of the United States shaded by direct contributions from PACs ${side === 'favor' ? 'in favor of' : 'opposed to'} ${anchor.number}, by recipient's state`"
      />
    </div>
  </section>
</template>
