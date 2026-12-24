<script setup lang="ts">
/** ⓘ button for a column: what the figure is and where it comes from. */
defineProps<{
  title: string
  text: string
  source: string
}>()
</script>

<template>
  <UPopover :content="{ side: 'bottom' }">
    <UButton
      icon="i-lucide-info"
      color="neutral"
      variant="ghost"
      size="xs"
      class="align-middle"
      :aria-label="`About ${title}`"
    />
    <template #content>
      <div class="max-w-72 p-3 text-left text-sm font-normal whitespace-normal">
        <h3 class="font-semibold text-default">
          {{ title }}
        </h3>
        <p class="mt-1 text-toned">
          {{ text }}
        </p>
        <p class="mt-2 font-mono text-xs text-muted">
          {{ source }}
        </p>
      </div>
    </template>
  </UPopover>
</template>
