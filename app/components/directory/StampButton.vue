<script setup lang="ts">
/**
 * A figure that opens its data stamp: what it is, the amount, and its data date and source filing.
 */
defineProps<{
  /** Accessible name of the button, e.g. "Ann Alder, from PACs, $105,000". */
  label: string
  /** Popover heading, usually the person's name. */
  title: string
  /** One line per figure, each with its own stamp. */
  rows: { label: string, value: string, stamp: string }[]
}>()
</script>

<template>
  <UPopover :content="{ side: 'bottom', align: 'end' }">
    <button
      type="button"
      class="-mx-1 -my-0.5 inline-flex cursor-pointer items-center gap-1 rounded-sm px-1 py-0.5 font-semibold tabular-nums transition-colors hover:bg-surface-2 aria-expanded:bg-surface-2"
      :aria-label="label"
    >
      <slot />
    </button>
    <template #content>
      <div class="max-w-80 p-3 text-sm">
        <h3 class="font-semibold">
          {{ title }}
        </h3>
        <dl class="mt-2 space-y-2">
          <div
            v-for="r in rows"
            :key="r.label"
          >
            <div class="flex justify-between gap-4">
              <dt class="text-toned">
                {{ r.label }}
              </dt>
              <dd class="font-semibold tabular-nums">
                {{ r.value }}
              </dd>
            </div>
            <div class="mt-0.5 font-mono text-xs text-muted">
              {{ r.stamp }}
            </div>
          </div>
        </dl>
      </div>
    </template>
  </UPopover>
</template>
