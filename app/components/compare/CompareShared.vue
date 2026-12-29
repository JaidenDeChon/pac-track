<script setup lang="ts">
/*
 * What two sides have in common: PACs that gave to both people, or candidates both donors gave to or
 * spent on. One kind of money, so every bar is on one scale. Amounts are never added across the sides.
 */
import type { SharedSort } from '#shared/utils/compare'
import { scaleOf, sortShared, type Pair, type Shared } from '~/utils/compare'

const props = defineProps<{
  title: string
  about: string
  names: Pair<string>
  shared: Shared
  rowLabel: string
  /** One sentence with the counts, or that there are none. */
  summary: string
  /** Words for a side with nothing on file. */
  missing: string
}>()
const sort = defineModel<SharedSort>('sort', { required: true })

/** Rows shown before "Show all". */
const FEW = 10
const showAll = ref(false)
const sorted = computed(() => sortShared(props.shared.rows, sort.value))
const shown = computed(() => (showAll.value ? sorted.value : sorted.value.slice(0, FEW)))
const sorts = computed<{ label: string, value: SharedSort }[]>(() => [
  { label: 'Largest amount', value: 'largest' },
  { label: `Most: ${props.names.a}`, value: 'a' },
  { label: `Most: ${props.names.b}`, value: 'b' },
  { label: 'Name, A to Z', value: 'name' }
])
</script>

<template>
  <CompareSection
    id="h-shared"
    :title="title"
    :about="about"
    :names="names"
    :groups="[{ key: 'shared', rows: shown }]"
    :table-rows="sorted"
    :row-label="rowLabel"
    :scale="scaleOf(sorted)"
    :missing="missing"
  >
    <template #controls>
      <slot name="controls" />
      <USelect
        v-if="shared.rows.length > 1"
        v-model="sort"
        :items="sorts"
        size="sm"
        icon="i-lucide-arrow-down-up"
        aria-label="Sort by"
        class="max-w-64"
      />
    </template>
    <template #before>
      <p
        class="mb-3 text-sm text-toned"
        aria-live="polite"
      >
        {{ summary }}
      </p>
    </template>
    <template #after>
      <UButton
        v-if="sorted.length > FEW"
        variant="link"
        color="neutral"
        class="mt-3 px-0 underline"
        :label="showAll ? 'Show fewer' : `Show all ${sorted.length}`"
        @click="showAll = !showAll"
      />
    </template>
  </CompareSection>
</template>
