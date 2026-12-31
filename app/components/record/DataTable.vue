<script setup lang="ts" generic="T extends object">
/*
 * Plain sortable table for the "View as table" dialogs. Column headers sort;
 * numeric columns sort largest first on the first press.
 */
export interface Column<R> {
  key: string
  label: string
  numeric?: boolean
  /** Cell text. Defaults to the row's value at `key`. */
  text?: (row: R) => string
  /** Value to sort by. Defaults to the row's value at `key`. */
  sort?: (row: R) => number | string
  /** Hide below 640px. */
  wide?: boolean
  /** Keep the cell on one line. */
  nowrap?: boolean
}

const props = defineProps<{
  columns: Column<T>[]
  rows: T[]
  caption: string
  initialSort?: string
  initialDir?: 'asc' | 'desc'
  /** Footer cells by column key. */
  footer?: Record<string, string>
  rowKey: (row: T) => string
}>()

const sortKey = ref(props.initialSort ?? '')
const dir = ref<'asc' | 'desc'>(props.initialDir ?? 'desc')

const valueOf = (row: T, key: string) => (row as Record<string, unknown>)[key]

const sorted = computed(() => {
  const col = props.columns.find(c => c.key === sortKey.value)
  if (!col) return props.rows
  const get = col.sort ?? ((r: T) => valueOf(r, col.key) as number | string)
  const sign = dir.value === 'asc' ? 1 : -1
  return props.rows.map((row, i) => ({ row, i })).sort((a, b) => {
    const x = get(a.row)
    const y = get(b.row)
    const cmp = typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? ''))
    return cmp * sign || a.i - b.i
  }).map(w => w.row)
})

function sortBy(col: Column<T>) {
  if (sortKey.value === col.key) dir.value = dir.value === 'asc' ? 'desc' : 'asc'
  else {
    sortKey.value = col.key
    dir.value = col.numeric ? 'desc' : 'asc'
  }
}

function ariaSort(col: Column<T>) {
  if (sortKey.value !== col.key) return undefined
  return dir.value === 'asc' ? 'ascending' : 'descending'
}

function cell(row: T, col: Column<T>) {
  return col.text ? col.text(row) : String(valueOf(row, col.key) ?? '')
}
</script>

<template>
  <div class="overflow-x-auto">
    <table class="w-full border-collapse text-sm">
      <caption class="sr-only">
        {{ caption }}
      </caption>
      <thead>
        <tr class="border-b border-default">
          <th
            v-for="col in columns"
            :key="col.key"
            scope="col"
            :aria-sort="ariaSort(col)"
            class="px-2 py-2 font-semibold whitespace-nowrap"
            :class="[col.numeric ? 'text-right' : 'text-left', col.wide ? 'max-sm:hidden' : '']"
          >
            <button
              type="button"
              class="inline-flex cursor-pointer items-center gap-1"
              :class="col.numeric ? 'flex-row-reverse' : ''"
              @click="sortBy(col)"
            >
              {{ col.label }}
              <UIcon
                :name="sortKey !== col.key ? 'i-lucide-chevrons-up-down' : dir === 'asc' ? 'i-lucide-arrow-up' : 'i-lucide-arrow-down'"
                class="size-3.5 text-muted"
                aria-hidden="true"
              />
            </button>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="row in sorted"
          :key="rowKey(row)"
          class="border-b border-default"
        >
          <td
            v-for="col in columns"
            :key="col.key"
            class="px-2 py-2 align-top"
            :class="[col.numeric ? 'text-right whitespace-nowrap' : '', col.nowrap ? 'whitespace-nowrap' : '', col.wide ? 'max-sm:hidden' : '']"
          >
            <slot
              :name="`cell-${col.key}`"
              :row="row"
            >
              {{ cell(row, col) }}
            </slot>
          </td>
        </tr>
        <tr v-if="!sorted.length">
          <td
            :colspan="columns.length"
            class="px-2 py-4 text-muted"
          >
            No rows.
          </td>
        </tr>
      </tbody>
      <tfoot v-if="footer">
        <tr>
          <td
            v-for="col in columns"
            :key="col.key"
            class="px-2 py-2 font-semibold"
            :class="[col.numeric ? 'text-right whitespace-nowrap' : '', col.wide ? 'max-sm:hidden' : '']"
          >
            {{ footer[col.key] ?? '' }}
          </td>
        </tr>
      </tfoot>
    </table>
  </div>
</template>
