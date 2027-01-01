<script setup lang="ts">
/* A group's stance on a bill, as a small pill on the success or critical tint. */
import type { IssueStance } from '#shared/types/issue'

defineProps<{ stance: IssueStance }>()
</script>

<template>
  <span
    class="inline-block rounded-sm px-1.5 text-xs font-semibold text-default"
    :class="stance === 'supports' ? 'bg-(--pt-success-tint)' : 'bg-(--pt-critical-tint)'"
  >{{ stance === 'supports' ? 'Supports' : 'Opposes' }}</span>
</template>
