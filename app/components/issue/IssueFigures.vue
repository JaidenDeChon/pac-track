<script setup lang="ts">
/*
 * Figures strip for an issue: counts, then money from the PACs of groups with positions.
 * Direct contributions and outside spending are separate cells, and each side of the anchor bill
 * is its own cell; nothing here is added across them.
 */
import type { IssuePage } from '#shared/types/issue'
import { formatUsd } from '~/utils/format'
import { compactUsd } from '~/utils/money'
import { sideOf, groupOfCommittee } from '~/utils/issue'

const props = defineProps<{ page: IssuePage }>()

const anchor = computed(() => props.page.bills.find(b => b.key === props.page.anchorBill)!)
const committees = computed(() => props.page.data.committees)
const sideTotal = (side: 'favor' | 'opposed') => committees.value
  .filter((c) => {
    const g = groupOfCommittee(props.page, c.committeeId)
    return g && sideOf(props.page, g.key) === side
  })
  .reduce((s, c) => s + c.direct, 0)
const stamp = computed(() => [{ asOf: props.page.moneyAsOf, source: props.page.moneyFile }])

const groups = computed(() => new Set(props.page.tags.map(t => t.group)).size)
const voted = computed(() => props.page.bills.filter(b => b.votes.length).length)

const cells = computed(() => [
  { key: 'bills', label: 'Bills', value: String(props.page.bills.length), sub: `${voted.value} with a recorded vote`,
    note: 'Bills filed under this issue that have at least one position checked against its source.', stamps: [] },
  { key: 'groups', label: 'Groups with positions', value: String(groups.value), sub: 'Checked against sources',
    note: 'Organizations with at least one position, checked against its source, on a bill in this issue. Each position links to its source.', stamps: [] },
  { key: 'favor', label: `From PACs of groups in favor of ${anchor.value.number}`, value: compactUsd(sideTotal('favor')), sub: `Direct to candidates, ${props.page.cycle}`,
    note: `Direct contributions to candidates from the PACs of groups whose own statements support ${anchor.value.number}, net of refunds. The statement is the group's, not the PAC's. ${formatUsd(sideTotal('favor'))}.`, stamps: stamp.value },
  { key: 'opposed', label: `From PACs of groups opposed to ${anchor.value.number}`, value: compactUsd(sideTotal('opposed')), sub: `Direct to candidates, ${props.page.cycle}`,
    note: `Direct contributions to candidates from the PACs of groups whose own statements oppose ${anchor.value.number}, net of refunds. The statement is the group's, not the PAC's. ${formatUsd(sideTotal('opposed'))}.`, stamps: stamp.value }
])
</script>

<template>
  <dl class="figs grid gap-px overflow-hidden rounded-md border border-default bg-(--pt-rule)">
    <div
      v-for="c in cells"
      :key="c.key"
      class="min-w-0 bg-default px-4 pt-3 pb-3.5"
    >
      <dt class="flex items-center gap-1 text-xs text-muted">
        {{ c.label }}
        <StampInfo
          :label="`About ${c.label}`"
          :note="c.note"
          :stamps="c.stamps"
        />
      </dt>
      <dd class="mt-1 text-[22px] font-semibold tracking-[-0.01em] whitespace-nowrap">
        {{ c.value }}
      </dd>
      <dd class="text-xs text-muted">
        {{ c.sub }}
      </dd>
    </div>
  </dl>
</template>

<style scoped>
.figs { grid-template-columns: repeat(auto-fit, minmax(min(100%, 180px), 1fr)); }
</style>
