<script setup lang="ts" generic="T">
/** The rows of a review list with its empty, error and "Show more" states. */
defineProps<{
  rows: T[]
  total: number
  loading: boolean
  failed: boolean
  empty: string
  rowKey: (row: T) => string | number
}>()
const emit = defineEmits<{ more: [], retry: [] }>()
</script>

<template>
  <div
    v-if="failed"
    class="rounded-md border border-default bg-default px-4 py-7 text-center text-muted"
    role="alert"
  >
    <p>The list could not be loaded.</p>
    <UButton
      label="Try again"
      color="neutral"
      variant="outline"
      class="mt-3"
      @click="emit('retry')"
    />
  </div>
  <p
    v-else-if="!rows.length && !loading"
    class="rounded-md border border-default bg-default px-4 py-7 text-center text-muted"
  >
    {{ empty }}
  </p>
  <!-- "all" draws the rows together, as a table; otherwise each row is a list item. -->
  <slot
    v-else
    name="all"
    :rows="rows"
  >
    <ul
      class="space-y-3"
      :aria-busy="loading"
    >
      <li
        v-for="row in rows"
        :key="rowKey(row)"
      >
        <slot :row="row" />
      </li>
    </ul>
  </slot>
  <div
    v-if="!failed && rows.length < total"
    class="mt-4 text-center"
  >
    <UButton
      label="Show more"
      color="neutral"
      variant="outline"
      :loading="loading"
      @click="emit('more')"
    />
  </div>
</template>
