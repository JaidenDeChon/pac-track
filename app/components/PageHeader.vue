<script setup lang="ts">
defineProps<{
  title: string
  eyebrow?: string
}>()
</script>

<template>
  <div class="flex flex-wrap items-end justify-between gap-3 pt-7 pb-4">
    <div>
      <div
        v-if="eyebrow"
        class="text-xs font-semibold tracking-[0.08em] text-muted uppercase"
      >
        {{ eyebrow }}
      </div>
      <h1 class="mt-1.5 font-display text-[clamp(32px,5vw,48px)] leading-[1.08] font-normal">
        {{ title }}
      </h1>
    </div>
    <slot />
  </div>
</template>
