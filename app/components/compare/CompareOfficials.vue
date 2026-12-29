<script setup lang="ts">
/* Two officials side by side: each kind of money, where it came from, home-state share and shared PACs. */
import type { SharedSort } from '#shared/utils/compare'
import { cycleParam } from '#shared/utils/period'
import {
  homeStateRows, MISSING_OFFICIAL, moneyIn, officialGroups, personName, receiptRows, SHARE_SCALE, sharedPacs, type ComparedOfficial, type Pair
} from '~/utils/compare'
import { homeStateOf, isoToday } from '~/utils/record'

const props = defineProps<{
  sides: Pair<ComparedOfficial>
  /** Agency whose filings are shown: "us" or a state code. */
  jurisdiction: string
  cycle: number | null
}>()
const sort = defineModel<SharedSort>('sort', { required: true })

const today = isoToday()
const period = computed(() => cycleParam(props.cycle))
const names = computed(() => ({ a: personName(props.sides.a), b: personName(props.sides.b) }))

const groups = computed(() => officialGroups(props.sides, props.jurisdiction))
const receipts = computed(() => receiptRows(props.sides, props.jurisdiction))
const homes = computed(() => homeStateRows(props.sides, {
  a: homeStateOf(props.sides.a, today), b: homeStateOf(props.sides.b, today)
}, props.jurisdiction))
const shared = computed(() => sharedPacs(props.sides, props.jurisdiction))
const summary = computed(() => {
  const { rows, onlyA, onlyB } = shared.value
  const count = (n: number) => n.toLocaleString('en-US')
  return `${count(rows.length)} ${rows.length === 1 ? 'PAC' : 'PACs'} gave to both. Only to ${names.value.a}: ${count(onlyA)}. Only to ${names.value.b}: ${count(onlyB)}.`
})
const bothFiled = computed(() => Boolean(moneyIn(props.sides.a, props.jurisdiction) && moneyIn(props.sides.b, props.jurisdiction)))
</script>

<template>
  <div>
    <CompareSection
      id="h-money"
      :title="`Campaign money, ${period}`"
      about="Each line is a different kind of money with its own scale: its longest bar is the larger of the two amounts. Kinds are never added together, and neither are the two people."
      :names="names"
      :groups="groups"
      row-label="Kind of money"
      :missing="MISSING_OFFICIAL"
    />
    <CompareSection
      v-if="receipts.length"
      id="h-receipts"
      title="Where each campaign's money came from"
      about="Each campaign's own report totals to the FEC, by report line, as shares of its own receipts. Bars run from 0 to 100%. These are the campaigns' figures, kept apart from the itemized amounts above."
      :names="names"
      :groups="[{ key: 'receipts', rows: receipts }]"
      row-label="Report line"
      :missing="MISSING_OFFICIAL"
      :scale="SHARE_SCALE"
    />
    <CompareSection
      v-if="homes.length"
      id="h-home"
      title="Individual money from the home state"
      about="Share of each person's itemized individual money of one kind that came from donors in the state they represent or are running in. Bars run from 0 to 100%. Gifts of $200 or less are mostly not itemized."
      :names="names"
      :groups="[{ key: 'home', rows: homes }]"
      row-label="Kind of individual money"
      :missing="MISSING_OFFICIAL"
      :scale="SHARE_SCALE"
    />
    <CompareShared
      v-if="bothFiled"
      v-model:sort="sort"
      title="PACs that gave to both"
      about="PACs and other non-party committees with direct contributions to both people, net of refunds. Every bar is on the same scale."
      :names="names"
      :shared="shared"
      row-label="PAC"
      :summary="summary"
      :missing="MISSING_OFFICIAL"
    />
  </div>
</template>
