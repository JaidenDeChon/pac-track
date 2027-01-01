<script setup lang="ts">
/*
 * Search field that fills one side of the comparison, from the same search as the header.
 * Officials list people; donors list PACs and other committees. Individual donors are not searched.
 */
import type { CompareType } from '#shared/utils/compare'
import { committeeKind, partyChip, personMeta } from '#shared/utils/search'
import { titleCaseName } from '~/utils/record'

const props = defineProps<{
  type: CompareType
  /** Accessible name of the field, e.g. "First official". */
  label: string
  /** Slug already on the other side. */
  taken: string | null
  autofocus?: boolean
}>()
const emit = defineEmits<{ pick: [slug: string] }>()

interface Option {
  slug: string
  label: string
  description: string
  /** Party letter and color class, for people. */
  letter?: string
  cls?: string
}

const RESULTS = 8
const term = ref('')
const { parsed, groups, pending, error } = useSearch(term, { limit: RESULTS })

const options = computed<Option[]>(() => {
  const found: Option[] = props.type === 'officials'
    ? groups.value.people.map((p) => {
        const { letter, cls } = partyChip(p.party)
        return { slug: p.slug, label: p.name, description: personMeta(p), letter, cls }
      })
    : groups.value.committees.map(c => ({ slug: c.slug, label: titleCaseName(c.name), description: committeeKind(c) }))
  return found.filter(o => o.slug !== props.taken)
})
const emptyText = computed(() => {
  if (parsed.value.kind === 'empty') return props.type === 'officials' ? 'Type a name' : 'Type a name or FEC ID'
  if (pending.value) return 'Searching…'
  return error.value ? 'Search is not available right now.' : 'No matches'
})

const picked = ref<Option>()
watch(picked, (option) => {
  if (option) emit('pick', option.slug)
})
</script>

<template>
  <UInputMenu
    v-model="picked"
    v-model:search-term="term"
    :items="options"
    ignore-filter
    icon="i-lucide-search"
    :loading="pending"
    :aria-label="label"
    :placeholder="type === 'officials' ? 'Search people' : 'Search PACs and committees'"
    :autofocus="autofocus"
    class="w-full"
    :ui="{ content: 'min-w-64' }"
  >
    <template
      v-if="type === 'officials'"
      #item-leading="{ item }"
    >
      <span
        class="grid size-6 shrink-0 place-items-center rounded-full bg-(--party-tint) text-[11px] font-bold text-ink"
        :class="item.cls"
        aria-hidden="true"
      >{{ item.letter }}</span>
    </template>
    <template #empty>
      {{ emptyText }}
    </template>
  </UInputMenu>
</template>
