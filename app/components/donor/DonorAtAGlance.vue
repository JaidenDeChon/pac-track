<script setup lang="ts">
/*
 * Money at a glance for a donor: one donut per kind of money, never one across kinds.
 *  - direct gifts by the recipient's party
 *  - direct gifts by office (Senate, House)
 *  - outside spending by the candidate's party, supporting and opposing shown one at a time
 * Chart colors are categorical, never party colors (DESIGN.md, Color roles).
 */
import type { DonorProfile, DonorRecipient } from '#shared/types/donor'
import type { DonutItem } from '../record/MoneyDonut.vue'
import type { Column } from '../record/DataTable.vue'
import { formatUsd } from '~/utils/format'
import { byChamber, byParty, PARTY_GROUP_LABELS, type PartyGroup } from '~/utils/donor'
import { compactUsd, formatShare, sumUsd } from '~/utils/money'
import { filingSource } from '~/utils/record'

const props = defineProps<{
  profile: DonorProfile
}>()

const CAT = ['var(--pt-chart-1)', 'var(--pt-chart-2)', 'var(--pt-chart-3)', 'var(--pt-chart-4)', 'var(--pt-chart-5)']
const t = computed(() => props.profile.totals)
const j = computed(() => props.profile.committee.jurisdiction)
const ORDER: PartyGroup[] = ['dem', 'rep', 'oth']

type Row = { key: string, label: string, amount: number, count: number }
const partyRows = (amount: (r: DonorRecipient) => number): Row[] => {
  const p = byParty(props.profile.recipients, amount)
  return ORDER.map(k => ({ key: k, label: PARTY_GROUP_LABELS[k], amount: p[k].amount, count: p[k].count }))
}
const items = (rows: Row[]): DonutItem[] => rows.map((r, i) => ({
  key: r.key, label: r.label, amount: r.amount, color: CAT[i % CAT.length]!,
  note: `${r.count.toLocaleString('en-US')} ${r.count === 1 ? 'candidate' : 'candidates'}`
}))
const columns = (amountLabel: string, rows: () => Row[]): Column<Row>[] => [
  { key: 'label', label: 'Group' },
  { key: 'count', label: 'Candidates', numeric: true, text: r => r.count.toLocaleString('en-US') },
  { key: 'amount', label: amountLabel, numeric: true, text: r => formatUsd(r.amount) },
  { key: 'share', label: 'Share', numeric: true, sort: r => r.amount, text: r => formatShare(r.amount, sumUsd(rows().map(x => x.amount))) }
]
const footer = (rows: Row[]) => ({ label: 'Total', count: rows.reduce((s, r) => s + r.count, 0).toLocaleString('en-US'), amount: formatUsd(sumUsd(rows.map(r => r.amount))), share: '100.0%' })

// Gifts by party and by office -------------------------------------------------
const giftParty = computed(() => partyRows(r => r.direct))
const giftChamber = computed<Row[]>(() => byChamber(props.profile.recipients, r => r.direct))
const giftGiven = computed(() => sumUsd(giftParty.value.map(r => r.amount)))
const giftStamps = computed(() => [{ asOf: t.value.direct_as_of, source: filingSource(j.value, t.value.direct_filing_id) }])
const giftPartyColumns = columns('To candidates', () => giftParty.value)
const giftChamberColumns = columns('To candidates', () => giftChamber.value)

// Outside spending by party ---------------------------------------------------
const stance = ref<'supports' | 'opposes'>(t.value.supports >= t.value.opposes ? 'supports' : 'opposes')
watch(() => props.profile.committee.slug, () => (stance.value = t.value.supports >= t.value.opposes ? 'supports' : 'opposes'))
const spendParty = computed(() => partyRows(r => r[stance.value]))
const spendTotal = computed(() => stance.value === 'supports' ? t.value.supports : t.value.opposes)
const hasOutside = computed(() => t.value.supports !== 0 || t.value.opposes !== 0)
const spendColumns = computed(() => columns(stance.value === 'supports' ? 'Spent supporting' : 'Spent opposing', () => spendParty.value))
</script>

<template>
  <section
    class="mt-10"
    aria-labelledby="h-glance"
  >
    <h2
      id="h-glance"
      class="sec-title"
    >
      Money at a glance
    </h2>
    <div class="glance mt-4 grid gap-4">
      <div
        v-if="giftGiven > 0"
        class="card"
      >
        <div class="flex flex-wrap items-start justify-between gap-2">
          <h3 class="card-title mb-1">
            To candidates, by party
            <StampInfo
              label="About gifts by party"
              note="Direct contributions to candidates, grouped by the party each candidate ran under in the period, else their newest term. Refunds larger than gifts are left out of the chart."
              :stamps="giftStamps"
            />
          </h3>
          <RecordTableDialog title="To candidates, by party">
            <RecordDataTable
              :columns="giftPartyColumns"
              :rows="giftParty"
              caption="Direct contributions by the recipient's party"
              initial-sort="amount"
              :row-key="r => r.key"
              :footer="footer(giftParty)"
            />
          </RecordTableDialog>
        </div>
        <RecordMoneyDonut
          :items="items(giftParty)"
          :center-top="compactUsd(giftGiven)"
          center-sub="to candidates"
          label="Donut chart of direct contributions by the recipient's party"
        />
      </div>

      <div
        v-if="giftGiven > 0"
        class="card"
      >
        <div class="flex flex-wrap items-start justify-between gap-2">
          <h3 class="card-title mb-1">
            To candidates, by office
            <StampInfo
              label="About gifts by office"
              note="Direct contributions to candidates, grouped by the office each candidate sought in the period, else their newest seat."
              :stamps="giftStamps"
            />
          </h3>
          <RecordTableDialog title="To candidates, by office">
            <RecordDataTable
              :columns="giftChamberColumns"
              :rows="giftChamber"
              caption="Direct contributions by office"
              initial-sort="amount"
              :row-key="r => r.key"
              :footer="footer(giftChamber)"
            />
          </RecordTableDialog>
        </div>
        <RecordMoneyDonut
          :items="items(giftChamber)"
          :center-top="compactUsd(giftGiven)"
          center-sub="to candidates"
          label="Donut chart of direct contributions by office"
        />
      </div>

      <div
        v-if="hasOutside"
        class="card"
      >
        <div class="flex flex-wrap items-start justify-between gap-2">
          <h3 class="card-title mb-1">
            Outside spending, by party
            <StampInfo
              label="About outside spending by party"
              note="Independent expenditures by this committee, grouped by the party of the candidate each was for or against. Spending for and against are separate amounts."
              :stamps="[{ asOf: t.outside_as_of, source: filingSource(j, t.outside_filing_id) }]"
            />
          </h3>
          <RecordTableDialog title="Outside spending, by party">
            <RecordDataTable
              :columns="spendColumns"
              :rows="spendParty"
              caption="Outside spending by the candidate's party"
              initial-sort="amount"
              :row-key="r => r.key"
              :footer="footer(spendParty)"
            />
          </RecordTableDialog>
        </div>
        <UFieldGroup
          size="sm"
          class="mb-4"
          role="group"
          aria-label="Stance"
        >
          <UButton
            label="Supporting"
            :color="stance === 'supports' ? 'primary' : 'neutral'"
            :variant="stance === 'supports' ? 'solid' : 'outline'"
            :aria-pressed="stance === 'supports'"
            :disabled="!t.supports"
            @click="stance = 'supports'"
          />
          <UButton
            label="Opposing"
            :color="stance === 'opposes' ? 'primary' : 'neutral'"
            :variant="stance === 'opposes' ? 'solid' : 'outline'"
            :aria-pressed="stance === 'opposes'"
            :disabled="!t.opposes"
            @click="stance = 'opposes'"
          />
        </UFieldGroup>
        <RecordMoneyDonut
          :items="items(spendParty)"
          :center-top="compactUsd(spendTotal)"
          :center-sub="stance === 'supports' ? 'spent supporting' : 'spent opposing'"
          label="Donut chart of outside spending by the candidate's party"
        />
      </div>
    </div>
  </section>
</template>

<style scoped>
.glance { grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr)); }
</style>
