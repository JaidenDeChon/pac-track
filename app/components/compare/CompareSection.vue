<script setup lang="ts">
/*
 * A titled part of the comparison: the bars, and the same figures as a table with each side's data
 * date and filing. Controls (dropdowns) go in the `controls` slot, at the top right.
 */
import type { Column } from '../record/DataTable.vue'
import { formatStamp } from '~/utils/format'
import type { CompareGroup, CompareRow, Pair, SideValue } from '~/utils/compare'

const props = defineProps<{
  /** Id of the heading. */
  id: string
  title: string
  about: string
  names: Pair<string>
  groups: CompareGroup[]
  /** Header of the table's first column, e.g. "Kind of money". */
  rowLabel: string
  missing: string
  scale?: number
  /** Rows for the table when the bars show only some of them. */
  tableRows?: CompareRow[]
}>()

const rows = computed(() => props.tableRows ?? props.groups.flatMap(g => g.rows))
const stamp = (v: SideValue | null) => (v?.asOf ? formatStamp(v.asOf, v.source ?? 'no filing listed') : '')
const columns = computed<Column<CompareRow>[]>(() => [
  { key: 'label', label: props.rowLabel },
  ...(['a', 'b'] as const).flatMap((side): Column<CompareRow>[] => [
    { key: side, label: props.names[side], numeric: true, sort: r => r[side]?.amount ?? -Infinity, text: r => r[side]?.exact ?? props.missing },
    { key: `${side}-stamp`, label: side === 'a' ? 'First side\'s date and filing' : 'Second side\'s date and filing', wide: true, sort: r => stamp(r[side]), text: r => stamp(r[side]) }
  ])
])
</script>

<template>
  <section
    class="mt-10"
    :aria-labelledby="id"
  >
    <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
      <h2
        :id="id"
        class="sec-title"
      >
        {{ title }}
        <StampInfo
          :label="`About ${title}`"
          :note="about"
        />
      </h2>
      <div class="flex flex-wrap items-center gap-2">
        <slot name="controls" />
        <RecordTableDialog
          v-if="rows.length"
          :title="title"
          :description="about"
        >
          <RecordDataTable
            :columns="columns"
            :rows="rows"
            :caption="title"
            :row-key="r => r.key"
          />
        </RecordTableDialog>
      </div>
    </div>
    <slot name="before" />
    <CompareRows
      v-if="rows.length"
      :names="names"
      :groups="groups"
      :scale="scale"
      :missing="missing"
    />
    <slot name="after" />
  </section>
</template>
