<script setup lang="ts">
/* "View as table" button and the dialog it opens. The table goes in the default slot. */
const props = defineProps<{
  title: string
  description?: string
  buttonLabel?: string
}>()

const open = defineModel<boolean>('open', { default: false })
</script>

<template>
  <UModal
    v-model:open="open"
    :title="props.title"
    :description="props.description"
    :ui="{ content: 'sm:max-w-4xl', body: 'max-h-[70vh] overflow-y-auto' }"
  >
    <UButton
      icon="i-lucide-table"
      color="neutral"
      variant="outline"
      size="sm"
      :label="buttonLabel ?? 'View as table'"
    />
    <template #body>
      <slot />
    </template>
  </UModal>
</template>
