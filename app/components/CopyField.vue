<script setup lang="ts">
/* Text to paste somewhere else, such as a feed's address or an embed's code, with a button that copies it. */
defineProps<{
  label: string
  text: string
  /** Lines shown. More than one for code, which wraps. */
  rows?: number
}>()

const { copied, copy } = useCopy()
/** One press selects all of it, for readers who copy by hand. */
const selectAll = (event: FocusEvent) => (event.target as HTMLInputElement | HTMLTextAreaElement).select()
</script>

<template>
  <div>
    <UFormField :label="label">
      <UTextarea
        v-if="rows"
        :model-value="text"
        :rows="rows"
        readonly
        class="w-full"
        :ui="{ base: 'font-mono text-xs break-all' }"
        @focus="selectAll"
      />
      <UInput
        v-else
        :model-value="text"
        readonly
        class="w-full"
        :ui="{ base: 'font-mono text-xs' }"
        @focus="selectAll"
      />
    </UFormField>
    <div class="mt-3 flex flex-wrap items-center gap-2">
      <UButton
        :icon="copied ? 'i-lucide-check' : 'i-lucide-copy'"
        :label="copied ? 'Copied' : 'Copy'"
        @click="copy(text, 'Select the text and copy it.')"
      />
      <slot />
      <span
        class="sr-only"
        role="status"
      >{{ copied ? 'Copied' : '' }}</span>
    </div>
  </div>
</template>
