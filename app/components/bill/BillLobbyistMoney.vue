<script setup lang="ts">
/*
 * Money from groups that lobbied on the bill (design draft). Contributions that organizations
 * lobbying on this bill reported on LD-203, to members who voted on the chosen roll call, split
 * by how each member voted. The lobbying tab (`lobby` in the URL: this bill, earlier versions,
 * after it became law) picks which filings make an organization count; tabs are never added. One kind of money only (LD-203 items); never added to FEC money.
 * The window (`span` in the URL) is the 90 days before the vote, as in the vote timing popover
 * (PLAN.md), or the vote's calendar year. Amounts are shown beside the votes, never as a cause.
 */
import type { BillMember, BillPage, LobbyingVersion, LobbyistContribution, RollCall } from '#shared/types/bill'
import type { ContributionSpan } from '~/composables/useBill'
import type { DonutItem } from '../record/MoneyDonut.vue'
import type { Column } from '../record/DataTable.vue'
import { formatDate, formatUsd } from '~/utils/format'
import { compactUsd, sumUsd } from '~/utils/money'
import { daysBetween, LOBBYING_TABS, POSITION_COLOR, POSITION_LABEL, POSITIONS, rollCallLabel } from '~/utils/bill'
import { titleCaseName } from '~/utils/record'

const props = defineProps<{
  bill: BillPage
  rollCall: RollCall
  span: ContributionSpan
  version: LobbyingVersion
}>()
const emit = defineEmits<{ span: [ContributionSpan], version: [LobbyingVersion] }>()

/** Organizations that are clients on filings in effect in each tab. */
const orgsByTab = computed(() => {
  const out = Object.fromEntries(LOBBYING_TABS.map(t => [t.key, new Set<string>()])) as Record<LobbyingVersion, Set<string>>
  for (const f of props.bill.lobbying.list) if (!f.superseded) out[f.version].add(f.client)
  return out
})
const orgs = computed(() => orgsByTab.value[props.version])
const tabCounts = computed(() => Object.fromEntries(LOBBYING_TABS.map(t => [t.key,
  new Set(props.bill.contributions.filter(c => orgsByTab.value[t.key].has(c.organization)).map(c => c.organization)).size])) as Record<LobbyingVersion, number>)

const members = computed(() => new Map(props.rollCall.members.map(m => [m.key, m])))
const year = computed(() => props.rollCall.voted_on.slice(0, 4))

const inSpan = (c: LobbyistContribution) => {
  if (props.span === 'year') return c.contributed_on.startsWith(year.value)
  const d = daysBetween(c.contributed_on, props.rollCall.voted_on)
  return d > 0 && d <= 90
}

interface Item extends LobbyistContribution { member: BillMember }
const items = computed<Item[]>(() => props.bill.contributions
  .filter(c => orgs.value.has(c.organization) && members.value.has(c.member_key) && inSpan(c))
  .map(c => ({ ...c, member: members.value.get(c.member_key)! })))
const matched = computed(() => props.bill.contributions.some(c => members.value.has(c.member_key)))
const total = computed(() => sumUsd(items.value.map(i => i.amount)))

const byPosition = computed(() => POSITIONS.map((p) => {
  const list = items.value.filter(i => i.member.position === p)
  return {
    position: p,
    amount: sumUsd(list.map(i => i.amount)),
    recipients: new Set(list.map(i => i.member_key)).size,
    voters: props.rollCall[p]
  }
}).filter(r => r.voters > 0))

const donut = computed<DonutItem[]>(() => byPosition.value.map(r => ({
  key: r.position,
  label: r.position === 'not_voting' ? 'Members not voting' : `${POSITION_LABEL[r.position]} voters`,
  short: r.position === 'not_voting' ? 'Not voting' : `${POSITION_LABEL[r.position]} voters`,
  amount: r.amount,
  color: r.position === 'not_voting' ? 'var(--pt-ink-3)' : POSITION_COLOR[r.position],
  note: `${r.recipients} of ${r.voters} received any`
})))

const byOrg = computed(() => {
  const m = new Map<string, number>()
  for (const i of items.value) m.set(i.organization, (m.get(i.organization) ?? 0) + i.amount)
  return [...m].map(([label, amount]) => ({ key: label, label, amount })).sort((a, b) => b.amount - a.amount)
})

const recipients = computed(() => {
  const m = new Map<string, { member: BillMember, amount: number, count: number }>()
  for (const i of items.value) {
    const r = m.get(i.member_key) ?? { member: i.member, amount: 0, count: 0 }
    r.amount += i.amount
    r.count++
    m.set(i.member_key, r)
  }
  return [...m.values()].sort((a, b) => b.amount - a.amount || a.member.name.localeCompare(b.member.name))
})

const stamps = computed(() => props.bill.contribution_reports.filter(r => orgs.value.has(r.organization)).map(r => ({ label: `${r.organization}, ${r.period}`, asOf: r.as_of, source: `LDA filing ${r.filing_uuid}` })))
const spanLabel = computed(() => props.span === 'year' ? `Any time in ${year.value}` : '90 days before the vote')

const columns: Column<Item>[] = [
  { key: 'contributed_on', label: 'Date', nowrap: true, text: r => formatDate(r.contributed_on) },
  { key: 'organization', label: 'Lobbying organization' },
  { key: 'payee', label: 'Paid to', wide: true, text: r => titleCaseName(r.payee) },
  { key: 'member', label: 'Member', sort: r => r.member.name, text: r => r.member.name },
  { key: 'vote', label: 'Vote', sort: r => POSITIONS.indexOf(r.member.position), text: r => POSITION_LABEL[r.member.position] },
  { key: 'amount', label: 'Amount', numeric: true, text: r => formatUsd(r.amount) },
  { key: 'filing_uuid', label: 'LD-203 filing', wide: true, text: r => r.filing_uuid.slice(0, 8) }
]
</script>

<template>
  <section
    class="mt-10"
    aria-labelledby="h-lobby-money"
  >
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2
        id="h-lobby-money"
        class="sec-title"
      >
        Money from groups that lobbied on it
        <StampInfo
          label="About money from groups that lobbied on it"
          note="Contributions reported on LD-203 forms by organizations that filed lobbying reports naming this bill, to members who voted on the roll call shown. Most are from the organization's PAC. These are reported under the lobbying law, a separate kind from the FEC money on record pages, and never added to it."
          :stamps="stamps"
        />
      </h2>
      <UFieldGroup
        size="sm"
        role="group"
        aria-label="When"
      >
        <UButton
          label="90 days before the vote"
          :color="span === '90d' ? 'primary' : 'neutral'"
          :variant="span === '90d' ? 'solid' : 'outline'"
          :aria-pressed="span === '90d'"
          @click="emit('span', '90d')"
        />
        <UButton
          :label="`All of ${year}`"
          :color="span === 'year' ? 'primary' : 'neutral'"
          :variant="span === 'year' ? 'solid' : 'outline'"
          :aria-pressed="span === 'year'"
          @click="emit('span', 'year')"
        />
      </UFieldGroup>
    </div>
    <BillLobbyTabs
      :version="version"
      :counts="tabCounts"
      label="Which lobbying groups"
      @version="emit('version', $event)"
    />
    <p class="mt-2 text-sm text-muted">
      {{ rollCallLabel(rollCall) }} · {{ spanLabel }} · Groups with LD-203 reports: {{ tabCounts[version] }}
    </p>

    <div
      v-if="!matched"
      class="card mt-4 text-sm text-toned"
    >
      Members who voted on this roll call are not matched to contribution records yet.
    </div>
    <div
      v-else
      class="mt-4 grid grid-cols-[repeat(auto-fit,minmax(min(100%,380px),1fr))] gap-4"
    >
      <div class="card">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <h3 class="card-title mb-3">
            By how members voted
          </h3>
          <RecordTableDialog
            :title="`Money from groups that lobbied on it, ${spanLabel.toLowerCase()}`"
            :description="rollCallLabel(rollCall)"
          >
            <RecordDataTable
              :columns="columns"
              :rows="items"
              caption="LD-203 contributions to members who voted"
              initial-sort="contributed_on"
              initial-dir="asc"
              :row-key="r => r.key"
              :footer="{ contributed_on: 'Total', amount: formatUsd(total) }"
            >
              <template #cell-filing_uuid="{ row }">
                <span
                  class="font-mono text-xs"
                  :title="row.filing_uuid"
                >{{ row.filing_uuid.slice(0, 8) }}</span>
              </template>
            </RecordDataTable>
          </RecordTableDialog>
        </div>
        <RecordMoneyDonut
          v-if="total > 0"
          :items="donut"
          :center-top="compactUsd(total)"
          :center-sub="`${items.length} contributions`"
          label="Donut chart of contributions by how the member voted"
        />
        <p
          v-else
          class="text-sm text-muted"
        >
          None reported in this window.
        </p>
      </div>

      <div class="card">
        <h3 class="card-title mb-3">
          Largest recipients
        </h3>
        <ol
          v-if="recipients.length"
          class="grid gap-1"
        >
          <li
            v-for="r in recipients.slice(0, 8)"
            :key="r.member.key"
            class="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2.5 py-1 text-sm"
          >
            <span class="flex min-w-0 items-center gap-2">
              <PartyChip :party="r.member.party" />
              <span class="truncate">{{ r.member.name }}<span
                v-if="r.member.state"
                class="text-muted"
              >, {{ r.member.state }}</span></span>
            </span>
            <span class="inline-flex items-center gap-1 rounded-full border border-default px-2 py-px text-xs font-medium">
              <i
                class="size-2 rounded-full"
                :class="r.member.position === 'not_voting' ? 'border border-dashed border-(--pt-ink-3)' : ''"
                :style="{ background: POSITION_COLOR[r.member.position] }"
                aria-hidden="true"
              />{{ POSITION_LABEL[r.member.position] }}
            </span>
            <b class="w-16 text-right font-semibold tabular-nums">{{ formatUsd(r.amount) }}</b>
          </li>
        </ol>
        <p
          v-else
          class="text-sm text-muted"
        >
          None reported in this window.
        </p>
        <template v-if="byOrg.length">
          <h3 class="card-title mt-5 mb-3">
            By organization
          </h3>
          <RecordBarRows
            :rows="byOrg"
            :whole="total"
          />
        </template>
      </div>
    </div>
  </section>
</template>
