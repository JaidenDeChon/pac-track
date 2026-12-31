<script setup lang="ts">
/*
 * Outside spending in the race. Per candidate, spending against (left) and for (right) are drawn
 * as two separate bars from a shared middle line, never added. Below, the spenders, each with the
 * candidates it spent for or against. "View as table" lists every spender and candidate pair.
 */
import type { RaceRecord } from '#shared/types/race'
import type { Column } from '../record/DataTable.vue'
import { formatDate, formatUsd } from '~/utils/format'
import { committeeTypeLabel, compactUsd } from '~/utils/money'
import { filingSource, partyInfo, titleCaseName } from '~/utils/record'

const props = defineProps<{
  record: RaceRecord
}>()

const open = ref(false)
defineExpose({ showAll: () => (open.value = true) })

const j = computed(() => props.record.race.jurisdiction)
const bySlug = computed(() => new Map(props.record.candidates.map(c => [c.slug, c])))

const people = computed(() => props.record.candidates
  .map(c => ({ c, f: Number(c.totals?.outside_support) || 0, a: Number(c.totals?.outside_oppose) || 0 }))
  .filter(x => x.f > 0 || x.a > 0)
  .sort((x, y) => Math.max(y.f, y.a) - Math.max(x.f, x.a)))
const max = computed(() => Math.max(1, ...people.value.flatMap(x => [x.f, x.a])))

const SHOW = 8
const spenders = computed(() => props.record.spenders.slice(0, SHOW))

interface Row { key: string, spender: string, type: string, candidate: string, supports: number, opposes: number, asOf: string, filing: string }
const rows = computed<Row[]>(() => props.record.spenders.flatMap(s => s.rows.map(r => ({
  key: `${s.slug}:${r.slug}`,
  spender: titleCaseName(s.name),
  type: committeeTypeLabel(s.committee_type),
  candidate: bySlug.value.get(r.slug)?.full_name ?? r.slug,
  supports: Number(r.supports) || 0,
  opposes: Number(r.opposes) || 0,
  asOf: r.as_of,
  filing: r.filing_id
}))))
const columns: Column<Row>[] = [
  { key: 'spender', label: 'Spender' },
  { key: 'type', label: 'Type', wide: true },
  { key: 'candidate', label: 'Candidate', nowrap: true },
  { key: 'supports', label: 'Supporting', numeric: true, text: r => (r.supports ? formatUsd(r.supports) : '') },
  { key: 'opposes', label: 'Opposing', numeric: true, text: r => (r.opposes ? formatUsd(r.opposes) : '') },
  { key: 'filing', label: 'Latest filing', wide: true, nowrap: true, text: r => `${r.filing} · ${formatDate(r.asOf)}` }
]
</script>

<template>
  <section
    v-if="people.length"
    class="mt-10"
    aria-labelledby="h-outside"
  >
    <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
      <h2
        id="h-outside"
        class="sec-title"
      >
        Outside spending
        <StampInfo
          label="About outside spending"
          note="Independent expenditures by groups that do not coordinate with the campaigns, from 24- and 48-hour reports. Spending for and against each candidate are separate amounts, never added together."
          :stamps="people.map(x => ({ label: x.c.full_name, asOf: x.c.totals?.outside_as_of, source: filingSource(j, x.c.totals?.outside_filing_id) }))"
        />
      </h2>
      <RecordTableDialog
        v-model:open="open"
        title="Outside spending"
        description="One row per spender and candidate. Supporting and opposing are separate amounts."
      >
        <RecordDataTable
          :columns="columns"
          :rows="rows"
          caption="Outside spending by spender and candidate"
          initial-sort="opposes"
          :row-key="r => r.key"
        />
      </RecordTableDialog>
    </div>

    <div class="grid gap-4 lg:grid-cols-2">
      <div class="card">
        <h3 class="card-title">
          By candidate
        </h3>
        <div
          class="mb-2 grid grid-cols-2 text-xs text-muted"
          aria-hidden="true"
        >
          <span class="pr-2 text-right"><span class="text-error">✕</span> Against</span>
          <span class="pl-2"><span class="text-success">✓</span> For</span>
        </div>
        <ul class="grid gap-3">
          <li
            v-for="x in people"
            :key="x.c.slug"
            :class="partyInfo(x.c.party).cls"
          >
            <div class="mb-1 flex items-center gap-2 text-sm">
              <b
                class="inline-grid size-[18px] shrink-0 place-items-center rounded-full bg-(--party) text-[11px] text-(--pt-surface)"
                :title="partyInfo(x.c.party).name"
              >{{ partyInfo(x.c.party).letter }}</b>
              <span class="truncate font-medium">{{ x.c.full_name }}</span>
            </div>
            <div class="grid grid-cols-2 items-center">
              <div class="flex items-center justify-end gap-2 border-r border-(--pt-ink-3) pr-0">
                <span class="text-xs whitespace-nowrap tabular-nums">{{ x.a ? compactUsd(x.a) : '' }}</span>
                <span
                  class="block h-3 rounded-l-full bg-error/70"
                  :style="{ width: `${(x.a / max) * 80}%` }"
                  :aria-label="`Against: ${formatUsd(x.a)}`"
                  role="img"
                />
              </div>
              <div class="flex items-center gap-2">
                <span
                  class="block h-3 rounded-r-full bg-success/70"
                  :style="{ width: `${(x.f / max) * 80}%` }"
                  :aria-label="`For: ${formatUsd(x.f)}`"
                  role="img"
                />
                <span class="text-xs whitespace-nowrap tabular-nums">{{ x.f ? compactUsd(x.f) : '' }}</span>
              </div>
            </div>
          </li>
        </ul>
      </div>

      <div class="card">
        <h3 class="card-title">
          By spender
        </h3>
        <ol class="grid gap-2.5">
          <li
            v-for="s in spenders"
            :key="s.slug"
            class="grid grid-cols-[auto_minmax(0,1fr)] gap-2.5 text-sm"
          >
            <RecordCommitteeAvatar
              :name="s.name"
              size="sm"
            />
            <div class="min-w-0">
              <div class="truncate font-medium">
                {{ titleCaseName(s.name) }}
              </div>
              <ul class="mt-0.5 grid gap-0.5 text-xs">
                <template
                  v-for="r in s.rows"
                  :key="r.slug"
                >
                  <li
                    v-if="Number(r.supports) > 0"
                    class="flex justify-between gap-2"
                  >
                    <span class="truncate"><span class="text-success">✓</span> For {{ bySlug.get(r.slug)?.full_name }}</span>
                    <b class="font-semibold tabular-nums">{{ formatUsd(Number(r.supports)) }}</b>
                  </li>
                  <li
                    v-if="Number(r.opposes) > 0"
                    class="flex justify-between gap-2"
                  >
                    <span class="truncate"><span class="text-error">✕</span> Against {{ bySlug.get(r.slug)?.full_name }}</span>
                    <b class="font-semibold tabular-nums">{{ formatUsd(Number(r.opposes)) }}</b>
                  </li>
                </template>
              </ul>
            </div>
          </li>
        </ol>
        <UButton
          v-if="record.spenders.length > SHOW"
          variant="link"
          color="neutral"
          class="mt-2 px-0 underline"
          :label="`See all ${record.spenders.length} spenders`"
          @click="open = true"
        />
      </div>
    </div>
  </section>
</template>
