<script setup lang="ts">
import { MARK_PATH } from '#shared/utils/mark'
</script>

<template>
  <NuxtLink
    to="/"
    class="flex shrink-0 items-center gap-2 rounded-sm text-xl font-extrabold tracking-tight text-highlighted no-underline"
  >
    <svg
      class="size-[18px] fill-brass"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path :d="MARK_PATH" />
    </svg>
    pac-track
  </NuxtLink>
</template>
