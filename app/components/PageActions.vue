<script setup lang="ts">
/* A page header's Download, Follow and Share buttons, for the page's CSV files, RSS feed, share card and embed (usePageOutputs). */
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
    <FollowDialog
      v-if="outputs.feed"
      :feed="outputs.feed"
    />
    <ShareDialog
      :title="title"
      :card="outputs.card"
      :embed="outputs.embed"
    />
  </div>
</template>
