<script setup lang="ts">
/*
 * Bill page (design draft, docs/design-drafts/bills.md). The header always shows; the sections
 * below render in the order the bill's data lists them (`sections`), so whatever builds the data
 * decides which show and where. Every number carries its data date and filing in its ⓘ.
 */
import { summaryDescription } from '~/utils/bill'
import { billFiles } from '~/utils/exports/bill'
import { billCard } from '~/utils/shareCards'

const { bill, rollCall, span, lobbyVersion, setRollCall, setSpan, setLobbyVersion } = await useBill()

const route = useRoute()
const outputs = usePageOutputs(() => bill.value && {
  path: `/bills/${(route.params.path as string[]).join('/')}`,
  query: {},
  name: `${bill.value.congress}-${bill.value.slug}`,
  card: billCard(bill.value),
  files: page => billFiles(page, bill.value!)
})

useSeoMeta({
  title: () => (bill.value ? `${bill.value.label}${bill.value.short_title ? `, ${bill.value.short_title}` : ''}` : 'Bill'),
  description: () => summaryDescription(bill.value)
})
</script>

<template>
  <div v-if="bill && outputs">
    <BillHeader
      :bill="bill"
      :outputs="outputs"
    />
    <template
      v-for="key in bill.sections"
      :key="key"
    >
      <BillOverview
        v-if="key === 'overview'"
        :bill="bill"
      />
      <BillFigures
        v-else-if="key === 'figures'"
        :bill="bill"
      />
      <BillTimeline
        v-else-if="key === 'timeline'"
        :bill="bill"
        @vote="setRollCall"
      />
      <BillVotes
        v-else-if="key === 'votes' && rollCall"
        :bill="bill"
        :roll-call="rollCall"
        @vote="setRollCall"
      />
      <BillLobbyistMoney
        v-else-if="key === 'lobbyist_money' && rollCall"
        :bill="bill"
        :roll-call="rollCall"
        :span="span"
        :version="lobbyVersion"
        @span="setSpan"
        @version="setLobbyVersion"
      />
      <BillVoterPacMoney
        v-else-if="key === 'voter_pac_money' && rollCall"
        :bill="bill"
        :roll-call="rollCall"
      />
      <BillLobbying
        v-else-if="key === 'lobbying'"
        :bill="bill"
        :version="lobbyVersion"
        @version="setLobbyVersion"
      />
      <BillSources
        v-else-if="key === 'sources'"
        :bill="bill"
      />
    </template>
  </div>
</template>
