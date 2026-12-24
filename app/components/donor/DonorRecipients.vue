<script setup lang="ts">
/*
 * Top recipients (DESIGN.md, Donor page). Candidates: the PAC donut of the record page turned around,
 * where candidates given $10,000 or more get their own slice and everyone else is grouped in $1,000
 * ranges. Outside spending: the candidates this committee spent the most on, each line tagged
 * Supporting or Opposing. Every candidate is in the table dialogs.
 */
import type { DonorProfile, DonorRecipient } from '#shared/types/donor'
import type { DonutItem } from '../record/MoneyDonut.vue'
import type { Column } from '../record/DataTable.vue'
import { formatDate, formatUsd } from '~/utils/format'
import { recipientSlices, seatLabel } from '~/utils/donor'
import { compactUsd, formatShare, signedUsd, SOLO_MIN, sumUsd } from '~/utils/money'
import { filingSource } from '~/utils/record'

const props = defineProps<{
  profile: DonorProfile
}>()

const t = computed(() => props.profile.totals)
const j = computed(() => props.profile.committee.jurisdiction)
const hasGifts = computed(() => props.profile.recipients.some(r => r.direct !== 0))
const hasOutside = computed(() => t.value.supports !== 0 || t.value.opposes !== 0)
const tab = ref<'cand' | 'outside'>(hasGifts.value ? 'cand' : 'outside')
watch(() => props.profile.committee.slug, () => (tab.value = hasGifts.value ? 'cand' : 'outside'))

// Candidates -------------------------------------------------------------------
const slices = computed(() => recipientSlices(props.profile.recipients))
const gifted = computed(() => props.profile.recipients.filter(r => r.direct !== 0))
const people = computed(() => slices.value.solo.length + slices.value.bands.reduce((s, b) => s + b.members.length, 0))
const hasJfc = computed(() => props.profile.recipients.some(r => r.jfc !== 0))
const bandColor = (i: number, n: number) => `color-mix(in oklab, var(--pt-seq-5) ${Math.round((1 - (i + 1) / (n + 1)) * 100)}%, var(--pt-seq-1))`
const items = computed<DonutItem[]>(() => [
  ...slices.value.solo.map(r => ({
    key: `p:${r.slug}`, label: r.full_name, short: r.full_name, amount: r.direct,
    color: 'var(--pt-seq-5)', group: `Given ${formatUsd(SOLO_MIN)} or more`, note: seatLabel(r)
  })),
  ...slices.value.bands.map((b, i) => ({
    key: b.key, label: b.label, short: b.label, amount: b.amount, color: bandColor(i, slices.value.bands.length),
    note: `${b.members.length} ${b.members.length === 1 ? 'candidate' : 'candidates'}`,
    group: slices.value.solo.length ? 'Everyone else, in $1,000 ranges' : 'In $1,000 ranges'
  }))
])
const bySlug = computed(() => new Map(props.profile.recipients.map(r => [r.slug, r])))

const open = ref(false)
const band = ref('all')
const filter = ref('')
const bandOf = (r: DonorRecipient) => {
  if (slices.value.solo.includes(r)) return 'solo'
  return slices.value.bands.find(b => b.members.includes(r))?.key ?? 'refund'
}
const chips = computed(() => [
  { key: 'all', label: 'All' },
  ...(slices.value.solo.length ? [{ key: 'solo', label: 'Own slice' }] : []),
  ...slices.value.bands.map(b => ({ key: b.key, label: b.label })),
  ...(slices.value.refunds.length ? [{ key: 'refund', label: 'Refunds' }] : [])
])
const rows = computed(() => {
  const q = filter.value.trim().toLowerCase()
  return gifted.value.filter(r => (band.value === 'all' || bandOf(r) === band.value) && (!q || r.full_name.toLowerCase().includes(q)))
})
function showBand(key: string) {
  band.value = key
  filter.value = ''
  open.value = true
}
watch(open, (v) => {
  if (!v) band.value = 'all'
})
const columns = computed<Column<DonorRecipient>[]>(() => [
  { key: 'full_name', label: 'Candidate' },
  { key: 'seat', label: 'Office', wide: true, sort: r => seatLabel(r), text: r => seatLabel(r) },
  { key: 'direct_count', label: 'Gifts', numeric: true, text: r => String(r.direct_count) },
  { key: 'direct', label: 'Amount', numeric: true, text: r => signedUsd(r.direct) },
  ...(hasJfc.value ? [{ key: 'jfc', label: 'Through joint fundraising', numeric: true, wide: true, text: (r: DonorRecipient) => r.jfc ? formatUsd(r.jfc) : '' }] : []),
  { key: 'last_on', label: 'Last gift', wide: true, nowrap: true, sort: r => r.last_on ?? '', text: r => r.last_on ? formatDate(r.last_on) : '' },
  { key: 'gift_filing_id', label: 'Filing', wide: true, text: r => r.gift_filing_id ?? '' }
])
const giftStamps = computed(() => [{ asOf: t.value.direct_as_of, source: filingSource(j.value, t.value.direct_filing_id) }])

// Outside spending -------------------------------------------------------------
type SpendRow = DonorRecipient & { stance: 'supports' | 'opposes', amount: number }
const spendRows = computed<SpendRow[]>(() => props.profile.recipients.flatMap(r => [
  ...(r.supports > 0 ? [{ ...r, stance: 'supports' as const, amount: r.supports }] : []),
  ...(r.opposes > 0 ? [{ ...r, stance: 'opposes' as const, amount: r.opposes }] : [])
]).sort((a, b) => b.amount - a.amount || a.full_name.localeCompare(b.full_name)))
const spendTop = computed(() => spendRows.value.slice(0, 12))
const spendMax = computed(() => spendTop.value[0]?.amount ?? 0)
const spendOpen = ref(false)
const spendColumns: Column<SpendRow>[] = [
  { key: 'full_name', label: 'Candidate' },
  { key: 'seat', label: 'Office', wide: true, sort: r => seatLabel(r), text: r => seatLabel(r) },
  { key: 'stance', label: 'Stance', text: r => r.stance === 'supports' ? 'Supporting' : 'Opposing' },
  { key: 'amount', label: 'Amount', numeric: true, text: r => formatUsd(r.amount) },
  { key: 'count', label: 'Entries', numeric: true, sort: r => r.stance === 'supports' ? r.supports_count : r.opposes_count, text: r => String(r.stance === 'supports' ? r.supports_count : r.opposes_count) },
  { key: 'spend_filing_id', label: 'Latest filing', wide: true, text: r => r.spend_filing_id ?? '' }
]
const spendStamps = computed(() => [{ asOf: t.value.outside_as_of, source: filingSource(j.value, t.value.outside_filing_id) }])
const spendKey = (r: SpendRow) => `${r.slug}:${r.stance}`
</script>

<!-- Classes from this file's scoped <style>, which the Tailwind class check cannot see. -->
<!-- eslint-disable better-tailwindcss/no-unknown-classes -->
<template>
  <section
    v-if="hasGifts || hasOutside"
    class="mt-10"
    aria-labelledby="h-recip"
  >
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2
        id="h-recip"
        class="sec-title"
      >
        Top recipients
        <StampInfo
          label="About top recipients"
          :note="tab === 'cand'
            ? 'Direct contributions to each candidate, combined across the candidate\'s committees, net of refunds. Federal limits cap most PACs at $5,000 per election, so $10,000 covers a primary and a general.'
            : 'Independent expenditures for or against each candidate. A candidate this committee both supported and opposed has a line for each.'"
          :stamps="tab === 'cand' ? giftStamps : spendStamps"
        />
      </h2>
      <UFieldGroup
        v-if="hasGifts && hasOutside"
        size="sm"
        role="group"
        aria-label="Kind of money"
      >
        <UButton
          label="Candidates"
          :color="tab === 'cand' ? 'primary' : 'neutral'"
          :variant="tab === 'cand' ? 'solid' : 'outline'"
          :aria-pressed="tab === 'cand'"
          @click="tab = 'cand'"
        />
        <UButton
          label="Outside spending"
          :color="tab === 'outside' ? 'primary' : 'neutral'"
          :variant="tab === 'outside' ? 'solid' : 'outline'"
          :aria-pressed="tab === 'outside'"
          @click="tab = 'outside'"
        />
      </UFieldGroup>
    </div>

    <div
      v-if="tab === 'cand' && hasGifts"
      class="card mt-4"
    >
      <div class="mb-3 flex justify-end">
        <RecordTableDialog
          v-model:open="open"
          title="Candidates given to"
          :description="`${gifted.length} candidates · ${formatUsd(t.direct)} in direct contributions`"
          button-label="View all as a table"
        >
          <UInput
            v-model="filter"
            icon="i-lucide-search"
            placeholder="Filter by candidate name"
            aria-label="Filter candidates by name"
            class="mb-3 w-full"
          />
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
            {{ rows.length === gifted.length ? `All ${gifted.length} candidates` : `${rows.length} of ${gifted.length} candidates` }}
          </p>
          <RecordDataTable
            :columns="columns"
            :rows="rows"
            caption="Candidates given to"
            initial-sort="direct"
            :row-key="r => r.slug"
          >
            <template #cell-full_name="{ row }">
              <span class="flex flex-wrap items-center gap-1.5">
                <NuxtLink
                  :to="`/officials/${row.slug}`"
                  class="underline"
                >{{ row.full_name }}</NuxtLink>
                <PartyChip :party="row.party" />
              </span>
            </template>
          </RecordDataTable>
          <p
            v-if="hasJfc"
            class="mt-3 text-xs text-muted"
          >
            Through joint fundraising: this committee's share of its gifts to joint fundraising committees that reached the candidate. Kept apart from the amount column and never added to it.
          </p>
        </RecordTableDialog>
      </div>
      <RecordMoneyDonut
        :items="items"
        :center-top="compactUsd(slices.given)"
        :center-sub="`to ${people} candidates`"
        label="Donut chart of direct contributions by candidate and by amount range"
        large
      >
        <template #label="{ item }">
          <span
            v-if="item.key.startsWith('p:')"
            class="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5"
          >
            <NuxtLink
              :to="`/officials/${item.key.slice(2)}`"
              class="underline decoration-(--pt-rule) underline-offset-2"
            >{{ item.label }}</NuxtLink>
            <PartyChip :party="bySlug.get(item.key.slice(2))?.party" />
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
        {{ slices.refunds.length }} {{ slices.refunds.length === 1 ? 'candidate' : 'candidates' }} refunded more than this committee gave this period (net {{ signedUsd(sumUsd(slices.refunds.map(r => r.direct))) }}); they are listed in the table.
      </p>
    </div>

    <div
      v-if="tab === 'outside' && hasOutside"
      class="card mt-4"
    >
      <div class="mb-3 flex justify-end">
        <RecordTableDialog
          v-model:open="spendOpen"
          title="Outside spending, by candidate"
          :description="`${formatUsd(t.supports)} supporting ${t.supports_recipients} candidates · ${formatUsd(t.opposes)} opposing ${t.opposes_recipients}`"
          button-label="View all as a table"
        >
          <RecordDataTable
            :columns="spendColumns"
            :rows="spendRows"
            caption="Outside spending by candidate"
            initial-sort="amount"
            :row-key="spendKey"
          >
            <template #cell-full_name="{ row }">
              <span class="flex flex-wrap items-center gap-1.5">
                <NuxtLink
                  :to="`/officials/${row.slug}`"
                  class="underline"
                >{{ row.full_name }}</NuxtLink>
                <PartyChip :party="row.party" />
              </span>
            </template>
          </RecordDataTable>
        </RecordTableDialog>
      </div>
      <ol class="grid gap-2.5">
        <li
          v-for="r in spendTop"
          :key="spendKey(r)"
          class="spend-row grid items-center gap-x-3 gap-y-1 text-sm"
        >
          <span class="min-w-0">
            <span class="flex flex-wrap items-center gap-1.5">
              <NuxtLink
                :to="`/officials/${r.slug}`"
                class="truncate underline decoration-(--pt-rule) underline-offset-2"
              >{{ r.full_name }}</NuxtLink>
              <PartyChip :party="r.party" />
            </span>
            <small class="block text-xs text-muted">{{ seatLabel(r) }}</small>
          </span>
          <span
            class="stance justify-self-start rounded-full px-2 py-0.5 text-xs font-semibold"
            :class="r.stance === 'supports' ? 'for' : 'against'"
          >{{ r.stance === 'supports' ? '✓ Supporting' : '✕ Opposing' }}</span>
          <span class="h-2.5 rounded-[3px] bg-elevated">
            <span
              class="block h-full rounded-[3px] bg-(--pt-chart-1)"
              :style="{ width: `${spendMax > 0 ? (r.amount / spendMax) * 100 : 0}%` }"
            />
          </span>
          <span class="text-right whitespace-nowrap">
            <b class="font-semibold">{{ compactUsd(r.amount) }}</b>
            <small class="ml-1.5 text-xs text-muted">{{ formatShare(r.amount, r.stance === 'supports' ? t.supports : t.opposes) }}</small>
          </span>
        </li>
      </ol>
    </div>
  </section>
</template>

<style scoped>
.spend-row { grid-template-columns: minmax(0, 15em) 7.5em minmax(0, 1fr) 8.5em; }
@media (max-width: 640px) {
  .spend-row { grid-template-columns: minmax(0, 1fr) auto; }
  .spend-row > :nth-child(3) { grid-column: 1 / -1; grid-row: 3; }
  .spend-row > :nth-child(4) { grid-row: 1; grid-column: 2; }
  .spend-row > :nth-child(2) { grid-row: 2; grid-column: 1; }
}
.stance.for { background: var(--pt-success-tint); color: var(--pt-success); }
.stance.against { background: var(--pt-critical-tint); color: var(--pt-critical); }
</style>
