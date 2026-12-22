<script setup lang="ts">
/*
 * Bill page (design draft, docs/design-drafts/bills.md): header, summary and path to law,
 * figures, roll-call votes, money from groups that lobbied on the bill, positions,
 * lobbying filings, and sources. Every number carries its data date and filing in its ⓘ.
 */
const { bill, rollCall, span, setRollCall, setSpan } = await useBill()

useSeoMeta({
  title: () => (bill.value ? `${bill.value.label}${bill.value.short_title ? `, ${bill.value.short_title}` : ''}` : 'Bill'),
  description: () => bill.value?.summary?.does_line ?? bill.value?.title
})
</script>

<template>
  <div v-if="bill">
    <BillHeader :bill="bill" />
    <BillOverview
      :bill="bill"
      @vote="setRollCall"
    />
    <BillFigures :bill="bill" />
    <BillVotes
      v-if="rollCall"
      :bill="bill"
      :roll-call="rollCall"
      @vote="setRollCall"
    />
    <BillLobbyistMoney
      v-if="rollCall"
      :bill="bill"
      :roll-call="rollCall"
      :span="span"
      @span="setSpan"
    />
    <BillLobbying :bill="bill" />
    <BillSources :bill="bill" />
  </div>
</template>
