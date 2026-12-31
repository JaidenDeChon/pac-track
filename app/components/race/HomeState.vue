<script setup lang="ts">
/*
 * Share of each candidate's itemized individual money from donors in the race's state.
 * One kind at a time (direct, or via conduits); the two are never added together.
 */
import type { RaceRecord } from '#shared/types/race'
import type { Column } from '../record/DataTable.vue'
import { formatUsd } from '~/utils/format'
import { compactUsd, formatShare } from '~/utils/money'
import { filingSource, partyInfo } from '~/utils/record'
import { inStateShare } from '~/utils/race'
import { stateName } from '~/utils/states'

const props = defineProps<{
  record: RaceRecord
}>()

const kind = ref<'direct' | 'earmarked'>('direct')
const state = computed(() => stateName(props.record.race.state))
const j = computed(() => props.record.race.jurisdiction)
const hasConduits = computed(() => props.record.candidates.some(c => Number(c.in_state?.all_earmarked) > 0))

const rows = computed(() => props.record.candidates
  .map(c => ({ c, ...inStateShare(c, kind.value) }))
  .filter(x => x.whole > 0)
  .sort((a, b) => (b.share ?? 0) - (a.share ?? 0) || b.whole - a.whole))

interface Row { slug: string, name: string, inState: number, whole: number }
const columns = computed<Column<Row>[]>(() => [
  { key: 'name', label: 'Candidate', nowrap: true },
  { key: 'inState', label: `From ${state.value}`, numeric: true, text: r => formatUsd(r.inState) },
  { key: 'out', label: 'From elsewhere or no state listed', numeric: true, sort: r => r.whole - r.inState, text: r => formatUsd(r.whole - r.inState) },
  { key: 'whole', label: 'All itemized', numeric: true, text: r => formatUsd(r.whole) },
  { key: 'share', label: `Share from ${state.value}`, numeric: true, sort: r => (r.whole ? r.inState / r.whole : 0), text: r => formatShare(r.inState, r.whole) }
])
const tableRows = computed<Row[]>(() => rows.value.map(x => ({ slug: x.c.slug, name: x.c.full_name, inState: x.inState, whole: x.whole })))
</script>

<template>
  <section
    v-if="rows.length"
    class="mt-10"
    aria-labelledby="h-home"
  >
    <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
      <h2
        id="h-home"
        class="sec-title"
      >
        Individual money from {{ state }}
        <StampInfo
          :label="`About individual money from ${state}`"
          :note="`Itemized contributions from individuals, by the state on the donor's filing. The share is of each candidate's itemized individual money of the same kind, including gifts with no state listed. Gifts of $200 or less are mostly not itemized.`"
          :stamps="rows.map(x => ({ label: x.c.full_name, asOf: x.c.in_state?.as_of, source: filingSource(j, x.c.in_state?.filing_id) }))"
        />
      </h2>
      <div class="flex flex-wrap items-center gap-2">
        <UFieldGroup
          v-if="hasConduits"
          size="sm"
          role="group"
          aria-label="Kind of individual money"
        >
          <UButton
            label="Direct"
            :color="kind === 'direct' ? 'primary' : 'neutral'"
            :variant="kind === 'direct' ? 'solid' : 'outline'"
            :aria-pressed="kind === 'direct'"
            @click="kind = 'direct'"
          />
          <UButton
            label="Via conduits"
            :color="kind === 'earmarked' ? 'primary' : 'neutral'"
            :variant="kind === 'earmarked' ? 'solid' : 'outline'"
            :aria-pressed="kind === 'earmarked'"
            @click="kind = 'earmarked'"
          />
        </UFieldGroup>
        <RecordTableDialog
          :title="`Individual money from ${state}`"
          :description="kind === 'direct' ? 'Itemized direct contributions from individuals.' : 'Itemized contributions from individuals via conduits.'"
        >
          <RecordDataTable
            :columns="columns"
            :rows="tableRows"
            caption="Individual money by donor state"
            initial-sort="share"
            :row-key="r => r.slug"
          />
        </RecordTableDialog>
      </div>
    </div>
    <div class="card">
      <ul class="grid gap-2.5">
        <li
          v-for="x in rows"
          :key="x.c.slug"
          class="grid grid-cols-[minmax(0,14rem)_minmax(0,1fr)_8.5rem] items-center max-sm:grid-cols-[minmax(0,1fr)_8rem] gap-x-3 gap-y-1 text-sm"
          :class="partyInfo(x.c.party).cls"
        >
          <span class="flex min-w-0 items-center gap-2">
            <b
              class="inline-grid size-[18px] shrink-0 place-items-center rounded-full bg-(--party) text-[11px] text-(--pt-surface)"
              :title="partyInfo(x.c.party).name"
            >{{ partyInfo(x.c.party).letter }}</b>
            <span class="truncate">{{ x.c.full_name }}</span>
          </span>
          <span
            class="flex h-3 max-sm:col-span-full max-sm:row-start-2 overflow-hidden rounded-full bg-(--pt-surface-2)"
            role="img"
            :aria-label="`${formatShare(x.inState, x.whole)} from ${state}`"
          >
            <span
              class="block h-full bg-(--pt-seq-3)"
              :style="{ width: `${x.share === null ? 0 : x.share * 100}%` }"
            />
          </span>
          <span class="text-right whitespace-nowrap">
            <b class="font-semibold tabular-nums">{{ formatShare(x.inState, x.whole) }}</b>
            <small class="ml-1.5 text-xs text-muted">of {{ compactUsd(x.whole) }}</small>
          </span>
        </li>
      </ul>
      <div class="mt-3 flex gap-4 text-xs text-muted">
        <span class="flex items-center gap-1.5"><i class="size-3 rounded-[3px] bg-(--pt-seq-3)" />From {{ state }}</span>
        <span class="flex items-center gap-1.5"><i class="size-3 rounded-[3px] bg-(--pt-surface-2)" />Elsewhere or no state listed</span>
      </div>
    </div>
  </section>
</template>
