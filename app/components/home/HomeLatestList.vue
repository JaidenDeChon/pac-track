<script setup lang="ts" generic="T extends { as_of: string }">
/*
 * One kind of activity on an official's card: a heading with its data date, then the newest rows.
 * The list always takes the height of a full one, so a card does not move the page when it loads.
 */
import type { LatestList } from '#shared/types/latest'
import { LATEST_ROWS } from '#shared/utils/latest'
import { formatDate } from '~/utils/format'
import { emptyReason, listDate } from '~/utils/latest'

const props = defineProps<{
  title: string
  note: string
  /** Null while loading. */
  list: LatestList<T> | null
  /** Rows of votes are taller than rows of money. */
  size: 'vote' | 'money'
  rowKey: (row: T) => string
}>()

const rows = computed<T[]>(() => props.list?.rows ?? [])
const date = computed(() => props.list && listDate(props.list))
const empty = computed(() => props.list && emptyReason(props.list))
</script>

<template>
  <section :style="{ '--count': LATEST_ROWS }">
    <div class="flex h-7 items-start justify-between gap-2 border-b border-default">
      <h3 class="flex min-w-0 items-center gap-1 text-sm font-semibold">
        <span class="truncate">{{ title }}</span>
        <StampInfo
          v-if="list"
          :label="`About ${title.toLowerCase()}`"
          :title="title"
          :note="note"
        />
      </h3>
      <span
        v-if="date"
        class="text-xs leading-5 whitespace-nowrap text-muted"
      >As of {{ formatDate(date) }}</span>
      <USkeleton
        v-else-if="!list"
        class="mt-1 h-3 w-24"
      />
    </div>
    <p
      v-if="empty"
      class="home-rows py-2.5 text-sm text-muted"
      :class="`home-rows-${size}`"
    >
      {{ empty }}
    </p>
    <ul
      v-else-if="list"
      class="home-rows"
      :class="`home-rows-${size}`"
    >
      <li
        v-for="row in rows"
        :key="rowKey(row)"
        class="home-row"
      >
        <slot :row="row" />
      </li>
    </ul>
    <div
      v-else
      class="home-rows"
      :class="`home-rows-${size}`"
    >
      <div
        v-for="n in LATEST_ROWS"
        :key="n"
        class="home-row"
      >
        <USkeleton class="h-4 w-3/5" />
        <USkeleton
          v-if="size === 'vote'"
          class="mt-2 h-9 w-full"
        />
        <USkeleton class="mt-2 h-3 w-2/5" />
      </div>
    </div>
  </section>
</template>

<style scoped>
.home-rows { --row: 3.875rem; min-height: calc(var(--row) * var(--count)); }
.home-rows-vote { --row: 6.75rem; }
.home-row { min-height: var(--row); padding: 0.5rem 0; }
.home-row + .home-row { border-top: 1px solid var(--pt-rule); }
</style>
