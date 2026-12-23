<script setup lang="ts">
/*
 * Individual donors: the largest named donors (only those who gave this candidate $1,000 or more
 * in a cycle are named) and the employers reported by everyone else. Direct and conduit money stay
 * in separate columns.
 */
import type { EmployerTotal, IndividualDonor, JurisdictionMoney } from '#shared/types/official'
import type { Column } from './DataTable.vue'
import { formatUsd } from '~/utils/format'
import { employerLabel, signedUsd } from '~/utils/money'
import { filingSource, titleCaseName } from '~/utils/record'

const props = defineProps<{
  money: JurisdictionMoney
}>()

const byDirect = computed(() => [...props.money.individuals].filter(d => d.direct > 0).sort((a, b) => b.direct - a.direct).slice(0, 8))
const employers = computed(() => [...props.money.employers].filter(e => e.direct > 0).sort((a, b) => b.direct - a.direct).slice(0, 8))
const empMax = computed(() => Math.max(1, ...employers.value.map(e => e.direct)))
const hasConduits = computed(() => props.money.totals.earmarked !== 0)

const where = (d: IndividualDonor) => [d.city ? titleCaseName(d.city) : null, d.state?.toUpperCase()].filter(Boolean).join(', ')
const job = (d: IndividualDonor) => [d.occupation, d.employer].filter(Boolean).map(s => titleCaseName(s!)).join(', ')

const donorColumns = computed<Column<IndividualDonor>[]>(() => [
  { key: 'name', label: 'Donor', text: r => titleCaseName(r.name) },
  { key: 'employer', label: 'Occupation and employer', wide: true, text: r => job(r) },
  { key: 'state', label: 'Place', wide: true, text: r => where(r) },
  { key: 'direct', label: 'Direct', numeric: true, text: r => r.direct ? signedUsd(r.direct) : '' },
  ...(hasConduits.value ? [{ key: 'earmarked', label: 'Via conduits', numeric: true, text: (r: IndividualDonor) => r.earmarked ? signedUsd(r.earmarked) : '' }] : []),
  { key: 'filing_id', label: 'Filing', wide: true, text: r => r.filing_id }
])
const employerColumns = computed<Column<EmployerTotal>[]>(() => [
  { key: 'employer', label: 'Employer', text: r => titleCaseName(employerLabel(r.employer)) },
  { key: 'direct', label: 'Direct', numeric: true, text: r => r.direct ? formatUsd(r.direct) : '' },
  { key: 'direct_count', label: 'Gifts', numeric: true, wide: true, text: r => String(r.direct_count) },
  ...(hasConduits.value ? [{ key: 'earmarked', label: 'Via conduits', numeric: true, text: (r: EmployerTotal) => r.earmarked ? formatUsd(r.earmarked) : '' }] : [])
])
const stamps = computed(() => [
  { label: 'Direct', asOf: props.money.totals.direct_as_of, source: filingSource(props.money.jurisdiction, props.money.totals.direct_filing_id) },
  ...(hasConduits.value ? [{ label: 'Via conduits', asOf: props.money.totals.earmarked_as_of, source: filingSource(props.money.jurisdiction, props.money.totals.earmarked_filing_id) }] : [])
])
</script>

<template>
  <section
    v-if="money.individuals.length || money.employers.length"
    class="mt-10"
    aria-labelledby="h-ind"
  >
    <h2
      id="h-ind"
      class="sec-title"
    >
      Individual donors
      <StampInfo
        label="About individual donors"
        note="Donors are named only when they gave this candidate $1,000 or more in a cycle. Money from everyone else is grouped by the employer each donor reported, which shows where donors work, not gifts from the companies."
        :stamps="stamps"
      />
    </h2>
    <div class="ind mt-4 grid gap-4">
      <div class="card">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <h3 class="card-title">
            Largest named donors
          </h3>
          <RecordTableDialog
            title="Named individual donors"
            :description="`${money.individual_stats.count.toLocaleString('en-US')} donors gave $1,000 or more. The ${money.individuals.length} largest by each kind are listed.`"
          >
            <RecordDataTable
              :columns="donorColumns"
              :rows="money.individuals"
              caption="Named individual donors"
              initial-sort="direct"
              :row-key="r => r.slug"
            />
          </RecordTableDialog>
        </div>
        <ol class="grid gap-2">
          <li
            v-for="d in byDirect"
            :key="d.slug"
            class="grid grid-cols-[minmax(0,1fr)_auto] gap-3 text-sm"
          >
            <span class="min-w-0">
              <span class="block truncate">{{ titleCaseName(d.name) }}</span>
              <small class="block truncate text-xs text-muted">{{ [job(d), where(d)].filter(Boolean).join(' · ') }}</small>
            </span>
            <b class="font-semibold">{{ formatUsd(d.direct) }}</b>
          </li>
        </ol>
        <p
          v-if="!byDirect.length"
          class="text-sm text-muted"
        >
          No named direct donors this period.
        </p>
      </div>

      <div class="card">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <h3 class="card-title">
            Top employers of other donors
          </h3>
          <RecordTableDialog
            title="Employers of donors who gave less than $1,000"
            :description="`${money.employer_stats.count.toLocaleString('en-US')} employers. The ${money.employers.length} largest by each kind are listed.`"
          >
            <RecordDataTable
              :columns="employerColumns"
              :rows="money.employers"
              caption="Employers of donors who gave less than $1,000"
              initial-sort="direct"
              :row-key="r => r.employer || 'none'"
            />
          </RecordTableDialog>
        </div>
        <ol class="grid gap-1.5">
          <li
            v-for="e in employers"
            :key="e.employer || 'none'"
            class="emp grid items-center gap-2.5 text-sm"
          >
            <span class="truncate">{{ titleCaseName(employerLabel(e.employer)) }}</span>
            <span class="h-2.5 rounded-[3px] bg-elevated">
              <span
                class="block h-full rounded-[3px] bg-(--pt-chart-1)"
                :style="{ width: `${(e.direct / empMax) * 100}%` }"
              />
            </span>
            <b class="text-right font-medium">{{ formatUsd(e.direct) }}</b>
          </li>
        </ol>
      </div>
    </div>
  </section>
</template>

<style scoped>
.ind { grid-template-columns: repeat(auto-fit, minmax(min(100%, 380px), 1fr)); }
.emp { grid-template-columns: minmax(0, 12em) minmax(0, 1fr) 6.5em; }
</style>
