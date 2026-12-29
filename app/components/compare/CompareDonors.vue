<script setup lang="ts">
/* Two donors side by side: giving and outside spending, the split by party, and candidates in common. */
import { SHARED_KINDS, type SharedKind, type SharedSort } from '#shared/utils/compare'
import { cycleParam } from '#shared/utils/period'
import {
  donorGroups, donorName, MISSING_DONOR, partyRows, SHARE_SCALE, SHARED_KIND_TEXT, sharedRecipients, type ComparedDonor, type Pair
} from '~/utils/compare'

const props = defineProps<{
  sides: Pair<ComparedDonor>
  cycle: number | null
}>()
const sort = defineModel<SharedSort>('sort', { required: true })
const kind = defineModel<SharedKind>('kind', { required: true })

const period = computed(() => cycleParam(props.cycle))
const names = computed(() => ({ a: donorName(props.sides.a), b: donorName(props.sides.b) }))
const parties = computed(() => partyRows(props.sides))
const shared = computed(() => sharedRecipients(props.sides, kind.value))

const kinds = SHARED_KINDS.map(value => ({ value, label: SHARED_KIND_TEXT[value].label }))
const summary = computed(() => {
  const { rows, onlyA, onlyB } = shared.value
  const count = (n: number) => n.toLocaleString('en-US')
  return `${count(rows.length)} ${rows.length === 1 ? 'candidate' : 'candidates'} in common. Only ${names.value.a}: ${count(onlyA)}. Only ${names.value.b}: ${count(onlyB)}.`
})
</script>

<template>
  <div>
    <CompareSection
      id="h-money"
      :title="`Money, ${period}`"
      about="Each line is a different kind of money with its own scale: its longest bar is the larger of the two amounts. Kinds are never added together, and neither are the two donors."
      :names="names"
      :groups="donorGroups(sides)"
      row-label="Kind of money"
      :missing="MISSING_DONOR"
    />
    <CompareSection
      v-if="parties.length"
      id="h-parties"
      title="To candidates, by party"
      about="Share of each donor's own direct contributions, by the party each candidate ran under in the period. Bars run from 0 to 100%. Outside spending is not included."
      :names="names"
      :groups="[{ key: 'parties', rows: parties }]"
      row-label="Candidates' party"
      :missing="MISSING_DONOR"
      :scale="SHARE_SCALE"
    />
    <CompareShared
      v-model:sort="sort"
      title="Candidates in common"
      :about="`${SHARED_KIND_TEXT[kind].about} Every bar is on the same scale.`"
      :names="names"
      :shared="shared"
      row-label="Candidate"
      :summary="summary"
      :missing="MISSING_DONOR"
    >
      <template #controls>
        <USelect
          v-model="kind"
          :items="kinds"
          size="sm"
          icon="i-lucide-filter"
          aria-label="Kind of money"
        />
      </template>
    </CompareShared>
  </div>
</template>
