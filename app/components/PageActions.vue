<script setup lang="ts">
/* A page header's Download and Share buttons, for the page's CSV files and share card (usePageOutputs). */
import type { PageOutputs } from '~/composables/usePageOutputs'

defineProps<{
  title: string
  outputs: PageOutputs
  /** What the files leave out, when they leave something out. */
  downloadNote?: string
}>()
</script>

<template>
  <div class="flex items-center gap-1">
    <DownloadMenu
      :files="outputs.files"
      :note="downloadNote"
    />
    <ShareDialog
      :title="title"
      :card="outputs.card"
    />
  </div>
</template>
