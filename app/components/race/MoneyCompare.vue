<script setup lang="ts">
/*
 * Candidates side by side, one kind of money at a time (tabs). Bars are scaled to the largest
 * candidate for that kind. Kinds are never added together, and candidates are never added together.
 * "View as table" lists every candidate and every kind, each in its own column.
 */
import type { RaceCandidate } from '#shared/types/race'
import { formatUsd } from '~/utils/format'
import { compactUsd } from '~/utils/money'
import { partyInfo } from '~/utils/record'
import { COMPARE_KINDS, type KindValue } from '~/utils/race'
import type { Column } from '../record/DataTable.vue'

const props = defineProps<{
  candidates: RaceCandidate[]
  jurisdiction: string
  year: number
}>()

const kindKey = ref(COMPARE_KINDS[0]!.key)
const kind = computed(() => COMPARE_KINDS.find(k => k.key === kindKey.value)!)
/** Kinds that are on file for at least one candidate. */
const kinds = computed(() => COMPARE_KINDS.filter(k => props.candidates.some(c => k.value(c, props.jurisdiction) !== null)))

const rows = computed(() => props.candidates.map(c => ({ c, v: kind.value.value(c, props.jurisdiction) }))
  .sort((a, b) => (b.v?.amount ?? -Infinity) - (a.v?.amount ?? -Infinity) || a.c.last_name.localeCompare(b.c.last_name)))
const max = computed(() => Math.max(1, ...rows.value.map(r => Math.abs(r.v?.amount ?? 0))))

const stamps = computed(() => rows.value.filter(r => r.v).map(r => ({ label: r.c.full_name, asOf: r.v!.asOf, source: r.v!.source })))

interface TableRow { slug: string, name: string, party: string, values: Record<string, KindValue | null> }
const tableRows = computed<TableRow[]>(() => props.candidates.map(c => ({
  slug: c.slug,
  name: c.full_name,
  party: partyInfo(c.party).name,
  values: Object.fromEntries(COMPARE_KINDS.map(k => [k.key, k.value(c, props.jurisdiction)]))
})))
const columns = computed<Column<TableRow>[]>(() => [
  { key: 'name', label: 'Candidate', nowrap: true },
  { key: 'party', label: 'Party', wide: true },
  ...kinds.value.map(k => ({
    key: k.key,
    label: k.label,
    numeric: true,
    text: (r: TableRow) => (r.values[k.key] ? formatUsd(r.values[k.key]!.amount) : '—'),
    sort: (r: TableRow) => r.values[k.key]?.amount ?? -Infinity
  }))
])
</script>

<template>
  <section
    class="mt-10"
    aria-labelledby="h-compare"
  >
    <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
      <h2
        id="h-compare"
        class="sec-title"
      >
        Money compared, {{ year }}
      </h2>
      <RecordTableDialog
        title="Money compared"
        :description="`Each kind of money is its own column; none are added together. ${year}.`"
      >
        <RecordDataTable
          :columns="columns"
          :rows="tableRows"
          caption="Money by candidate and kind"
          initial-sort="raised"
          :row-key="r => r.slug"
        />
      </RecordTableDialog>
    </div>

    <div class="card">
      <div
        class="-mx-1 [scrollbar-width:thin] mb-4 flex gap-1.5 overflow-x-auto px-1 pb-1"
        role="tablist"
        aria-label="Kind of money"
      >
        <UButton
          v-for="k in kinds"
          :key="k.key"
          role="tab"
          size="sm"
          :label="k.label"
          :aria-selected="k.key === kindKey"
          :color="k.key === kindKey ? 'primary' : 'neutral'"
          :variant="k.key === kindKey ? 'solid' : 'outline'"
          class="shrink-0 rounded-full"
          @click="kindKey = k.key"
        />
      </div>

      <div class="mb-2 flex items-center gap-1 text-sm font-semibold">
        {{ kind.label }}
        <StampInfo
          :label="`About ${kind.label}`"
          :note="kind.note"
          :stamps="stamps"
        />
      </div>

      <ul
        class="grid gap-2"
        role="tabpanel"
      >
        <li
          v-for="r in rows"
          :key="r.c.slug"
          class="grid grid-cols-[minmax(0,14rem)_minmax(0,1fr)_5.5rem] items-center max-sm:grid-cols-[minmax(0,1fr)_5rem] gap-x-3 gap-y-1 text-sm"
          :class="partyInfo(r.c.party).cls"
        >
          <span class="flex min-w-0 items-center gap-2">
            <b
              class="inline-grid size-[18px] shrink-0 place-items-center rounded-full bg-(--party) text-[11px] text-(--pt-surface)"
              :title="partyInfo(r.c.party).name"
            >{{ partyInfo(r.c.party).letter }}</b>
            <NuxtLink
              :to="`/officials/${r.c.slug}?cycle=${year}`"
              class="truncate no-underline hover:underline"
            >{{ r.c.full_name }}</NuxtLink>
          </span>
          <span
            class="h-3 max-sm:col-span-full max-sm:row-start-2 overflow-hidden rounded-full bg-(--pt-surface-2)"
            aria-hidden="true"
          >
            <span
              class="block h-full rounded-full bg-(--pt-seq-3) transition-[width] duration-(--pt-duration-motion) ease-in-out"
              :style="{ width: `${r.v && r.v.amount > 0 ? Math.max(1, (r.v.amount / max) * 100) : 0}%` }"
            />
          </span>
          <span
            class="text-right font-semibold whitespace-nowrap tabular-nums"
            :title="r.v ? formatUsd(r.v.amount) : undefined"
          >{{ r.v ? compactUsd(r.v.amount) : '—' }}</span>
        </li>
      </ul>
    </div>
  </section>
</template>
