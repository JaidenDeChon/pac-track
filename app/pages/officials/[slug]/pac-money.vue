<script setup lang="ts">
/*
 * PAC money page (DESIGN.md, PAC money page): figures, money by committee type, where PACs are
 * based, contribution size, and every PAC in a sortable table. Direct PAC money only; party money,
 * joint fundraising shares and outside spending are separate figures on the Record page.
 */
import type { CommitteeDonor } from '#shared/types/official'
import type { Column } from '~/components/record/DataTable.vue'
import { periodName } from '#shared/utils/period'
import { pacContributorsFile } from '~/utils/exports/official'
import { formatDate } from '~/utils/format'
import { committeeTypeLabel, compactUsd, directPacs, pacSizeGroups, signedUsd, SOLO_MIN, sumUsd, totalsBy } from '~/utils/money'
import { filingSource, isoToday, titleCaseName } from '~/utils/record'
import { officialFeed } from '~/utils/feeds'
import { officialCard } from '~/utils/shareCards'
import { stateName } from '~/utils/states'

const { record, cycle, setCycle } = await useOfficialRecord()

const money = computed(() => record.value?.money.find(m => m.jurisdiction === 'us') ?? record.value?.money[0] ?? null)
const pacs = computed(() => (money.value ? directPacs(money.value.pacs) : []))
const givers = computed(() => pacs.value.filter(p => p.direct > 0))
const given = computed(() => sumUsd(givers.value.map(p => p.direct)))
const gifts = computed(() => givers.value.reduce((s, p) => s + p.direct_count, 0))
const atLimit = computed(() => (cycle.value === null ? null : givers.value.filter(p => p.direct >= SOLO_MIN).length))
const stamps = computed(() => money.value ? [{ asOf: money.value.totals.direct_as_of, source: filingSource(money.value.jurisdiction, money.value.totals.direct_filing_id) }] : [])

const byType = computed(() => {
  const t = totalsBy(givers.value, p => p.committee_type ?? '', p => p.direct)
  const counts = totalsBy(givers.value, p => p.committee_type ?? '', () => 1)
  return Object.entries(t).sort((a, b) => b[1] - a[1]).map(([k, amount]) => ({ key: k || 'none', label: committeeTypeLabel(k), amount, note: `${counts[k]} ${counts[k] === 1 ? 'committee' : 'committees'}` }))
})
const byState = computed(() => {
  const t = totalsBy(givers.value, p => p.state ?? '', p => p.direct)
  const rows = Object.entries(t).sort((a, b) => b[1] - a[1])
  const top = rows.slice(0, 8).map(([k, amount]) => ({ key: k || 'none', label: stateName(k), amount }))
  const rest = rows.slice(8)
  if (rest.length) top.push({ key: 'rest', label: `${rest.length} other states`, amount: sumUsd(rest.map(r => r[1])) })
  return top
})
const bySize = computed(() => pacSizeGroups(money.value?.pacs ?? []).map(g => ({ ...g, note: `${g.count} ${g.count === 1 ? 'committee' : 'committees'}` })))

// All PACs table
const filter = ref('')
const type = ref('all')
const showAll = ref(false)
const typeItems = computed(() => [{ label: 'All types', value: 'all' }, ...byType.value.map(t => ({ label: t.label, value: t.key }))])
const rows = computed(() => {
  const q = filter.value.trim().toUpperCase()
  return pacs.value.filter(p => (type.value === 'all' || (p.committee_type ?? 'none') === type.value) && (!q || p.name.toUpperCase().includes(q)))
})
const shownRows = computed(() => (showAll.value ? rows.value : [...rows.value].sort((a, b) => b.direct - a.direct).slice(0, 12)))
const columns: Column<CommitteeDonor>[] = [
  { key: 'name', label: 'PAC', text: r => titleCaseName(r.name) },
  { key: 'committee_type', label: 'Type', wide: true, text: r => committeeTypeLabel(r.committee_type) },
  { key: 'state', label: 'State', wide: true, text: r => (r.state ?? '').toUpperCase() },
  { key: 'direct_count', label: 'Gifts', numeric: true, text: r => String(r.direct_count) },
  { key: 'last_on', label: 'Last gift', wide: true, nowrap: true, sort: r => r.last_on ?? '', text: r => r.last_on ? formatDate(r.last_on) : '' },
  { key: 'direct', label: 'Amount', numeric: true, text: r => signedUsd(r.direct) },
  { key: 'filing_id', label: 'Filing', wide: true, text: r => r.filing_id }
]

const outputs = usePageOutputs(() => record.value && {
  path: `/officials/${record.value.person.slug}`,
  query: { cycle: periodName(cycle.value) },
  name: record.value.person.slug,
  card: officialCard(record.value, isoToday()),
  files: (page) => {
    const file = money.value && pacContributorsFile(page, money.value)
    return file ? [file] : []
  },
  feed: officialFeed(record.value.person.slug, record.value.person.full_name)
})

useSeoMeta({
  title: () => (record.value ? `PAC money: ${record.value.person.full_name}` : 'PAC money'),
  description: () => (record.value ? `PAC contributions to ${record.value.person.full_name}, by committee type, state and size, with FEC filing IDs.` : undefined)
})
</script>

<template>
  <div v-if="record && outputs">
    <RecordHeader
      :record="record"
      :cycle="cycle"
      tab="pac-money"
      :outputs="outputs"
      @cycle="setCycle"
    />

    <template v-if="money && givers.length">
      <dl class="figs mt-6 grid gap-px overflow-hidden rounded-md border border-default bg-(--pt-rule)">
        <div class="bg-default px-4 pt-3 pb-3.5">
          <dt class="flex items-center gap-1 text-xs text-muted">
            From PACs
            <StampInfo
              label="About From PACs"
              note="Direct contributions from PACs and other non-party committees, net of refunds."
              :stamps="stamps"
            />
          </dt>
          <dd class="mt-1 text-[22px] font-semibold">
            {{ compactUsd(money.totals.direct_pac) }}
          </dd>
        </div>
        <div class="bg-default px-4 pt-3 pb-3.5">
          <dt class="text-xs text-muted">
            PACs
          </dt>
          <dd class="mt-1 text-[22px] font-semibold">
            {{ givers.length.toLocaleString('en-US') }}
          </dd>
        </div>
        <div class="bg-default px-4 pt-3 pb-3.5">
          <dt class="text-xs text-muted">
            Contributions
          </dt>
          <dd class="mt-1 text-[22px] font-semibold">
            {{ gifts.toLocaleString('en-US') }}
          </dd>
        </div>
        <div class="bg-default px-4 pt-3 pb-3.5">
          <dt class="flex items-center gap-1 text-xs text-muted">
            PACs at the limit
            <StampInfo
              label="About PACs at the limit"
              note="PACs that gave $10,000 or more in the cycle. Most PACs (multicandidate committees) may give $5,000 per election, so $10,000 covers a primary and a general. Shown for a single cycle only."
            />
          </dt>
          <dd class="mt-1 text-[22px] font-semibold">
            {{ atLimit ?? '—' }}
          </dd>
        </div>
      </dl>

      <section
        class="mt-10"
        aria-labelledby="h-type"
      >
        <h2
          id="h-type"
          class="sec-title"
        >
          By type
          <StampInfo
            label="About PAC types"
            note="Committee type as registered with the FEC (Form 1). Shares are of PAC money given in the period, before refunds."
            :stamps="stamps"
          />
        </h2>
        <div class="card mt-4">
          <RecordBarRows
            :rows="byType"
            :whole="given"
          />
        </div>
      </section>

      <div class="two mt-10 grid gap-4">
        <section
          class="card"
          aria-labelledby="h-based"
        >
          <h2
            id="h-based"
            class="card-title"
          >
            Where PACs are based
            <StampInfo
              label="About where PACs are based"
              note="The state in each committee's registration, usually its headquarters or treasurer's address."
              :stamps="stamps"
            />
          </h2>
          <RecordBarRows
            :rows="byState"
            :whole="given"
          />
        </section>
        <section
          class="card"
          aria-labelledby="h-size"
        >
          <h2
            id="h-size"
            class="card-title"
          >
            Contribution size
            <StampInfo
              label="About contribution size"
              note="Each PAC's total for the period, grouped in $1,000 ranges."
              :stamps="stamps"
            />
          </h2>
          <RecordBarRows
            :rows="bySize"
            :whole="given"
          />
        </section>
      </div>

      <section
        class="mt-10"
        aria-labelledby="h-all"
      >
        <h2
          id="h-all"
          class="sec-title"
        >
          All PACs
        </h2>
        <div class="card mt-4">
          <div class="mb-3 flex flex-wrap gap-2">
            <UInput
              v-model="filter"
              icon="i-lucide-search"
              placeholder="Filter by name"
              aria-label="Filter PACs by name"
              class="min-w-56 flex-1"
            />
            <USelect
              v-model="type"
              :items="typeItems"
              aria-label="PAC type"
              class="min-w-48"
            />
          </div>
          <RecordDataTable
            :columns="columns"
            :rows="shownRows"
            caption="All PACs"
            initial-sort="direct"
            :row-key="r => r.slug"
          />
          <div class="mt-3 flex items-center justify-between gap-3 text-sm text-muted">
            <span aria-live="polite">{{ showAll || rows.length <= 12 ? `${rows.length} PACs` : `12 of ${rows.length} PACs` }}</span>
            <UButton
              v-if="rows.length > 12"
              color="neutral"
              variant="outline"
              size="sm"
              :label="showAll ? 'Show fewer' : 'Show all'"
              @click="showAll = !showAll"
            />
          </div>
        </div>
      </section>
    </template>
    <div
      v-else
      class="card mt-6 text-sm text-toned"
    >
      No PAC contributions on file for {{ cycle === null ? 'career' : cycle }}.
      <UButton
        v-if="cycle !== null"
        variant="link"
        color="neutral"
        class="px-1 underline"
        label="Show career"
        @click="setCycle(null)"
      />
    </div>
  </div>
</template>

<style scoped>
.figs { grid-template-columns: repeat(auto-fit, minmax(min(100%, 160px), 1fr)); }
.two { grid-template-columns: repeat(auto-fit, minmax(min(100%, 380px), 1fr)); }
</style>
