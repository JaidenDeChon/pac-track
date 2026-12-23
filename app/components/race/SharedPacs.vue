<script setup lang="ts">
/*
 * Committees that gave direct contributions to more than one candidate in the race: one row per
 * committee, with what it gave each candidate as separate amounts (never totaled across candidates).
 */
import type { RaceRecord, SharedPac } from '#shared/types/race'
import type { Column } from '../record/DataTable.vue'
import { formatDate, formatUsd } from '~/utils/format'
import { committeeTypeLabel } from '~/utils/money'
import { filingSource, partyInfo, titleCaseName } from '~/utils/record'

const props = defineProps<{
  record: RaceRecord
}>()

const j = computed(() => props.record.race.jurisdiction)
const bySlug = computed(() => new Map(props.record.candidates.map(c => [c.slug, c])))
const SHOW = 8
const list = computed(() => props.record.shared_pacs.slice(0, SHOW))

interface Row { key: string, pac: string, type: string, candidate: string, direct: number, count: number, asOf: string, filing: string }
const rows = computed<Row[]>(() => props.record.shared_pacs.flatMap((p: SharedPac) => p.rows.map(r => ({
  key: `${p.slug}:${r.slug}`,
  pac: titleCaseName(p.name),
  type: committeeTypeLabel(p.committee_type),
  candidate: bySlug.value.get(r.slug)?.full_name ?? r.slug,
  direct: Number(r.direct) || 0,
  count: r.direct_count,
  asOf: r.as_of,
  filing: r.filing_id
}))))
const columns: Column<Row>[] = [
  { key: 'pac', label: 'Committee' },
  { key: 'type', label: 'Type', wide: true },
  { key: 'candidate', label: 'Gave to', nowrap: true },
  { key: 'count', label: 'Gifts', numeric: true, wide: true, text: r => String(r.count) },
  { key: 'direct', label: 'Direct', numeric: true, text: r => formatUsd(r.direct) },
  { key: 'filing', label: 'Latest filing', wide: true, nowrap: true, text: r => `${r.filing} · ${formatDate(r.asOf)}` }
]
</script>

<template>
  <section
    v-if="record.shared_pacs.length"
    class="mt-10"
    aria-labelledby="h-shared"
  >
    <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
      <h2
        id="h-shared"
        class="sec-title"
      >
        Committees that gave to more than one candidate
        <StampInfo
          label="About committees that gave to more than one candidate"
          note="PACs and party committees with direct contributions to two or more candidates in this race, net of refunds. Each amount is one committee's gifts to one candidate."
        />
      </h2>
      <RecordTableDialog
        :title="`Committees that gave to more than one candidate (${record.shared_pacs.length})`"
        description="One row per committee and candidate. Direct contributions only."
        :button-label="`View all ${record.shared_pacs.length} as a table`"
      >
        <RecordDataTable
          :columns="columns"
          :rows="rows"
          caption="Committees that gave to more than one candidate"
          initial-sort="direct"
          :row-key="r => r.key"
        />
      </RecordTableDialog>
    </div>
    <div class="card">
      <ol class="grid gap-3">
        <li
          v-for="p in list"
          :key="p.slug"
          class="grid grid-cols-[auto_minmax(0,1fr)] gap-2.5 border-b border-default pb-3 text-sm last:border-0 last:pb-0"
        >
          <RecordCommitteeAvatar
            :name="p.name"
            size="sm"
          />
          <div class="min-w-0">
            <div class="flex flex-wrap items-baseline justify-between gap-x-3">
              <span class="font-medium">{{ titleCaseName(p.name) }}</span>
              <small class="text-xs text-muted">{{ committeeTypeLabel(p.committee_type) }}</small>
            </div>
            <ul class="mt-1 flex flex-wrap gap-1.5">
              <li
                v-for="r in p.rows"
                :key="r.slug"
                class="inline-flex items-center gap-1.5 rounded-full border border-default py-0.5 pr-1 pl-0.5 text-xs"
                :class="partyInfo(bySlug.get(r.slug)?.party).cls"
              >
                <b
                  class="inline-grid size-[16px] place-items-center rounded-full bg-(--party) text-[10px] text-(--pt-surface)"
                  aria-hidden="true"
                >{{ partyInfo(bySlug.get(r.slug)?.party).letter }}</b>
                {{ bySlug.get(r.slug)?.last_name }}
                <b class="font-semibold tabular-nums">{{ formatUsd(Number(r.direct)) }}</b>
                <StampInfo
                  :label="`About ${titleCaseName(p.name)} to ${bySlug.get(r.slug)?.full_name}`"
                  :title="`${formatUsd(Number(r.direct))} in ${r.direct_count} ${r.direct_count === 1 ? 'gift' : 'gifts'}`"
                  :stamps="[{ asOf: r.as_of, source: filingSource(j, r.filing_id) }]"
                />
              </li>
            </ul>
          </div>
        </li>
      </ol>
    </div>
  </section>
</template>
