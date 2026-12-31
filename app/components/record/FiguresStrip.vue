<script setup lang="ts">
/*
 * Figures strip: each kind of money as its own amount, never added together (DESIGN.md).
 * The first row is the five from the design; the second row lists the other figures that are not zero.
 */
import type { MoneyTotals } from '#shared/types/official'
import { formatUsd } from '~/utils/format'
import { compactUsd } from '~/utils/money'
import { filingSource } from '~/utils/record'

const props = defineProps<{
  totals: MoneyTotals
  jurisdiction: string
}>()

interface Figure {
  key: string
  label: string
  amount: number
  count: number
  asOf: string | null
  filing: string | null
  note: string
}

const t = computed(() => props.totals)
const fig = (key: string, label: string, amount: number, count: number, asOf: string | null, filing: string | null, note: string): Figure =>
  ({ key, label, amount: Number(amount) || 0, count, asOf, filing, note })

const main = computed<Figure[]>(() => [
  fig('pac', 'From PACs', t.value.direct_pac, t.value.direct_pac_count, t.value.direct_as_of, t.value.direct_filing_id,
    'Direct contributions from PACs and other non-party committees, net of refunds. Gifts routed through a joint fundraising committee are not included.'),
  fig('ind', 'From individuals', t.value.direct_individual, t.value.direct_individual_count, t.value.direct_as_of, t.value.direct_filing_id,
    'Itemized contributions individuals gave the campaign directly, net of refunds. Campaigns need not itemize donors who give $200 or less in a cycle, so most of that money is not in this figure.'),
  fig('conduit', 'Via conduits', t.value.earmarked, t.value.earmarked_count, t.value.earmarked_as_of, t.value.earmarked_filing_id,
    'Individual contributions passed through a conduit such as ActBlue or WinRed, from the campaign\'s own report. Counted once, net of refunds.'),
  fig('ofor', 'Outside spending for', t.value.outside_support, t.value.outside_support_count, t.value.outside_as_of, t.value.outside_filing_id,
    'Independent expenditures supporting the candidate, from 24- and 48-hour reports. Spent by others, not received by the campaign.'),
  fig('oagainst', 'Outside spending against', t.value.outside_oppose, t.value.outside_oppose_count, t.value.outside_as_of, t.value.outside_filing_id,
    'Independent expenditures opposing the candidate, from 24- and 48-hour reports.')
])

const more = computed<Figure[]>(() => [
  fig('party', 'From party committees', t.value.direct_party, t.value.direct_party_count, t.value.direct_as_of, t.value.direct_filing_id,
    'Direct contributions from party committees, net of refunds.'),
  fig('self', 'Candidate\'s own money', t.value.candidate_contributions, t.value.candidate_contributions_count, t.value.self_as_of, t.value.self_filing_id,
    'Contributions the candidate made to their own campaign.'),
  fig('loans', 'Loans from the candidate', t.value.candidate_loans, t.value.candidate_loans_count, t.value.self_as_of, t.value.self_filing_id,
    'Loans the candidate made to the campaign. A loan can be repaid, so it is not counted as a contribution.'),
  fig('repay', 'Loan repayments to the candidate', t.value.candidate_loan_repayments, t.value.candidate_loan_repayments_count, t.value.self_as_of, t.value.self_filing_id,
    'Repayments of the candidate\'s loans by the campaign.'),
  fig('jfc', 'Joint fundraising transfers', t.value.jfc_transfers, t.value.jfc_transfers_count, t.value.jfc_as_of, t.value.jfc_filing_id,
    'Transfers in from joint fundraising committees, as the campaign reported them.'),
  fig('own', 'From the candidate\'s other campaigns', t.value.own_committee_transfers ?? 0, t.value.own_committee_transfers_count ?? 0, t.value.own_transfers_as_of, t.value.own_transfers_filing_id,
    'Money from the candidate\'s own other campaign committees, such as an earlier campaign or a campaign for another office. It moves within the candidate\'s campaigns, so it is not counted as PAC money.'),
  fig('coord', 'Coordinated party spending', t.value.coordinated_party, t.value.coordinated_party_count, t.value.coordinated_as_of, t.value.coordinated_filing_id,
    'Coordinated party expenditures: spent by a party committee in coordination with the campaign, not received by it.')
].filter(f => f.amount !== 0))

const stamp = (f: Figure) => [{ asOf: f.asOf, source: filingSource(props.jurisdiction, f.filing) }]
</script>

<template>
  <div>
    <dl class="figs grid gap-px overflow-hidden rounded-md border border-default bg-(--pt-rule)">
      <div
        v-for="f in main"
        :key="f.key"
        class="min-w-0 bg-default px-4 pt-3 pb-3.5"
      >
        <dt class="flex items-center gap-1 text-xs text-muted">
          {{ f.label }}
          <StampInfo
            :label="`About ${f.label}`"
            :title="f.asOf ? `${f.label}: ${formatUsd(f.amount)}` : f.label"
            :note="f.asOf ? `${f.note} ${f.count.toLocaleString('en-US')} ${f.count === 1 ? 'entry' : 'entries'}.` : `${f.note} Not loaded for this period.`"
            :stamps="stamp(f)"
          />
        </dt>
        <dd class="mt-1 text-[22px] font-semibold tracking-[-0.01em] whitespace-nowrap">
          {{ f.asOf ? compactUsd(f.amount) : '—' }}
        </dd>
      </div>
    </dl>
    <dl
      v-if="more.length"
      class="mt-2 flex flex-wrap gap-x-6 gap-y-1 px-1 text-sm"
    >
      <div
        v-for="f in more"
        :key="f.key"
        class="flex items-center gap-1.5"
      >
        <dt class="text-muted">
          {{ f.label }}
        </dt>
        <dd class="font-semibold">
          {{ formatUsd(f.amount) }}
        </dd>
        <StampInfo
          :label="`About ${f.label}`"
          :note="f.note"
          :stamps="stamp(f)"
        />
      </div>
    </dl>
  </div>
</template>

<style scoped>
.figs { grid-template-columns: repeat(auto-fit, minmax(min(100%, 160px), 1fr)); }
</style>
