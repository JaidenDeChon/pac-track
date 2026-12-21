<script setup lang="ts">
/*
 * Search results, grouped: the place for a ZIP code or address first ("Races for…"), then People, Donors,
 * Committees and Bills. Used in the header dropdown and on the home page. See docs/design/DESIGN.md, Page shell.
 */
import { groupItems, type SearchItem } from '~/utils/searchItems'

const props = withDefaults(defineProps<{
  items: SearchItem[]
  /** Index of the row the keyboard is on, or -1. */
  active?: number
  pending?: boolean
  error?: boolean
  placeError?: string | null
  /** True when the query gave nothing to search for yet. */
  idle?: boolean
  /** Id prefix for rows, for aria-activedescendant. */
  idPrefix: string
  /** Rows are listbox options (the header dropdown); false for a plain list of links. */
  asOptions?: boolean
}>(), { active: -1, asOptions: true, placeError: null })

defineEmits<{
  pick: [item: SearchItem]
}>()

const grouped = computed(() => groupItems(props.items))

const ICONS: Record<Exclude<SearchItem['icon'], 'party'>, string> = {
  place: 'i-lucide-map-pin',
  donor: 'i-lucide-building-2',
  committee: 'i-lucide-landmark',
  bill: 'i-lucide-file-text'
}
</script>

<template>
  <div>
    <p
      v-if="placeError"
      class="flex items-center gap-2 px-2.5 py-2 text-sm text-error"
    >
      <UIcon
        name="i-lucide-circle-alert"
        class="size-4 shrink-0"
      />
      {{ placeError }}
    </p>
    <template
      v-for="g in grouped"
      :key="g.group"
    >
      <div
        :id="`${idPrefix}-g-${g.group.replace(' ', '-')}`"
        class="px-2.5 pt-2.5 pb-1 text-[11px] font-semibold tracking-[0.08em] text-ink-3 uppercase"
      >
        {{ g.group }}
      </div>
      <div
        role="group"
        :aria-labelledby="`${idPrefix}-g-${g.group.replace(' ', '-')}`"
      >
        <NuxtLink
          v-for="item in g.items"
          :id="`${idPrefix}-${item.index}`"
          :key="item.key"
          :to="item.href"
          :role="asOptions ? 'option' : undefined"
          :aria-selected="asOptions ? item.index === active : undefined"
          class="grid grid-cols-[32px_minmax(0,1fr)_auto] items-center gap-2.5 rounded-md px-2.5 py-1.5 text-ink no-underline transition-colors hover:bg-surface-2 focus-visible:bg-surface-2 aria-selected:bg-surface-2"
          @mousedown.prevent
          @click="$emit('pick', item)"
        >
          <span
            v-if="item.icon === 'party'"
            class="grid size-8 place-items-center rounded-full bg-(--party-tint) text-[11px] font-bold text-ink"
            :class="item.partyClass"
            aria-hidden="true"
          >{{ item.initial }}</span>
          <span
            v-else
            class="grid size-8 place-items-center rounded-full"
            :class="item.icon === 'place' ? 'bg-ink text-paper' : 'bg-surface-2 text-ink-2'"
            aria-hidden="true"
          >
            <UIcon
              :name="ICONS[item.icon]"
              class="size-4"
            />
          </span>
          <span class="min-w-0 truncate text-sm font-medium">{{ item.title }}</span>
          <span class="text-xs whitespace-nowrap text-ink-3">{{ item.meta }}</span>
        </NuxtLink>
      </div>
    </template>
    <p
      v-if="!items.length && !placeError && !idle"
      class="px-2.5 py-4 text-sm text-ink-3"
      role="status"
    >
      {{ pending ? 'Searching…' : error ? 'Search is not available right now.' : 'No matches' }}
    </p>
  </div>
</template>
