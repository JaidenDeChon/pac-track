<script setup lang="ts">
/*
 * The ⓘ beside a number: what the number is, its source, and its data stamp
 * (data date and filing ID). DESIGN.md: explanations and stamps live in popovers.
 */
import { formatDate } from '~/utils/format'

export interface Stamp {
  /** What the stamp covers, when the popover holds more than one. */
  label?: string
  asOf: string | null | undefined
  /** e.g. "FEC filing 1849570" or "FEC file weball26". */
  source: string | null | undefined
}

const props = defineProps<{
  /** Accessible name of the button, e.g. "About From PACs". */
  label: string
  title?: string
  note?: string
  stamps?: Stamp[]
  link?: { label: string, url: string }
}>()

const shown = computed(() => (props.stamps ?? []).filter(s => s.asOf || s.source))
</script>

<template>
  <UPopover :content="{ side: 'top', align: 'start' }">
    <UButton
      icon="i-lucide-info"
      color="neutral"
      variant="ghost"
      size="xs"
      square
      :aria-label="label"
      class="-my-1 text-muted"
    />
    <template #content>
      <div class="max-w-80 space-y-2 p-3 text-sm">
        <p
          v-if="title"
          class="font-semibold"
        >
          {{ title }}
        </p>
        <p
          v-if="note"
          class="text-toned"
        >
          {{ note }}
        </p>
        <ul
          v-if="shown.length"
          class="space-y-1 font-mono text-xs text-toned"
        >
          <li
            v-for="(s, i) in shown"
            :key="i"
          >
            <span v-if="s.label">{{ s.label }}: </span>
            <span v-if="s.asOf">As of {{ formatDate(s.asOf) }}</span>
            <span v-if="s.asOf && s.source"> · </span>
            <span v-if="s.source">{{ s.source }}</span>
          </li>
        </ul>
        <a
          v-if="link"
          :href="link.url"
          target="_blank"
          rel="noopener"
          class="inline-block underline"
        >{{ link.label }}</a>
      </div>
    </template>
  </UPopover>
</template>
