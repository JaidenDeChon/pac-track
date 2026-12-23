<script setup lang="ts">
/*
 * PAC contributors (locked design, Dec 18): the largest givers get their own slice and everyone
 * else is grouped in $1,000 ranges. Every committee is in the table dialog, with a filter and range chips.
 */
import type { CommitteeDonor, JurisdictionMoney } from '#shared/types/official'
import type { DonutItem } from './MoneyDonut.vue'
import type { Column } from './DataTable.vue'
import { formatDate, formatUsd } from '~/utils/format'
import { committeeTypeLabel, compactUsd, directPacs, pacSlices, signedUsd, SOLO_MIN, sumUsd } from '~/utils/money'
import { filingSource, titleCaseName } from '~/utils/record'

const props = defineProps<{
  money: JurisdictionMoney
}>()

const open = defineModel<boolean>('open', { default: false })
const slices = computed(() => pacSlices(props.money.pacs))
const all = computed(() => directPacs(props.money.pacs))
const givers = computed(() => slices.value.solo.length + slices.value.bands.reduce((s, b) => s + b.members.length, 0))
const hasJfc = computed(() => props.money.pacs.some(p => !p.is_party && p.jfc !== 0))

const bandColor = (i: number, n: number) => `color-mix(in oklab, var(--pt-seq-5) ${Math.round((1 - (i + 1) / (n + 1)) * 100)}%, var(--pt-seq-1))`

const items = computed<DonutItem[]>(() => [
  ...slices.value.solo.map(p => ({
    key: p.slug, label: titleCaseName(p.name), short: titleCaseName(p.name), amount: p.direct,
    color: 'var(--pt-seq-5)', group: `Gave ${formatUsd(SOLO_MIN)} or more`
  })),
  ...slices.value.bands.map((b, i) => ({
    key: b.key, label: b.label, short: b.label, amount: b.amount, color: bandColor(i, slices.value.bands.length),
    note: `${b.members.length} ${b.members.length === 1 ? 'committee' : 'committees'}`,
    group: slices.value.solo.length ? 'Everyone else, in $1,000 ranges' : 'In $1,000 ranges'
  }))
])

const band = ref('all')
const filter = ref('')
const bandOf = (p: CommitteeDonor) => {
  if (slices.value.solo.includes(p)) return 'solo'
  return slices.value.bands.find(b => b.members.includes(p))?.key ?? 'refund'
}
const chips = computed(() => [
  { key: 'all', label: 'All' },
  ...(slices.value.solo.length ? [{ key: 'solo', label: 'Own slice' }] : []),
  ...slices.value.bands.map(b => ({ key: b.key, label: b.label })),
  ...(slices.value.refunds.length ? [{ key: 'refund', label: 'Refunds' }] : [])
])
const rows = computed(() => {
  const q = filter.value.trim().toUpperCase()
  return all.value.filter(p => (band.value === 'all' || bandOf(p) === band.value) && (!q || p.name.toUpperCase().includes(q)))
})

function showBand(key: string) {
  band.value = key
  filter.value = ''
  open.value = true
}
watch(open, (v) => {
  if (!v) band.value = 'all'
})

const columns = computed<Column<CommitteeDonor>[]>(() => [
  { key: 'name', label: 'Committee', text: r => titleCaseName(r.name) },
  { key: 'committee_type', label: 'Type', wide: true, text: r => committeeTypeLabel(r.committee_type) },
  { key: 'state', label: 'State', wide: true, text: r => (r.state ?? '').toUpperCase() },
  { key: 'direct_count', label: 'Gifts', numeric: true, text: r => String(r.direct_count) },
  { key: 'direct', label: 'Amount', numeric: true, text: r => signedUsd(r.direct) },
  ...(hasJfc.value ? [{ key: 'jfc', label: 'Via joint fundraising', numeric: true, wide: true, text: (r: CommitteeDonor) => r.jfc ? formatUsd(r.jfc) : '' }] : []),
  { key: 'last_on', label: 'Last gift', wide: true, nowrap: true, sort: r => r.last_on ?? '', text: r => r.last_on ? formatDate(r.last_on) : '' },
  { key: 'filing_id', label: 'Filing', wide: true, text: r => r.filing_id }
])

const refundTotal = computed(() => sumUsd(slices.value.refunds.map(p => p.direct)))

const stamps = computed(() => [{ asOf: props.money.totals.direct_as_of, source: filingSource(props.money.jurisdiction, props.money.totals.direct_filing_id) }])

defineExpose({ showBand })
</script>

<template>
  <section
    v-if="all.length"
    class="mt-10"
    aria-labelledby="h-pacs"
  >
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2
        id="h-pacs"
        class="sec-title"
      >
        PAC contributors
        <StampInfo
          label="About PAC contributors"
          note="Direct contributions from PACs and other non-party committees, combined per committee, net of refunds. Federal limits cap most PACs at $5,000 per election, so $10,000 covers a primary and a general."
          :stamps="stamps"
        />
      </h2>
      <RecordTableDialog
        v-model:open="open"
        :title="`PAC contributors`"
        :description="`${all.length} committees · ${formatUsd(money.totals.direct_pac)} from PACs`"
        button-label="View all as a table"
      >
        <div class="mb-3 flex flex-wrap items-center gap-2">
          <UInput
            v-model="filter"
            icon="i-lucide-search"
            placeholder="Filter by committee name"
            aria-label="Filter committees by name"
            class="min-w-56 flex-1"
          />
        </div>
        <div
          class="mb-3 flex flex-wrap gap-1.5"
          role="group"
          aria-label="Amount given"
        >
          <UButton
            v-for="c in chips"
            :key="c.key"
            :label="c.label"
            size="xs"
            class="rounded-full"
            :color="band === c.key ? 'primary' : 'neutral'"
            :variant="band === c.key ? 'solid' : 'outline'"
            :aria-pressed="band === c.key"
            @click="band = c.key"
          />
        </div>
        <p
          class="mb-2 text-sm text-muted"
          aria-live="polite"
        >
          {{ rows.length === all.length ? `All ${all.length} committees` : `${rows.length} of ${all.length} committees` }}
        </p>
        <RecordDataTable
          :columns="columns"
          :rows="rows"
          caption="PAC contributors"
          initial-sort="direct"
          :row-key="r => r.slug"
        />
        <p
          v-if="hasJfc"
          class="mt-3 text-xs text-muted"
        >
          Via joint fundraising: each committee's share of gifts to joint fundraising committees that reached this campaign. Kept apart from the amount column and never added to it.
        </p>
      </RecordTableDialog>
    </div>
    <div class="card mt-4">
      <RecordMoneyDonut
        :items="items"
        :center-top="compactUsd(slices.given)"
        :center-sub="`from ${givers} committees`"
        label="Donut chart of PAC contributions by committee and by amount range"
        large
      >
        <template #label="{ item }">
          <span
            v-if="!item.key.startsWith('r')"
            class="inline-flex items-center gap-2"
          >
            <RecordCommitteeAvatar
              :name="item.label"
              size="sm"
            />{{ item.label }}
          </span>
          <template v-else>
            {{ item.label }}
            <button
              type="button"
              class="ml-1.5 cursor-pointer text-xs underline"
              @click="showBand(item.key)"
            >
              See list
            </button>
          </template>
        </template>
      </RecordMoneyDonut>
      <p
        v-if="slices.refunds.length"
        class="mt-3 text-sm text-muted"
      >
        {{ slices.refunds.length }} {{ slices.refunds.length === 1 ? 'committee' : 'committees' }} received refunds larger than their gifts this period (net {{ signedUsd(refundTotal) }}); they are listed in the table.
      </p>
    </div>
  </section>
</template>
