<script setup lang="ts">
/*
 * Controls above a review list: the view on the left, filter and sort dropdowns at the top right of the
 * content, and the count. Every choice lives in the URL; a default is left out of it.
 */
export interface Choice {
  label: string
  value: string
}

const props = defineProps<{
  /** The first one is the default. */
  views?: Choice[]
  filters?: { key: string, label: string, items: Choice[] }[]
  /** Order when the URL says nothing. */
  defaultSort: 'new' | 'old'
  /** Label for the 'old' order; lists by name or score say so. */
  oldLabel?: string
  total: number
  loading: boolean
  /** What is counted, singular and plural. */
  noun: [string, string]
}>()

/** Select items need a value, so "all" stands for no filter. */
const ALL = 'all'

const route = useRoute()
const router = useRouter()

const param = (key: string) => String(route.query[key] ?? '')
const view = computed(() => props.views?.find(v => v.value === param('view'))?.value ?? props.views?.[0]?.value)
const sort = computed(() => (['new', 'old'].includes(param('sort')) ? param('sort') : props.defaultSort))
const sorts = computed<Choice[]>(() => [
  { label: props.oldLabel ?? 'Oldest first', value: 'old' },
  { label: 'Newest first', value: 'new' }
])

function set(key: string, value: string | undefined) {
  router.replace({
    query: {
      ...route.query,
      // Each view has its own default order.
      ...(key === 'view' ? { sort: undefined } : {}),
      [key]: value
    }
  })
}
</script>

<template>
  <div class="flex flex-wrap items-center justify-between gap-2">
    <UFieldGroup
      v-if="views"
      aria-label="Show"
    >
      <UButton
        v-for="v in views"
        :key="v.value"
        :label="v.label"
        :color="view === v.value ? 'primary' : 'neutral'"
        :variant="view === v.value ? 'solid' : 'outline'"
        :aria-pressed="view === v.value"
        @click="set('view', v.value === views[0]!.value ? undefined : v.value)"
      />
    </UFieldGroup>
    <div
      class="flex w-full flex-wrap items-center gap-1.5 sm:ms-auto sm:w-auto"
      role="group"
      aria-label="Filter and sort"
    >
      <slot name="filter" />
      <USelect
        v-for="f in filters"
        :key="f.key"
        :model-value="param(f.key) || ALL"
        :items="[{ label: f.label, value: ALL }, ...f.items]"
        :aria-label="f.label"
        icon="i-lucide-filter"
        class="w-full sm:w-52"
        @update:model-value="v => set(f.key, v === ALL ? undefined : String(v))"
      />
      <USelect
        :model-value="sort"
        :items="sorts"
        aria-label="Sort by"
        icon="i-lucide-arrow-down-up"
        class="w-full sm:w-44"
        @update:model-value="v => set('sort', v === defaultSort ? undefined : String(v))"
      />
    </div>
  </div>
  <p
    class="mx-0.5 mt-3 mb-2.5 text-sm text-muted"
    aria-live="polite"
  >
    {{ loading && !total ? 'Loading' : `${total.toLocaleString('en-US')} ${total === 1 ? noun[0] : noun[1]}` }}
  </p>
</template>
